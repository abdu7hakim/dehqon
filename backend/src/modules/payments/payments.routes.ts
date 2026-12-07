import crypto from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { BadRequestError, ForbiddenError, NotFoundError } from '../../core/errors.js'
import { validateBody } from '../../core/middleware.js'
import { getParam, sendSuccess } from '../../core/response.js'
import { getDb, withTransaction } from '../../db/database.js'
import { requireAuth } from '../auth/auth.middleware.js'
import { createNotification } from '../notifications/notifications.routes.js'

const createPaymentSchema = z.object({
  orderId: z.string().min(1),
  provider: z.enum(['payme', 'click', 'cash']),
})

interface OrderRow {
  id: string
  buyer_id: string
  status: string
  total_price: number
}

interface TransactionRow {
  id: string
  order_id: string
  user_id: string
  amount: number
  provider: 'payme' | 'click' | 'cash'
  status: 'pending' | 'paid' | 'cancelled' | 'failed'
  provider_transaction_id: string | null
  payment_url: string | null
  paid_at: string | null
  created_at: string
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function buildPaymentUrl(
  provider: 'payme' | 'click' | 'cash',
  transactionId: string,
  amountUzs: number,
): string | null {
  if (provider === 'cash') return null
  if (provider === 'payme') {
    const base = env.NODE_ENV === 'production' ? 'https://checkout.payme.uz' : 'https://test.checkout.payme.uz'
    return `${base}/api/checkout?transaction_id=${transactionId}&amount=${Math.round(amountUzs * 100)}`
  }
  const base = env.NODE_ENV === 'production' ? 'https://my.click.uz' : 'https://test.my.click.uz'
  return `${base}/pay/?service_id=${env.CLICK_SERVICE_ID}&merchant_id=${env.CLICK_MERCHANT_ID}&amount=${amountUzs}&transaction_id=${transactionId}`
}

export const paymentsRouter = Router()

paymentsRouter.post('/create', requireAuth, validateBody(createPaymentSchema), (req, res) => {
  const { orderId, provider } = req.body as z.infer<typeof createPaymentSchema>
  const db = getDb()

  const order = db.prepare('SELECT id, buyer_id, status, total_price FROM orders WHERE id = ?').get(
    orderId,
  ) as OrderRow | undefined

  if (!order) throw new NotFoundError('Buyurtma topilmadi')
  if (order.buyer_id !== req.user!.id) {
    throw new ForbiddenError('Faqat o‘z buyurtmangiz uchun to‘lov yarata olasiz')
  }
  if (order.status !== 'pending') {
    throw new BadRequestError(`Buyurtma holati "${order.status}", to‘lov yaratib bo‘lmaydi`)
  }

  const transactionId = crypto.randomUUID()
  const now = new Date().toISOString()
  const paymentUrl = buildPaymentUrl(provider, transactionId, order.total_price)

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO transactions (id, order_id, user_id, amount, provider, status, payment_url, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(transactionId, order.id, req.user!.id, order.total_price, provider, paymentUrl, now)

    if (provider === 'cash') {
      db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').run(
        'confirmed',
        now,
        order.id,
      )
    }
  })

  const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId)
  sendSuccess(res, txn, 201, 'To‘lov yaratildi')
})

paymentsRouter.get('/check/:transactionId', requireAuth, (req, res) => {
  const db = getDb()
  const txn = db
    .prepare('SELECT * FROM transactions WHERE id = ?')
    .get(getParam(req, 'transactionId')) as unknown as TransactionRow | undefined

  if (!txn) throw new NotFoundError('Tranzaksiya topilmadi')
  if (txn.user_id !== req.user!.id && req.user!.role !== 'admin') {
    throw new ForbiddenError('Bu tranzaksiyani ko‘rishga ruxsat yo‘q')
  }
  sendSuccess(res, txn)
})

