import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { sendSuccess } from '../../core/response.js'
import {
  hashPassword,
  normalizeRole,
  signAccessToken,
  signRefreshToken,
  type UserRole,
  verifyPassword,
  verifyToken,
} from '../../core/security.js'
import { getDb } from '../../db/database.js'
import { mapUserRow, requireAuth } from './auth.middleware.js'

const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Ism kiritish majburiy').max(100),
    lastName: z.string().trim().min(1, 'Familiya kiritish majburiy').max(100),
    email: z.string().trim().email('Email formati noto‘g‘ri').optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{9,15}$/, 'Telefon raqam formati noto‘g‘ri')
      .optional(),
    password: z.string().min(6, 'Parol kamida 6 belgidan iborat bo‘lishi kerak').max(128),
    role: z.string().default('farmer'),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Email yoki telefon raqamdan kamida bittasi kiritilishi shart',
    path: ['email'],
  })

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(5).optional(),
    password: z.string().min(1, 'Parol kiritish majburiy'),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.phone), {
    message: 'Email yoki telefon raqam kiriting',
    path: ['identifier'],
  })

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token majburiy'),
})

interface UserDbRow {
  id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  password_hash: string
  role: UserRole
  is_active: number
}

function buildAuthPayload(user: ReturnType<typeof mapUserRow>) {
  return {
    accessToken: signAccessToken(user.id, user.role),
    refreshToken: signRefreshToken(user.id, user.role),
    user,
  }
}

export const authRouter = Router()

authRouter.post('/register', validateBody(registerSchema), (req, res) => {
  const { firstName, lastName, email, phone, password, role: rawRole } = req.body as z.infer<
    typeof registerSchema
  >

  const role = normalizeRole(rawRole)
  if (!role || role === 'admin') {
    throw new BadRequestError('Noto‘g‘ri rol tanlandi (farmer, buyer yoki driver)')
  }

  const db = getDb()
  const normalizedEmail = email?.toLowerCase() ?? null
  const normalizedPhone = phone ?? null

  if (normalizedEmail) {
    const existingEmail = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(normalizedEmail)
    if (existingEmail) throw new ConflictError('Bu email allaqachon ro‘yxatdan o‘tgan')
  }

  if (normalizedPhone) {
    const existingPhone = db
      .prepare('SELECT id FROM users WHERE phone = ?')
      .get(normalizedPhone)
    if (existingPhone) throw new ConflictError('Bu telefon raqam allaqachon ro‘yxatdan o‘tgan')
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const passwordHash = hashPassword(password)

  db.prepare(
    `INSERT INTO users (id, first_name, last_name, email, phone, password_hash, role, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  ).run(id, firstName, lastName, normalizedEmail, normalizedPhone, passwordHash, role, now, now)

  const user = mapUserRow({
    id,
    first_name: firstName,
    last_name: lastName,
    email: normalizedEmail,
    phone: normalizedPhone,
    role,
    is_active: 1,
  })

  sendSuccess(res, buildAuthPayload(user), 201, 'Muvaffaqiyatli ro‘yxatdan o‘tdingiz')
})

authRouter.post('/login', validateBody(loginSchema), (req, res) => {
  const body = req.body as z.infer<typeof loginSchema>
  const rawIdentifier = (body.identifier || body.email || body.phone || '').trim()
  const lookup = rawIdentifier.includes('@') ? rawIdentifier.toLowerCase() : rawIdentifier

  const db = getDb()
  const row = db
    .prepare(
      `SELECT id, first_name, last_name, email, phone, password_hash, role, is_active
       FROM users
       WHERE email = ? OR phone = ?`,
    )
    .get(lookup, lookup) as UserDbRow | undefined

  if (!row || !verifyPassword(body.password, row.password_hash)) {
    throw new UnauthorizedError('Email/telefon yoki parol noto‘g‘ri')
  }
  if (!row.is_active) {
    throw new UnauthorizedError('Hisob bloklangan')
  }

  sendSuccess(res, buildAuthPayload(mapUserRow(row)))
})

authRouter.post('/refresh', validateBody(refreshSchema), (req, res) => {
  const { refreshToken } = req.body as z.infer<typeof refreshSchema>
  const payload = verifyToken(refreshToken, 'refresh')
  if (!payload) {
    throw new UnauthorizedError('Refresh token yaroqsiz yoki muddati tugagan')
  }

  const db = getDb()
  const row = db
    .prepare('SELECT id, first_name, last_name, email, phone, role, is_active FROM users WHERE id = ?')
    .get(payload.sub) as Omit<UserDbRow, 'password_hash'> | undefined

  if (!row || !row.is_active) {
    throw new UnauthorizedError('Foydalanuvchi topilmadi')
  }

  sendSuccess(res, buildAuthPayload(mapUserRow(row)))
})

authRouter.get('/me', requireAuth, (req, res) => {
  sendSuccess(res, req.user)
})
