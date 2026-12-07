import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, parsePagination, sendPaginated, sendSuccess } from '../../core/response.js'
import { getDb, withTransaction } from '../../db/database.js'
import { requireAuth, requireRole } from '../auth/auth.middleware.js'
import { createNotification } from '../notifications/notifications.routes.js'

const createProductSchema = z.object({
  name: z.string().trim().min(1, 'Mahsulot nomi majburiy').max(150),
  category: z.string().trim().min(1, 'Kategoriya majburiy').max(80),
  price: z.number().positive('Narx 0 dan katta bo‘lishi kerak'),
  quantity: z.number().nonnegative('Miqdor manfiy bo‘lishi mumkin emas'),
  unit: z.string().trim().min(1).max(20).default('kg'),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().max(2_000_000).optional(),
})

const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
})

const createOrderSchema = z.object({
  deliveryAddress: z.string().trim().min(3, 'Yetkazish manzili majburiy').max(500),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().positive('Miqdor 0 dan katta bo‘lishi kerak'),
      }),
    )
    .min(1, 'Buyurtmada kamida 1 ta mahsulot bo‘lishi kerak'),
})

const ORDER_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
}

const updateOrderStatusSchema = z.object({
  status: z.enum(['confirmed', 'shipped', 'delivered', 'cancelled']),
})

interface ProductRow {
  id: string
  seller_id: string
  name: string
  category: string
  price: number
  quantity: number
  unit: string
  description: string | null
  image_url: string | null
  is_active: number
  created_at: string
  updated_at: string
}

