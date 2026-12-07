import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, parsePagination, sendPaginated, sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { requireAuth, requireRole } from '../auth/auth.middleware.js'

const createFarmSchema = z.object({
  name: z.string().trim().min(1, 'Ferma nomi majburiy').max(150),
  region: z.string().trim().max(120).optional(),
  areaHa: z.number().positive('Maydon 0 dan katta bo‘lishi kerak'),
  soilType: z.string().trim().max(80).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
})

const updateFarmSchema = createFarmSchema.partial()

const createFieldSchema = z.object({
  name: z.string().trim().min(1, 'Dala nomi majburiy').max(120),
  areaHa: z.number().positive('Maydon 0 dan katta bo‘lishi kerak'),
  soilType: z.string().trim().max(80).optional(),
  irrigationType: z.string().trim().max(80).optional(),
})

interface FarmRow {
  id: string
  user_id: string
  name: string
  region: string | null
  area_ha: number
  soil_type: string | null
  lat: number | null
  lng: number | null
  created_at: string
  updated_at: string
}

function getOwnedFarm(farmId: string, userId: string, role: string): FarmRow {
  const db = getDb()
  const farm = db.prepare('SELECT * FROM farms WHERE id = ?').get(farmId) as FarmRow | undefined
  if (!farm) throw new NotFoundError('Ferma topilmadi')
  if (farm.user_id !== userId && role !== 'admin') {
    throw new ForbiddenError('Bu fermaga kirish huquqingiz yo‘q')
  }
  return farm
}

export const farmsRouter = Router()
farmsRouter.use(requireAuth)

farmsRouter.get('/', (req, res) => {
  const db = getDb()
  const pagination = parsePagination(req)
  const isAdmin = req.user!.role === 'admin'

  const totalRow = (
    isAdmin
      ? db.prepare('SELECT COUNT(*) as total FROM farms').get()
      : db.prepare('SELECT COUNT(*) as total FROM farms WHERE user_id = ?').get(req.user!.id)
  ) as { total: number }

  const rows = (
    isAdmin
      ? db
          .prepare('SELECT * FROM farms ORDER BY created_at DESC LIMIT ? OFFSET ?')
          .all(pagination.limit, pagination.offset)
      : db
          .prepare('SELECT * FROM farms WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?')
          .all(req.user!.id, pagination.limit, pagination.offset)
  ) as unknown as FarmRow[]

  sendPaginated(res, rows, totalRow.total, pagination)
})

farmsRouter.post('/', requireRole('farmer', 'admin'), validateBody(createFarmSchema), (req, res) => {
  const body = req.body as z.infer<typeof createFarmSchema>
  const db = getDb()
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  db.prepare(
    `INSERT INTO farms (id, user_id, name, region, area_ha, soil_type, lat, lng, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.user!.id,
    body.name,
    body.region ?? null,
    body.areaHa,
    body.soilType ?? null,
    body.lat ?? null,
    body.lng ?? null,
    now,
    now,
  )

  const created = db.prepare('SELECT * FROM farms WHERE id = ?').get(id)
  sendSuccess(res, created, 201, 'Ferma yaratildi')
})

farmsRouter.get('/:farmId', (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  sendSuccess(res, farm)
})

farmsRouter.patch('/:farmId', validateBody(updateFarmSchema), (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  const body = req.body as z.infer<typeof updateFarmSchema>
  const db = getDb()
  const now = new Date().toISOString()

  db.prepare(
    `UPDATE farms SET name = ?, region = ?, area_ha = ?, soil_type = ?, lat = ?, lng = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    body.name ?? farm.name,
    body.region !== undefined ? body.region : farm.region,
    body.areaHa ?? farm.area_ha,
    body.soilType !== undefined ? body.soilType : farm.soil_type,
    body.lat !== undefined ? body.lat : farm.lat,
    body.lng !== undefined ? body.lng : farm.lng,
    now,
    farm.id,
  )

  const updated = db.prepare('SELECT * FROM farms WHERE id = ?').get(farm.id)
  sendSuccess(res, updated, 200, 'Ferma yangilandi')
})

farmsRouter.delete('/:farmId', (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  const db = getDb()
  db.prepare('DELETE FROM farms WHERE id = ?').run(farm.id)
  sendSuccess(res, { deleted: true, id: farm.id })
})

farmsRouter.get('/:farmId/fields', (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  const db = getDb()
  const fields = db
    .prepare('SELECT * FROM fields WHERE farm_id = ? ORDER BY created_at DESC')
    .all(farm.id)
  sendSuccess(res, fields)
})

farmsRouter.post('/:farmId/fields', validateBody(createFieldSchema), (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  const body = req.body as z.infer<typeof createFieldSchema>
  const db = getDb()
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  db.prepare(
    `INSERT INTO fields (id, farm_id, name, area_ha, soil_type, irrigation_type, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, farm.id, body.name, body.areaHa, body.soilType ?? null, body.irrigationType ?? null, now)

  const field = db.prepare('SELECT * FROM fields WHERE id = ?').get(id)
  sendSuccess(res, field, 201, 'Dala qo‘shildi')
})

farmsRouter.delete('/:farmId/fields/:fieldId', (req, res) => {
  const farm = getOwnedFarm(getParam(req, 'farmId'), req.user!.id, req.user!.role)
  const fieldId = getParam(req, 'fieldId')
  const db = getDb()
  const result = db
    .prepare('DELETE FROM fields WHERE id = ? AND farm_id = ?')
    .run(fieldId, farm.id)
  if (result.changes === 0) throw new NotFoundError('Dala topilmadi')
  sendSuccess(res, { deleted: true, id: fieldId })
})
