import { Router } from 'express'
import { sendSuccess } from '../../core/response.js'
import { getDb } from '../../db/database.js'
import { requireAuth, requireRole } from '../auth/auth.middleware.js'

export const analyticsRouter = Router()
analyticsRouter.use(requireAuth)

analyticsRouter.get('/me', (req, res) => {
  const db = getDb()
  const user = req.user!

  if (user.role === 'farmer') {
    const farms = db
      .prepare('SELECT COUNT(*) as count, COALESCE(SUM(area_ha), 0) as totalAreaHa FROM farms WHERE user_id = ?')
      .get(user.id) as { count: number; totalAreaHa: number }

    const products = db
      .prepare(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN quantity > 0 AND is_active = 1 THEN 1 ELSE 0 END) as active,
                COALESCE(SUM(CASE WHEN is_active = 1 THEN quantity ELSE 0 END), 0) as totalStock,
                COALESCE(SUM(CASE WHEN is_active = 1 THEN quantity * price ELSE 0 END), 0) as stockValue
         FROM products WHERE seller_id = ?`,
      )
      .get(user.id)

    const sales = db
      .prepare(
        `SELECT COUNT(DISTINCT o.id) as ordersCount,
                COALESCE(SUM(oi.quantity * oi.unit_price), 0) as revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.seller_id = ? AND o.status != 'cancelled'`,
      )
      .get(user.id)

    sendSuccess(res, { role: user.role, farms, products, sales })
    return
  }

  if (user.role === 'driver') {
    const deliveries = db
      .prepare(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN d.status = 'delivered' THEN 1 ELSE 0 END) as delivered,
                SUM(CASE WHEN d.status = 'in_transit' THEN 1 ELSE 0 END) as inTransit
         FROM deliveries d
         JOIN drivers drv ON drv.id = d.driver_id
         WHERE drv.user_id = ?`,
      )
      .get(user.id)
    sendSuccess(res, { role: user.role, deliveries })
    return
  }

  const buyerOrders = db
    .prepare(
      `SELECT COUNT(*) as totalOrders,
              COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_price ELSE 0 END), 0) as totalSpent
       FROM orders WHERE buyer_id = ?`,
    )
    .get(user.id)

  sendSuccess(res, { role: user.role, orders: buyerOrders })
})

analyticsRouter.get('/overview', requireRole('admin'), (_req, res) => {
  const db = getDb()
  const users = db.prepare('SELECT role, COUNT(*) as count FROM users GROUP BY role').all()
  const marketplace = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM products WHERE is_active = 1) as activeProducts,
         (SELECT COUNT(*) FROM orders) as totalOrders,
         (SELECT COALESCE(SUM(total_price), 0) FROM orders WHERE status != 'cancelled') as grossOrderVolume`,
    )
    .get()
  const logistics = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM transport_requests) as totalRequests,
         (SELECT COUNT(*) FROM drivers) as totalDrivers,
         (SELECT COUNT(*) FROM deliveries WHERE status = 'delivered') as deliveredCount`,
    )
    .get()
  const payments = db
    .prepare(
      `SELECT COUNT(*) as totalTransactions,
              COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as paidVolume
       FROM transactions`,
    )
    .get()

  sendSuccess(res, { users, marketplace, logistics, payments })
})