interface OrderRow {
  id: string
  buyer_id: string
  status: string
  total_price: number
  delivery_address: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

function attachOrderItems(orders: OrderRow[]) {
  const db = getDb()
  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?')
  return orders.map((order) => ({
    ...order,
    items: itemStmt.all(order.id),
  }))
}

export const marketplaceRouter = Router()
marketplaceRouter.use(requireAuth)

marketplaceRouter.get('/products', (req, res) => {
  const db = getDb()
  const pagination = parsePagination(req)
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : ''
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : ''
  const inStockOnly = req.query.inStock === 'true'

  const clauses = ['p.is_active = 1']
  const params: Array<string | number> = []

  if (category && category !== 'all') {
    clauses.push('LOWER(p.category) = LOWER(?)')
    params.push(category)
  }
  if (search) {
    clauses.push('(LOWER(p.name) LIKE LOWER(?) OR LOWER(COALESCE(p.description, \'\')) LIKE LOWER(?))')
    params.push(`%${search}%`, `%${search}%`)
  }
  if (inStockOnly) {
    clauses.push('p.quantity > 0')
  }

  const whereSql = clauses.join(' AND ')
  const totalRow = db
    .prepare(`SELECT COUNT(*) as total FROM products p WHERE ${whereSql}`)
    .get(...params) as { total: number }

  const rows = db
    .prepare(
      `SELECT p.*, (u.first_name || ' ' || u.last_name) as seller_name
       FROM products p
       JOIN users u ON u.id = p.seller_id
       WHERE ${whereSql}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pagination.limit, pagination.offset)

  sendPaginated(res, rows, totalRow.total, pagination)
})

marketplaceRouter.get('/products/my', requireRole('farmer', 'admin'), (req, res) => {
  const db = getDb()
  const rows = db
    .prepare('SELECT * FROM products WHERE seller_id = ? ORDER BY created_at DESC')
    .all(req.user!.id)
  sendSuccess(res, rows)
})

marketplaceRouter.get('/products/:productId', (req, res) => {
  const db = getDb()
  const product = db
    .prepare(
      `SELECT p.*, (u.first_name || ' ' || u.last_name) as seller_name
       FROM products p JOIN users u ON u.id = p.seller_id
       WHERE p.id = ?`,
    )
    .get(getParam(req, 'productId'))
  if (!product) throw new NotFoundError('Mahsulot topilmadi')
  sendSuccess(res, product)
})

marketplaceRouter.post(
  '/products',
  requireRole('farmer', 'admin'),
  validateBody(createProductSchema),
  (req, res) => {
    const body = req.body as z.infer<typeof createProductSchema>
    const db = getDb()
    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    db.prepare(
      `INSERT INTO products (id, seller_id, name, category, price, quantity, unit, description, image_url, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      id,
      req.user!.id,
      body.name,
      body.category,
      body.price,
      body.quantity,
      body.unit,
      body.description ?? null,
      body.imageUrl ?? null,
      now,
      now,
    )

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id)
    sendSuccess(res, created, 201, 'Mahsulot qo‘shildi')
  },
)

marketplaceRouter.patch(
  '/products/:productId',
  requireRole('farmer', 'admin'),
  validateBody(updateProductSchema),
  (req, res) => {
    const db = getDb()
    const existing = db
      .prepare('SELECT * FROM products WHERE id = ?')
      .get(getParam(req, 'productId')) as unknown as ProductRow | undefined

    if (!existing) throw new NotFoundError('Mahsulot topilmadi')
    if (existing.seller_id !== req.user!.id && req.user!.role !== 'admin') {
      throw new ForbiddenError('Faqat o‘z mahsulotingizni tahrirlashingiz mumkin')
    }

    const body = req.body as z.infer<typeof updateProductSchema>
    const now = new Date().toISOString()

    db.prepare(
      `UPDATE products
       SET name = ?, category = ?, price = ?, quantity = ?, unit = ?, description = ?, image_url = ?, is_active = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      body.name ?? existing.name,
      body.category ?? existing.category,
      body.price ?? existing.price,
      body.quantity ?? existing.quantity,
      body.unit ?? existing.unit,
      body.description !== undefined ? body.description : existing.description,
      body.imageUrl !== undefined ? body.imageUrl : existing.image_url,
      body.isActive !== undefined ? Number(body.isActive) : existing.is_active,
      now,
      existing.id,
    )

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id)
    sendSuccess(res, updated, 200, 'Mahsulot yangilandi')
  },
)

marketplaceRouter.delete('/products/:productId', requireRole('farmer', 'admin'), (req, res) => {
  const db = getDb()
  const existing = db
    .prepare('SELECT id, seller_id FROM products WHERE id = ?')
    .get(getParam(req, 'productId')) as { id: string; seller_id: string } | undefined

  if (!existing) throw new NotFoundError('Mahsulot topilmadi')
  if (existing.seller_id !== req.user!.id && req.user!.role !== 'admin') {
    throw new ForbiddenError('Faqat o‘z mahsulotingizni o‘chirishingiz mumkin')
  }

  db.prepare('UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    existing.id,
  )
  sendSuccess(res, { deleted: true, id: existing.id })
})

marketplaceRouter.post('/orders', validateBody(createOrderSchema), (req, res) => {
  const body = req.body as z.infer<typeof createOrderSchema>
  const db = getDb()

  // Deduplicate repeated productIds in the same order request
  const groupedQuantities = new Map<string, number>()
  for (const item of body.items) {
    groupedQuantities.set(item.productId, (groupedQuantities.get(item.productId) ?? 0) + item.quantity)
  }

  const createdOrder = withTransaction(db, () => {
    const orderId = crypto.randomUUID()
    const now = new Date().toISOString()
    let totalPrice = 0
    const sellerIds = new Set<string>()

    const preparedItems: Array<{
      id: string
      productId: string
      sellerId: string
      productName: string
      quantity: number
      unitPrice: number
    }> = []

    for (const [productId, requestedQty] of groupedQuantities) {
      const product = db
        .prepare('SELECT * FROM products WHERE id = ? AND is_active = 1')
        .get(productId) as ProductRow | undefined

      if (!product) {
        throw new NotFoundError(`Mahsulot topilmadi: ${productId}`)
      }
      if (product.seller_id === req.user!.id) {
        throw new BadRequestError(`O‘zingizning mahsulotingizni (${product.name}) sotib ololmaysiz`)
      }
      if (product.quantity < requestedQty) {
        throw new BadRequestError(
          `"${product.name}" uchun yetarli zaxira yo‘q (mavjud: ${product.quantity})`,
        )
      }

      db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = ? WHERE id = ?').run(
        requestedQty,
        now,
        product.id,
      )

      totalPrice += product.price * requestedQty
      sellerIds.add(product.seller_id)
      preparedItems.push({
        id: crypto.randomUUID(),
        productId: product.id,
        sellerId: product.seller_id,
        productName: product.name,
        quantity: requestedQty,
        unitPrice: product.price,
      })
    }

    const roundedTotal = Math.round(totalPrice * 100) / 100
    db.prepare(
      `INSERT INTO orders (id, buyer_id, status, total_price, delivery_address, notes, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)`,
    ).run(orderId, req.user!.id, roundedTotal, body.deliveryAddress, body.notes ?? null, now, now)

    const insertItem = db.prepare(
      `INSERT INTO order_items (id, order_id, product_id, seller_id, product_name, quantity, unit_price)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    for (const item of preparedItems) {
      insertItem.run(
        item.id,
        orderId,
        item.productId,
        item.sellerId,
        item.productName,
        item.quantity,
        item.unitPrice,
      )
    }

    for (const sellerId of sellerIds) {
      createNotification(
        sellerId,
        'Yangi buyurtma',
        `Sizning mahsulotlaringiz uchun yangi buyurtma (#${orderId.slice(0, 8)}) keldi`,
        'order',
      )
    }

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow
    return attachOrderItems([order])[0]
  })

  sendSuccess(res, createdOrder, 201, 'Buyurtma yaratildi')
})

