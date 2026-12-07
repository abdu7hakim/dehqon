import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { ZodSchema } from 'zod'
import { env } from '../config/env.js'
import { TooManyRequestsError } from './errors.js'

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const headerId = req.header('x-request-id')
  const requestId = headerId && headerId.trim() ? headerId.trim() : crypto.randomUUID()
  res.locals.requestId = requestId
  res.setHeader('X-Request-ID', requestId)
  next()
}

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (env.NODE_ENV === 'test') {
    next()
    return
  }
  const start = performance.now()
  res.on('finish', () => {
    const ms = (performance.now() - start).toFixed(1)
    console.info(`[${res.locals.requestId}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`)
  })
  next()
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    req.body = schema.parse(req.body)
    next()
  }
}

export function createRateLimiter(maxRequests = 120, windowMs = 60_000) {
  const hits = new Map<string, number[]>()

  return (req: Request, res: Response, next: NextFunction): void => {
    if (env.NODE_ENV === 'test') {
      next()
      return
    }
    const key = req.ip || 'unknown'
    const now = Date.now()
    const cutoff = now - windowMs
    const timestamps = (hits.get(key) ?? []).filter((ts) => ts > cutoff)

    if (timestamps.length >= maxRequests) {
      res.setHeader('X-RateLimit-Limit', String(maxRequests))
      res.setHeader('X-RateLimit-Remaining', '0')
      next(new TooManyRequestsError())
      return
    }

    timestamps.push(now)
    hits.set(key, timestamps)
    res.setHeader('X-RateLimit-Limit', String(maxRequests))
    res.setHeader('X-RateLimit-Remaining', String(maxRequests - timestamps.length))
    next()
  }
}
