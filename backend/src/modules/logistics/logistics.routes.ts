import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, sendSuccess } from '../../core/response.js'
import { getDb, withTransaction } from '../../db/database.js'
import { requireAuth, requireRole } from '../auth/auth.middleware.js'
import { createNotification } from '../notifications/notifications.routes.js'
import { broadcastDeliveryUpdate } from './ws.js'

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

export function estimateDeliveryPriceUzs(distanceKm: number, weightKg: number): number {
  const baseFee = 15_000
  const distanceFee = distanceKm * 1_800
  const weightFee = weightKg * 120
  return Math.round((baseFee + distanceFee + weightFee) / 100) * 100
}

const createRequestSchema = z.object({
  cropName: z.string().trim().min(1).max(120),
  weightKg: z.number().positive(),
  pickupAddress: z.string().trim().min(2).max(300),
  deliveryAddress: z.string().trim().min(2).max(300),
  pickupLat: z.number().min(-90).max(90).optional(),
  pickupLng: z.number().min(-180).max(180).optional(),
  deliveryLat: z.number().min(-90).max(90).optional(),
  deliveryLng: z.number().min(-180).max(180).optional(),
  pickupDate: z.string().optional(),
  description: z.string().trim().max(500).optional(),
})

const estimateSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  deliveryLat: z.number().min(-90).max(90),
  deliveryLng: z.number().min(-180).max(180),
  weightKg: z.number().positive(),
})

const registerDriverSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\+?[0-9]{9,15}$/),
  vehicleType: z.string().trim().min(2).max(80),
  vehiclePlate: z.string().trim().min(4).max(20),
  maxWeightKg: z.number().positive(),
  currentLat: z.number().min(-90).max(90).optional(),
  currentLng: z.number().min(-180).max(180).optional(),
})

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isAvailable: z.boolean().optional(),
})

const assignDeliverySchema = z.object({
  requestId: z.string().min(1),
  driverId: z.string().min(1),
})

const updateDeliveryProgressSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  progress: z.number().min(0).max(1).optional(),
  status: z.enum(['assigned', 'in_transit', 'delivered', 'cancelled']).optional(),
})

interface DriverRow {
  id: string
  user_id: string | null
  name: string
  phone: string
  vehicle_type: string
  vehicle_plate: string
  max_weight_kg: number
  is_available: number
  current_lat: number | null
  current_lng: number | null
}

interface TransportRequestRow {
  id: string
  requester_id: string
  crop_name: string
  weight_kg: number
  pickup_address: string
  delivery_address: string
  pickup_lat: number | null
  pickup_lng: number | null
  delivery_lat: number | null
  delivery_lng: number | null
  status: string
}

interface DeliveryRow {
  id: string
  request_id: string
  driver_id: string
  status: string
  current_lat: number | null
  current_lng: number | null
  progress: number
  assigned_at: string
  started_at: string | null
  delivered_at: string | null
}

export const logisticsRouter = Router()
logisticsRouter.use(requireAuth)

logisticsRouter.post('/estimate', validateBody(estimateSchema), (req, res) => {
  const { pickupLat, pickupLng, deliveryLat, deliveryLng, weightKg } = req.body as z.infer<
    typeof estimateSchema
  >
  const distanceKm = haversineKm(pickupLat, pickupLng, deliveryLat, deliveryLng)
  const estimatedPrice = estimateDeliveryPriceUzs(distanceKm, weightKg)
  sendSuccess(res, { distanceKm, estimatedPrice, currency: 'UZS' })
})

logisticsRouter.get('/requests', (req, res) => {
  const db = getDb()
  const isPrivileged = req.user!.role === 'admin' || req.user!.role === 'driver'
  const rows = isPrivileged
    ? db.prepare('SELECT * FROM transport_requests ORDER BY created_at DESC').all()
    : db
        .prepare('SELECT * FROM transport_requests WHERE requester_id = ? ORDER BY created_at DESC')
        .all(req.user!.id)
  sendSuccess(res, rows)
})