marketplaceRouter.get('/orders', (req, res) => {
  const db = getDb()
  const orders = db
    .prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as unknown as OrderRow[]
  sendSuccess(res, attachOrderItems(orders))
})

marketplaceRouter.get('/orders/sales', requireRole('farmer', 'admin'), (req, res) => {
  const db = getDb()
  const orders = db
    .prepare(
      `SELECT DISTINCT o.*
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE oi.seller_id = ?
       ORDER BY o.created_at DESC`,
    )
    .all(req.user!.id) as unknown as OrderRow[]
  sendSuccess(res, attachOrderItems(orders))
})

marketplaceRouter.patch(
  '/orders/:orderId/status',
  validateBody(updateOrderStatusSchema),
  (req, res) => {
    const { status: nextStatus } = req.body as z.infer<typeof updateOrderStatusSchema>
    const db = getDb()

    const updated = withTransaction(db, () => {
      const order = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(getParam(req, 'orderId')) as unknown as OrderRow | undefined

      if (!order) throw new NotFoundError('Buyurtma topilmadi')

      const isBuyer = order.buyer_id === req.user!.id
      const isAdmin = req.user!.role === 'admin'
      const sellerLink = db
        .prepare('SELECT id FROM order_items WHERE order_id = ? AND seller_id = ? LIMIT 1')
        .get(order.id, req.user!.id)
      const isSeller = Boolean(sellerLink)

      if (!isBuyer && !isSeller && !isAdmin) {
        throw new ForbiddenError('Bu buyurtmani o‘zgartirishga ruxsat yo‘q')
      }
      if (isBuyer && !isSeller && !isAdmin && nextStatus !== 'cancelled') {
        throw new ForbiddenError('Xaridor faqat pending buyurtmani bekor qila oladi')
      }

      const allowed = ORDER_TRANSITIONS[order.status] ?? []
      if (!allowed.includes(nextStatus)) {
        throw new BadRequestError(`Statusni "${order.status}" dan "${nextStatus}" ga o‘tkazib bo‘lmaydi`)
      }

      const now = new Date().toISOString()
      if (nextStatus === 'cancelled') {
        const items = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
          .all(order.id) as Array<{ product_id: string; quantity: number }>
        for (const item of items) {
          db.prepare('UPDATE products SET quantity = quantity + ?, updated_at = ? WHERE id = ?').run(
            item.quantity,
            now,
            item.product_id,
          )
        }
      }

      db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        now,
        order.id,
      )

      const refreshed = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as unknown as OrderRow
      return attachOrderItems([refreshed])[0]
    })

    sendSuccess(res, updated, 200, 'Buyurtma holati yangilandi')
  },
)
