import { Router } from 'express'
import { z } from 'zod'
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { mapUserRow, requireAuth } from '../auth/auth.middleware.js'

const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{9,15}$/)
    .optional(),
})

export const usersRouter = Router()

usersRouter.use(requireAuth)

usersRouter.get('/:userId', (req, res) => {
  const userId = getParam(req, 'userId')
  if (req.user!.id !== userId && req.user!.role !== 'admin') {
    throw new ForbiddenError('Faqat o‘z profilingizni ko‘rishingiz mumkin')
  }

  const db = getDb()
  const row = db
    .prepare('SELECT id, first_name, last_name, email, phone, role, is_active FROM users WHERE id = ?')
    .get(userId) as unknown as Parameters<typeof mapUserRow>[0] | undefined

  if (!row) throw new NotFoundError('Foydalanuvchi topilmadi')
  sendSuccess(res, mapUserRow(row))
})

usersRouter.patch('/:userId', validateBody(updateProfileSchema), (req, res) => {
  const userId = getParam(req, 'userId')
  if (req.user!.id !== userId && req.user!.role !== 'admin') {
    throw new ForbiddenError('Faqat o‘z profilingizni tahrirlashingiz mumkin')
  }

  const body = req.body as z.infer<typeof updateProfileSchema>
  const db = getDb()

  if (body.phone) {
    const taken = db
      .prepare('SELECT id FROM users WHERE phone = ? AND id != ?')
      .get(body.phone, userId)
    if (taken) throw new ConflictError('Bu telefon raqam band')
  }

  const existing = db
    .prepare('SELECT id, first_name, last_name, email, phone, role, is_active FROM users WHERE id = ?')
    .get(userId) as unknown as Parameters<typeof mapUserRow>[0] | undefined

  if (!existing) throw new NotFoundError('Foydalanuvchi topilmadi')

  const now = new Date().toISOString()
  db.prepare(
    `UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = ? WHERE id = ?`,
  ).run(
    body.firstName ?? existing.first_name,
    body.lastName ?? existing.last_name,
    body.phone ?? existing.phone,
    now,
    userId,
  )

  const updated = db
    .prepare('SELECT id, first_name, last_name, email, phone, role, is_active FROM users WHERE id = ?')
    .get(userId) as unknown as Parameters<typeof mapUserRow>[0]

  sendSuccess(res, mapUserRow(updated), 200, 'Profil yangilandi')
})