logisticsRouter.post('/requests', validateBody(createRequestSchema), (req, res) => {
  const body = req.body as z.infer<typeof createRequestSchema>
  const db = getDb()
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  let distanceKm: number | null = null
  let estimatedPrice: number | null = null
  if (
    body.pickupLat !== undefined &&
    body.pickupLng !== undefined &&
    body.deliveryLat !== undefined &&
    body.deliveryLng !== undefined
  ) {
    distanceKm = haversineKm(body.pickupLat, body.pickupLng, body.deliveryLat, body.deliveryLng)
    estimatedPrice = estimateDeliveryPriceUzs(distanceKm, body.weightKg)
  }

  db.prepare(
    `INSERT INTO transport_requests (
      id, requester_id, crop_name, weight_kg, pickup_address, delivery_address,
      pickup_lat, pickup_lng, delivery_lat, delivery_lng, distance_km, estimated_price,
      pickup_date, description, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
  ).run(
    id,
    req.user!.id,
    body.cropName,
    body.weightKg,
    body.pickupAddress,
    body.deliveryAddress,
    body.pickupLat ?? null,
    body.pickupLng ?? null,
    body.deliveryLat ?? null,
    body.deliveryLng ?? null,
    distanceKm,
    estimatedPrice,
    body.pickupDate ?? null,
    body.description ?? null,
    now,
    now,
  )

  const created = db.prepare('SELECT * FROM transport_requests WHERE id = ?').get(id)
  sendSuccess(res, created, 201, 'Transport so‘rovi yaratildi')
})

logisticsRouter.get('/drivers', (req, res) => {
  const db = getDb()
  const onlyAvailable = req.query.available === 'true'
  const rows = onlyAvailable
    ? db.prepare('SELECT * FROM drivers WHERE is_available = 1 ORDER BY max_weight_kg DESC').all()
    : db.prepare('SELECT * FROM drivers ORDER BY is_available DESC, name ASC').all()
  sendSuccess(res, rows)
})

logisticsRouter.post(
  '/drivers',
  requireRole('driver', 'admin'),
  validateBody(registerDriverSchema),
  (req, res) => {
    const body = req.body as z.infer<typeof registerDriverSchema>
    const db = getDb()
    const userId = req.user!.role === 'driver' ? req.user!.id : null

    if (userId) {
      const existing = db.prepare('SELECT id FROM drivers WHERE user_id = ?').get(userId)
      if (existing) throw new ConflictError('Siz allaqachon haydovchi sifatida ro‘yxatdan o‘tgansiz')
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    db.prepare(
      `INSERT INTO drivers (id, user_id, name, phone, vehicle_type, vehicle_plate, max_weight_kg, is_available, current_lat, current_lng, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    ).run(
      id,
      userId,
      body.name,
      body.phone,
      body.vehicleType,
      body.vehiclePlate,
      body.maxWeightKg,
      body.currentLat ?? null,
      body.currentLng ?? null,
      now,
    )

    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(id)
    sendSuccess(res, driver, 201, 'Haydovchi ro‘yxatga olindi')
  },
)

logisticsRouter.patch(
  '/drivers/:driverId/location',
  requireRole('driver', 'admin'),
  validateBody(locationSchema),
  (req, res) => {
    const db = getDb()
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(getParam(req, 'driverId')) as unknown as
      | DriverRow
      | undefined
    if (!driver) throw new NotFoundError('Haydovchi topilmadi')
    if (req.user!.role !== 'admin' && driver.user_id !== req.user!.id) {
      throw new ForbiddenError('Faqat o‘z lokatsiyangizni yangilashingiz mumkin')
    }

    const body = req.body as z.infer<typeof locationSchema>
    const now = new Date().toISOString()
    db.prepare(
      `UPDATE drivers SET current_lat = ?, current_lng = ?, is_available = ?, updated_at = ? WHERE id = ?`,
    ).run(
      body.lat,
      body.lng,
      body.isAvailable !== undefined ? Number(body.isAvailable) : driver.is_available,
      now,
      driver.id,
    )

    const updated = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driver.id)
    sendSuccess(res, updated)
  },
)

logisticsRouter.get('/deliveries', (req, res) => {
  const db = getDb()
  const baseQuery = `
    SELECT d.*,
      tr.crop_name, tr.weight_kg, tr.pickup_address, tr.delivery_address,
      tr.pickup_lat, tr.pickup_lng, tr.delivery_lat, tr.delivery_lng,
      tr.requester_id,
      drv.name as driver_name, drv.phone as driver_phone, drv.vehicle_type, drv.vehicle_plate
    FROM deliveries d
    JOIN transport_requests tr ON tr.id = d.request_id
    JOIN drivers drv ON drv.id = d.driver_id
  `
  const rows =
    req.user!.role === 'admin'
      ? db.prepare(`${baseQuery} ORDER BY d.assigned_at DESC`).all()
      : db
          .prepare(`${baseQuery} WHERE tr.requester_id = ? OR drv.user_id = ? ORDER BY d.assigned_at DESC`)
          .all(req.user!.id, req.user!.id)

  sendSuccess(res, rows)
})

