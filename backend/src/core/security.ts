import crypto from 'node:crypto'
import jwt, { type SignOptions } from 'jsonwebtoken'
import { env } from '../config/env.js'

export type UserRole = 'farmer' | 'buyer' | 'driver' | 'admin'

const ROLE_ALIASES: Record<string, UserRole> = {
  farmer: 'farmer',
  sotuvchi: 'farmer',
  dehqon: 'farmer',
  buyer: 'buyer',
  haridor: 'buyer',
  xaridor: 'buyer',
  driver: 'driver',
  haydovchi: 'driver',
  admin: 'admin',
}

export function normalizeRole(input: string): UserRole | null {
  return ROLE_ALIASES[input.trim().toLowerCase()] ?? null
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, keyHex] = parts
  const expected = Buffer.from(keyHex, 'hex')
  const actual = crypto.scryptSync(password, salt, 64)
  if (expected.length !== actual.length) return false
  return crypto.timingSafeEqual(expected, actual)
}

export interface JwtPayload {
  sub: string
  role: UserRole
  type: 'access' | 'refresh'
}

export function signAccessToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN as SignOptions['expiresIn'],
  }
  return jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_SECRET, options)
}

export function signRefreshToken(userId: string, role: UserRole): string {
  const options: SignOptions = {
    expiresIn: env.REFRESH_TOKEN_EXPIRES_IN as SignOptions['expiresIn'],
  }
  return jwt.sign({ sub: userId, role, type: 'refresh' }, env.JWT_SECRET, options)
}

export function verifyToken(token: string, expectedType: 'access' | 'refresh'): JwtPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as Partial<JwtPayload>
    if (!decoded.sub || !decoded.role || decoded.type !== expectedType) {
      return null
    }
    return decoded as JwtPayload
  } catch {
    return null
  }
}
