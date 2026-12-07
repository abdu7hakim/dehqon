import type { NextFunction, Request, Response } from 'express'
import { ForbiddenError, UnauthorizedError } from '../../core/errors.js'
import { type UserRole, verifyToken } from '../../core/security.js'
import { getDb } from '../../db/database.js'
import type { AuthUser } from '../../types/express.js'

interface DbUserRow {
  id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  role: UserRole
  is_active: number
}

export function mapUserRow(row: DbUserRow): AuthUser {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    isActive: Boolean(row.is_active),
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.header('authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    next(new UnauthorizedError('Bearer token talab qilinadi'))
    return
  }

  const token = authHeader.slice(7).trim()
  const payload = verifyToken(token, 'access')
  if (!payload) {
    next(new UnauthorizedError('Token yaroqsiz yoki muddati tugagan'))
    return
  }

  const db = getDb()
  const row = db
    .prepare(
      'SELECT id, first_name, last_name, email, phone, role, is_active FROM users WHERE id = ?',
    )
    .get(payload.sub) as DbUserRow | undefined

  if (!row || !row.is_active) {
    next(new UnauthorizedError('Foydalanuvchi topilmadi yoki faol emas'))
    return
  }

  req.user = mapUserRow(row)
  next()
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError())
      return
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError(`Bu amal faqat [${roles.join(', ')}] rollari uchun ruxsat etilgan`))
      return
    }
    next()
  }
}