logisticsRouter.post(
  '/deliveries',
  requireRole('driver', 'admin', 'farmer'),
  validateBody(assignDeliverySchema),
  (req, res) => {
    const { requestId, driverId } = req.body as z.infer<typeof assignDeliverySchema>
    const db = getDb()

    const delivery = withTransaction(db, () => {
      const tr = db
        .prepare('SELECT * FROM transport_requests WHERE id = ?')
        .get(requestId) as TransportRequestRow | undefined
      if (!tr) throw new NotFoundError('Transport so‘rovi topilmadi')
      if (tr.status !== 'pending') {
        throw new BadRequestError(`Bu so‘rov allaqachon "${tr.status}" holatida`)
      }

      if (req.user!.role === 'farmer' && tr.requester_id !== req.user!.id) {
        throw new ForbiddenError('Faqat o‘z transport so‘rovingizga haydovchi biriktira olasiz')
      }

      const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driverId) as
        | DriverRow
        | undefined
      if (!driver) throw new NotFoundError('Haydovchi topilmadi')
      if (!driver.is_available) throw new ConflictError('Tanlangan haydovchi hozir band')
      if (driver.max_weight_kg < tr.weight_kg) {
        throw new BadRequestError(
          `Haydovchi yuk ko‘tarish sig‘imi (${driver.max_weight_kg} kg) yetarli emas`,
        )
      }

      const deliveryId = crypto.randomUUID()
      const now = new Date().toISOString()

      db.prepare(
        `INSERT INTO deliveries (id, request_id, driver_id, status, current_lat, current_lng, progress, assigned_at)
         VALUES (?, ?, ?, 'assigned', ?, ?, 0, ?)`,
      ).run(
        deliveryId,
        tr.id,
        driver.id,
        tr.pickup_lat ?? driver.current_lat,
        tr.pickup_lng ?? driver.current_lng,
        now,
      )

      db.prepare(`UPDATE transport_requests SET status = 'assigned', updated_at = ? WHERE id = ?`).run(
        now,
        tr.id,
      )
      db.prepare(`UPDATE drivers SET is_available = 0, updated_at = ? WHERE id = ?`).run(
        now,
        driver.id,
      )

      createNotification(
        tr.requester_id,
        'Haydovchi biriktirildi',
        `${driver.name} (${driver.vehicle_plate}) yukingizni qabul qildi`,
        'delivery',
      )

      return db.prepare('SELECT * FROM deliveries WHERE id = ?').get(deliveryId)
    })

    sendSuccess(res, delivery, 201, 'Yetkazib berish boshlandi')
  },
)

logisticsRouter.patch(
  '/deliveries/:deliveryId/progress',
  requireRole('driver', 'admin'),
  validateBody(updateDeliveryProgressSchema),
  (req, res) => {
    const body = req.body as z.infer<typeof updateDeliveryProgressSchema>
    const db = getDb()

    const updated = withTransaction(db, () => {
      const delivery = db
        .prepare('SELECT * FROM deliveries WHERE id = ?')
        .get(getParam(req, 'deliveryId')) as unknown as DeliveryRow | undefined
      if (!delivery) throw new NotFoundError('Yetkazib berish topilmadi')

      const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(delivery.driver_id) as
        | DriverRow
        | undefined
      if (req.user!.role !== 'admin' && driver?.user_id !== req.user!.id) {
        throw new ForbiddenError('Faqat tayinlangan haydovchi holatni yangilashi mumkin')
      }

      const now = new Date().toISOString()
      const nextProgress = body.progress ?? delivery.progress
      let nextStatus = body.status ?? delivery.status
      if (nextProgress >= 1 && nextStatus !== 'cancelled') {
        nextStatus = 'delivered'
      }

      const startedAt =
        delivery.started_at ?? (nextStatus === 'in_transit' ? now : null)
      const deliveredAt =
        nextStatus === 'delivered' ? delivery.delivered_at ?? now : delivery.delivered_at

      db.prepare(
        `UPDATE deliveries
         SET current_lat = ?, current_lng = ?, progress = ?, status = ?, started_at = ?, delivered_at = ?
         WHERE id = ?`,
      ).run(
        body.lat ?? delivery.current_lat,
        body.lng ?? delivery.current_lng,
        nextProgress,
        nextStatus,
        startedAt,
        deliveredAt,
        delivery.id,
      )

      db.prepare('UPDATE transport_requests SET status = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        now,
        delivery.request_id,
      )

      if (body.lat !== undefined && body.lng !== undefined) {
        db.prepare('UPDATE drivers SET current_lat = ?, current_lng = ?, updated_at = ? WHERE id = ?').run(
          body.lat,
          body.lng,
          now,
          delivery.driver_id,
        )
      }

      if (nextStatus === 'delivered' || nextStatus === 'cancelled') {
        db.prepare('UPDATE drivers SET is_available = 1, updated_at = ? WHERE id = ?').run(
          now,
          delivery.driver_id,
        )
      }

      return db.prepare('SELECT * FROM deliveries WHERE id = ?').get(delivery.id) as unknown as DeliveryRow
    })

    broadcastDeliveryUpdate(updated.id, {
      status: updated.status,
      progress: updated.progress,
      lat: updated.current_lat,
      lng: updated.current_lng,
      deliveredAt: updated.delivered_at,
    })

    sendSuccess(res, updated, 200, 'Yetkazib berish holati yangilandi')
  },
)
