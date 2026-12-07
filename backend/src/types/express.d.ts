import type { UserRole } from '../core/security.js'

export interface AuthUser {
  id: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  role: UserRole
  isActive: boolean
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser
    }
  }
}
