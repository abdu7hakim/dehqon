import cors from 'cors'
import express from 'express'
import { env } from './config/env.js'
import { errorHandler, NotFoundError } from './core/errors.js'
import {
  createRateLimiter,
  requestIdMiddleware,
  requestLoggerMiddleware,
} from './core/middleware.js'
import { aiRouter } from './modules/ai/ai.routes.js'
import { analyticsRouter } from './modules/analytics/analytics.routes.js'
import { authRouter } from './modules/auth/auth.routes.js'
import { cropsRouter } from './modules/crops/crops.routes.js'
import { farmsRouter } from './modules/farms/farms.routes.js'
import { logisticsRouter } from './modules/logistics/logistics.routes.js'
import { marketplaceRouter } from './modules/marketplace/marketplace.routes.js'
import { notificationsRouter } from './modules/notifications/notifications.routes.js'
import { paymentsRouter } from './modules/payments/payments.routes.js'
import { usersRouter } from './modules/users/users.routes.js'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const helmet = require('helmet')

export function createApp() {
  const app = express()

  app.use(helmet())
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '5mb' }))
  app.use(requestIdMiddleware)
  app.use(requestLoggerMiddleware)
  app.use(createRateLimiter())

  app.get('/', (_req, res) => {
    res.json({ name: 'Dehqon AI API', version: '1.0.0', docs: '/api/v1' })
  })

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  app.use('/api/v1/auth', authRouter)
  app.use('/api/v1/users', usersRouter)
  app.use('/api/v1/farms', farmsRouter)
  app.use('/api/v1/crops', cropsRouter)
  app.use('/api/v1/marketplace', marketplaceRouter)
  app.use('/api/v1/logistics', logisticsRouter)
  app.use('/api/v1/payments', paymentsRouter)
  app.use('/api/v1/ai', aiRouter)
  app.use('/api/v1/analytics', analyticsRouter)
  app.use('/api/v1/notifications', notificationsRouter)

  app.use((req, _res, next) => {
    next(new NotFoundError(`Endpoint topilmadi: ${req.method} ${req.originalUrl}`))
  })

  app.use(errorHandler)

  return app
}
