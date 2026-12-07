import crypto from 'node:crypto'
import { Router } from 'express'
import { NotFoundError } from '../../core/errors.js'
import { getParam, sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { requireAuth } from '../auth/auth.middleware.js'

export function createNotification(
  userId: string,
  title: string,
  body: string,
  type: 'info' | 'order' | 'delivery' | 'payment' = 'info',
): void {
  const db = getDb()
  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, type, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  ).run(crypto.randomUUID(), userId, title, body, type, new Date().toISOString())
}

export const notificationsRouter = Router()
notificationsRouter.use(requireAuth)

notificationsRouter.get('/', (req, res) => {
  const db = getDb()
  const items = db
    .prepare(
      `SELECT id, title, body, type, is_read as isRead, created_at as createdAt
       FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    )
    .all(req.user!.id) as Array<Record<string, unknown>>

  const formatted = items.map((n) => ({ ...n, isRead: Boolean(n.isRead) }))
  sendSuccess(res, formatted)
})

notificationsRouter.patch('/:id/read', (req, res) => {
  const id = getParam(req, 'id')
  const db = getDb()
  const result = db
    .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(id, req.user!.id)

  if (result.changes === 0) throw new NotFoundError('Bildirishnoma topilmadi')
  sendSuccess(res, { id, isRead: true })
})

notificationsRouter.post('/read-all', (req, res) => {
  const db = getDb()
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(
    req.user!.id,
  )
  sendSuccess(res, { readAll: true })
})
