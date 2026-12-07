import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { ZodError } from 'zod'

export class AppError extends Error {
  readonly statusCode: number
  readonly errorCode: string
  readonly details?: Record<string, string[]>

  constructor(
    message: string,
    statusCode: number,
    errorCode: string,
    details?: Record<string, string[]>,
  ) {
    super(message)
    this.statusCode = statusCode
    this.errorCode = errorCode
    this.details = details
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Noto‘g‘ri so‘rov', details?: Record<string, string[]>) {
    super(message, 400, 'BAD_REQUEST', details)
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Avtorizatsiyadan o‘tilmagan') {
    super(message, 401, 'UNAUTHORIZED')
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Ushbu amalga ruxsat yo‘q') {
    super(message, 403, 'FORBIDDEN')
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Ma’lumot topilmadi') {
    super(message, 404, 'NOT_FOUND')
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Ma’lumot allaqachon mavjud') {
    super(message, 409, 'CONFLICT')
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Juda ko‘p so‘rov yuborildi, birozdan so‘ng urinib ko‘ring') {
    super(message, 429, 'RATE_LIMIT_EXCEEDED')
  }
}

/** Wraps async Express handlers so rejected promises reach the error middleware. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

function formatZodIssues(err: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {}
  for (const issue of err.issues) {
    const key = issue.path.join('.') || 'body'
    if (!fields[key]) fields[key] = []
    fields[key].push(issue.message)
  }
  return fields
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      status: 'error',
      message: err.message,
      errorCode: err.errorCode,
      ...(err.details ? { errors: err.details } : {}),
    })
    return
  }

  if (err instanceof ZodError) {
    res.status(422).json({
      status: 'error',
      message: 'Validatsiya xatosi',
      errorCode: 'VALIDATION_ERROR',
      errors: formatZodIssues(err),
    })
    return
  }

  if (err && typeof err === 'object' && 'name' in err && err.name === 'MulterError') {
    const multerErr = err as { message?: string }
    res.status(400).json({
      status: 'error',
      message: multerErr.message || 'Fayl yuklashda xatolik',
      errorCode: 'FILE_UPLOAD_ERROR',
    })
    return
  }

  console.error('[UnhandledError]', err)
  res.status(500).json({
    status: 'error',
    message: 'Serverda ichki xatolik yuz berdi',
    errorCode: 'INTERNAL_SERVER_ERROR',
  })
}