paymentsRouter.post('/webhook/payme', (req, res) => {
  if (!env.PAYME_SECRET_KEY) {
    throw new BadRequestError('Payme sozlanmagan')
  }

  const sign = req.header('x-paycom-signature') ?? ''
  const expected = crypto
    .createHmac('sha512', env.PAYME_SECRET_KEY)
    .update(JSON.stringify(req.body))
    .digest('hex')

  if (!safeEqualHex(sign, expected)) {
    throw new BadRequestError('Webhook imzosi noto‘g‘ri')
  }

  const method = req.body?.method as string | undefined
  const params = (req.body?.params ?? {}) as Record<string, unknown>
  const account = (params.account ?? {}) as Record<string, unknown>
  const transactionId = typeof account.transaction_id === 'string' ? account.transaction_id : ''

  const db = getDb()
  const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId) as
    | TransactionRow
    | undefined

  if (!txn) {
    res.json({ error: { code: -31050, message: 'Transaction not found' } })
    return
  }

  if (method === 'CheckPerformTransaction') {
    res.json({ result: { allow: true } })
    return
  }

  if (method === 'PerformTransaction') {
    const now = new Date().toISOString()
    withTransaction(db, () => {
      db.prepare(
        `UPDATE transactions SET status = 'paid', paid_at = ?, provider_transaction_id = ? WHERE id = ?`,
      ).run(now, String(params.id ?? ''), txn.id)
      db.prepare(`UPDATE orders SET status = 'confirmed', updated_at = ? WHERE id = ?`).run(
        now,
        txn.order_id,
      )
      createNotification(
        txn.user_id,
        'To‘lov tasdiqlandi',
        `Buyurtma #${txn.order_id.slice(0, 8)} uchun to‘lov muvaffaqiyatli amalga oshirildi`,
        'payment',
      )
    })
    res.json({ result: { success: true } })
    return
  }

  if (method === 'CancelTransaction') {
    db.prepare(`UPDATE transactions SET status = 'cancelled' WHERE id = ?`).run(txn.id)
    res.json({ result: { success: true } })
    return
  }

  res.json({ result: { success: true } })
})

paymentsRouter.post('/webhook/click', (req, res) => {
  if (!env.CLICK_SECRET_KEY) {
    throw new BadRequestError('Click sozlanmagan')
  }

  const body = (req.body ?? {}) as Record<string, unknown>
  const rawString = `${body.click_trans_id ?? ''}${body.merchant_trans_id ?? ''}${env.CLICK_SECRET_KEY}${body.amount ?? ''}${body.action ?? ''}`
  const expected = crypto.createHash('md5').update(rawString).digest('hex')
  const sign = typeof body.sign_string === 'string' ? body.sign_string : ''

  if (!safeEqualHex(sign, expected)) {
    throw new BadRequestError('Webhook imzosi noto‘g‘ri')
  }

  const transactionId = typeof body.merchant_trans_id === 'string' ? body.merchant_trans_id : ''
  const db = getDb()
  const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId) as
    | TransactionRow
    | undefined

  if (!txn) {
    res.status(404).json({ error: 'Transaction not found' })
    return
  }

  const now = new Date().toISOString()
  if (String(body.action) === '1') {
    withTransaction(db, () => {
      db.prepare(
        `UPDATE transactions SET status = 'paid', paid_at = ?, provider_transaction_id = ? WHERE id = ?`,
      ).run(now, String(body.click_trans_id ?? ''), txn.id)
      db.prepare(`UPDATE orders SET status = 'confirmed', updated_at = ? WHERE id = ?`).run(
        now,
        txn.order_id,
      )
      createNotification(
        txn.user_id,
        'To‘lov tasdiqlandi',
        `Buyurtma #${txn.order_id.slice(0, 8)} uchun Click to‘lovi tasdiqlandi`,
        'payment',
      )
    })
  } else {
    db.prepare(`UPDATE transactions SET status = 'cancelled' WHERE id = ?`).run(txn.id)
  }

  res.json({ success: true })
})
