import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { requireAuth, requireRole } from '../auth/auth.middleware.js'

const createCropSchema = z.object({
  name: z.string().trim().min(1, 'Ekin nomi majburiy').max(120),
  category: z.string().trim().min(1, 'Kategoriya majburiy').max(80),
  optimalTempMin: z.number().optional(),
  optimalTempMax: z.number().optional(),
  growthDays: z.number().int().positive().optional(),
})

const createPlantingSchema = z.object({
  cropId: z.string().min(1),
  fieldId: z.string().optional(),
  areaHa: z.number().positive(),
  plantedDate: z.string().min(4),
  expectedHarvestDate: z.string().optional(),
})

const harvestSchema = z.object({
  yieldKg: z.number().nonnegative(),
  actualHarvestDate: z.string().optional(),
})

export const cropsRouter = Router()
cropsRouter.use(requireAuth)

cropsRouter.get('/', (_req, res) => {
  const db = getDb()
  const crops = db.prepare('SELECT * FROM crops ORDER BY name ASC').all()
  sendSuccess(res, crops)
})

cropsRouter.post('/', requireRole('farmer', 'admin'), validateBody(createCropSchema), (req, res) => {
  const body = req.body as z.infer<typeof createCropSchema>
  const db = getDb()

  const exists = db.prepare('SELECT id FROM crops WHERE LOWER(name) = LOWER(?)').get(body.name)
  if (exists) throw new ConflictError('Bu ekin turi allaqachon mavjud')

  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  db.prepare(
    `INSERT INTO crops (id, name, category, optimal_temp_min, optimal_temp_max, growth_days, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    body.name,
    body.category,
    body.optimalTempMin ?? null,
    body.optimalTempMax ?? null,
    body.growthDays ?? null,
    now,
  )

  const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(id)
  sendSuccess(res, crop, 201, 'Ekin turi qo‘shildi')
})

cropsRouter.get('/plantings/farm/:farmId', (req, res) => {
  const db = getDb()
  const farm = db.prepare('SELECT id, user_id FROM farms WHERE id = ?').get(getParam(req, 'farmId')) as
    | { id: string; user_id: string }
    | undefined

  if (!farm) throw new NotFoundError('Ferma topilmadi')
  if (farm.user_id !== req.user!.id && req.user!.role !== 'admin') {
    throw new ForbiddenError('Bu ferma ekish tarixini ko‘rishga ruxsat yo‘q')
  }

  const plantings = db
    .prepare(
      `SELECT p.*, c.name as crop_name, c.category as crop_category
       FROM plantings p
       JOIN crops c ON c.id = p.crop_id
       WHERE p.farm_id = ?
       ORDER BY p.planted_date DESC`,
    )
    .all(farm.id)
  sendSuccess(res, plantings)
})

cropsRouter.post(
  '/plantings/farm/:farmId',
  requireRole('farmer', 'admin'),
  validateBody(createPlantingSchema),
  (req, res) => {
    const db = getDb()
    const farm = db.prepare('SELECT id, user_id FROM farms WHERE id = ?').get(getParam(req, 'farmId')) as
      | { id: string; user_id: string }
      | undefined

    if (!farm) throw new NotFoundError('Ferma topilmadi')
    if (farm.user_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new ForbiddenError('Faqat o‘z fermangizga ekish qo‘shishingiz mumkin')
    }

    const body = req.body as z.infer<typeof createPlantingSchema>
    const crop = db.prepare('SELECT id FROM crops WHERE id = ?').get(body.cropId)
    if (!crop) throw new NotFoundError('Ekin turi topilmadi')

    if (body.fieldId) {
      const field = db
        .prepare('SELECT id FROM fields WHERE id = ? AND farm_id = ?')
        .get(body.fieldId, farm.id)
      if (!field) throw new BadRequestError('Tanlangan dala ushbu fermaga tegishli emas')
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    db.prepare(
      `INSERT INTO plantings (id, farm_id, field_id, crop_id, area_ha, planted_date, expected_harvest_date, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'growing', ?)`,
    ).run(
      id,
      farm.id,
      body.fieldId ?? null,
      body.cropId,
      body.areaHa,
      body.plantedDate,
      body.expectedHarvestDate ?? null,
      now,
    )

    const created = db.prepare('SELECT * FROM plantings WHERE id = ?').get(id)
    sendSuccess(res, created, 201, 'Ekish qayd etildi')
  },
)

cropsRouter.patch(
  '/plantings/:plantingId/harvest',
  requireRole('farmer', 'admin'),
  validateBody(harvestSchema),
  (req, res) => {
    const db = getDb()
    const planting = db
      .prepare(
        `SELECT p.*, f.user_id as owner_id
         FROM plantings p JOIN farms f ON f.id = p.farm_id
         WHERE p.id = ?`,
      )
      .get(getParam(req, 'plantingId')) as { id: string; owner_id: string } | undefined

    if (!planting) throw new NotFoundError('Ekish yozuvi topilmadi')
    if (planting.owner_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new ForbiddenError('Bu yozuvni o‘zgartirishga ruxsat yo‘q')
    }

    const body = req.body as z.infer<typeof harvestSchema>
    const harvestDate = body.actualHarvestDate || new Date().toISOString().split('T')[0]

    db.prepare(
      `UPDATE plantings SET status = 'harvested', yield_kg = ?, actual_harvest_date = ? WHERE id = ?`,
    ).run(body.yieldKg, harvestDate, planting.id)

    const updated = db.prepare('SELECT * FROM plantings WHERE id = ?').get(planting.id)
    sendSuccess(res, updated, 200, 'Hosil yig‘imi qayd etildi')
  },
)
