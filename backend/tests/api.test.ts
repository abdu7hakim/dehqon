import './setup-env.js'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import { WebSocket } from 'ws'
import { createApp } from '../src/app.js'
import { hashPassword } from '../src/core/security.js'
import { closeDb, createDatabase, setDbForTesting } from '../src/db/database.js'
import { attachDeliveryWebSocket } from '../src/modules/logistics/ws.js'

let baseUrl = ''
let wsBaseUrl = ''
let server: http.Server

async function api(path: string, options: RequestInit & { token?: string } = {}) {
  const headers = new Headers(options.headers)
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const res = await fetch(`${baseUrl}${path}`, { ...options, headers })
  const text = await res.text()
  const json = text ? JSON.parse(text) : null
  return { status: res.status, headers: res.headers, body: json }
}

describe('Dehqon AI Backend Integration Tests', () => {
  let farmerToken = ''
  let buyerToken = ''
  let driverToken = ''
  let adminToken = ''
  let farmerId = ''
  let buyerId = ''
  let farmId = ''
  let cropId = ''
  let plantingId = ''
  let productId = ''
  let orderId = ''
  let driverId = ''
  let transportRequestId = ''
  let deliveryId = ''

  before(async () => {
    const db = createDatabase(':memory:')
    setDbForTesting(db)

    // Seed an admin user directly (admin self-registration is blocked by design)
    const adminId = crypto.randomUUID()
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO users (id, first_name, last_name, email, phone, password_hash, role, is_active, created_at, updated_at)
       VALUES (?, 'Super', 'Admin', 'admin@dehqon.ai', '+998900000000', ?, 'admin', 1, ?, ?)`,
    ).run(adminId, hashPassword('Admin123!'), now, now)

    const app = createApp()
    server = http.createServer(app)
    attachDeliveryWebSocket(server)

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo
        baseUrl = `http://127.0.0.1:${addr.port}`
        wsBaseUrl = `ws://127.0.0.1:${addr.port}`
        resolve()
      })
    })
  })

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
    closeDb()
  })

  it('health check & request id header work', async () => {
    const res = await api('/health')
    assert.equal(res.status, 200)
    assert.equal(res.body.status, 'ok')
    assert.ok(res.headers.get('x-request-id'))
  })

  it('registers farmer, buyer, driver and blocks self-registration as admin', async () => {
    const adminAttempt = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Hack',
        lastName: 'User',
        email: 'hack@dehqon.ai',
        password: 'Password123',
        role: 'admin',
      }),
    })
    assert.equal(adminAttempt.status, 400)

    const farmerRes = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Aziz',
        lastName: 'Karimov',
        email: 'aziz@dehqon.ai',
        password: 'Password123',
        role: 'sotuvchi', // alias normalized to 'farmer'
      }),
    })
    assert.equal(farmerRes.status, 201)
    assert.equal(farmerRes.body.data.user.role, 'farmer')
    farmerToken = farmerRes.body.data.accessToken
    farmerId = farmerRes.body.data.user.id

    const buyerRes = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Dilshod',
        lastName: 'Aliyev',
        email: 'dilshod@dehqon.ai',
        password: 'Password123',
        role: 'haridor', // alias normalized to 'buyer'
      }),
    })
    assert.equal(buyerRes.status, 201)
    assert.equal(buyerRes.body.data.user.role, 'buyer')
    buyerToken = buyerRes.body.data.accessToken
    buyerId = buyerRes.body.data.user.id

    const driverRes = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Akmal',
        lastName: 'Rahimov',
        phone: '+998901112233',
        password: 'Password123',
        role: 'driver',
      }),
    })
    assert.equal(driverRes.status, 201)
    driverToken = driverRes.body.data.accessToken

    const dupRes = await api('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        firstName: 'Aziz',
        lastName: 'Karimov',
        email: 'aziz@dehqon.ai',
        password: 'Password123',
        role: 'farmer',
      }),
    })
    assert.equal(dupRes.status, 409)
  })

  it('logs in admin & rejects refresh token on protected endpoints', async () => {
    const loginRes = await api('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'admin@dehqon.ai', password: 'Admin123!' }),
    })
    assert.equal(loginRes.status, 200)
    adminToken = loginRes.body.data.accessToken

    const badAccess = await api('/api/v1/auth/me', {
      token: loginRes.body.data.refreshToken,
    })
    assert.equal(badAccess.status, 401)

    const refreshRes = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: loginRes.body.data.refreshToken }),
    })
    assert.equal(refreshRes.status, 200)
    assert.ok(refreshRes.body.data.accessToken)
  })

  it('manages farms, fields, crops and plantings with ownership checks', async () => {
    const farmRes = await api('/api/v1/farms', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({ name: 'Vodiy Bogi', region: 'Fargona', areaHa: 10, soilType: 'qumoq' }),
    })
    assert.equal(farmRes.status, 201)
    farmId = farmRes.body.data.id

    const forbiddenFarm = await api(`/api/v1/farms/${farmId}`, { token: buyerToken })
    assert.equal(forbiddenFarm.status, 403)

    const fieldRes = await api(`/api/v1/farms/${farmId}/fields`, {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({ name: 'Dala 1', areaHa: 4 }),
    })
    assert.equal(fieldRes.status, 201)

    const cropRes = await api('/api/v1/crops', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({ name: 'Olma', category: 'Meva', growthDays: 140 }),
    })
    assert.equal(cropRes.status, 201)
    cropId = cropRes.body.data.id

    const plantRes = await api(`/api/v1/crops/plantings/farm/${farmId}`, {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({
        cropId,
        fieldId: fieldRes.body.data.id,
        areaHa: 4,
        plantedDate: '2026-03-15',
      }),
    })
    assert.equal(plantRes.status, 201)
    plantingId = plantRes.body.data.id

    const harvestRes = await api(`/api/v1/crops/plantings/${plantingId}/harvest`, {
      method: 'PATCH',
      token: farmerToken,
      body: JSON.stringify({ yieldKg: 12500 }),
    })
    assert.equal(harvestRes.status, 200)
    assert.equal(harvestRes.body.data.status, 'harvested')
  })

  it('handles marketplace products and atomic order transactions', async () => {
    const buyerCreateForbidden = await api('/api/v1/marketplace/products', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ name: 'Test', category: 'Meva', price: 1000, quantity: 10 }),
    })
    assert.equal(buyerCreateForbidden.status, 403)

    const prodRes = await api('/api/v1/marketplace/products', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({
        name: 'Qizil olma',
        category: 'Meva',
        price: 8000,
        quantity: 50,
        unit: 'kg',
      }),
    })
    assert.equal(prodRes.status, 201)
    productId = prodRes.body.data.id

    // Exceeds stock -> 400 and stock untouched
    const overOrder = await api('/api/v1/marketplace/orders', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({
        deliveryAddress: 'Toshkent, Chilonzor',
        items: [{ productId, quantity: 60 }],
      }),
    })
    assert.equal(overOrder.status, 400)

    // Valid order -> stock drops from 50 to 40
    const orderRes = await api('/api/v1/marketplace/orders', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({
        deliveryAddress: 'Toshkent, Chilonzor',
        items: [{ productId, quantity: 10 }],
      }),
    })
    assert.equal(orderRes.status, 201)
    assert.equal(orderRes.body.data.total_price, 80000)
    orderId = orderRes.body.data.id

    const checkStock = await api(`/api/v1/marketplace/products/${productId}`, { token: buyerToken })
    assert.equal(checkStock.body.data.quantity, 40)

    // Create a second order and cancel it -> stock restores
    const cancelableOrder = await api('/api/v1/marketplace/orders', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({
        deliveryAddress: 'Samarqand',
        items: [{ productId, quantity: 5 }],
      }),
    })
    assert.equal(cancelableOrder.status, 201)
    const cancelRes = await api(`/api/v1/marketplace/orders/${cancelableOrder.body.data.id}/status`, {
      method: 'PATCH',
      token: buyerToken,
      body: JSON.stringify({ status: 'cancelled' }),
    })
    assert.equal(cancelRes.status, 200)
    const restoredStock = await api(`/api/v1/marketplace/products/${productId}`, { token: buyerToken })
    assert.equal(restoredStock.body.data.quantity, 40)
  })

  it('creates payment, protects transaction ownership, and verifies Payme webhook', async () => {
    const payRes = await api('/api/v1/payments/create', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ orderId, provider: 'payme' }),
    })
    assert.equal(payRes.status, 201)
    const txnId = payRes.body.data.id

    const otherCheck = await api(`/api/v1/payments/check/${txnId}`, { token: farmerToken })
    assert.equal(otherCheck.status, 403)

    const webhookPayload = {
      method: 'PerformTransaction',
      params: { id: 'paycom-123', account: { transaction_id: txnId } },
    }
    const invalidHook = await api('/api/v1/payments/webhook/payme', {
      method: 'POST',
      headers: { 'x-paycom-signature': 'wrong-sig' },
      body: JSON.stringify(webhookPayload),
    })
    assert.equal(invalidHook.status, 400)

    const validSig = crypto
      .createHmac('sha512', process.env.PAYME_SECRET_KEY!)
      .update(JSON.stringify(webhookPayload))
      .digest('hex')
    const validHook = await api('/api/v1/payments/webhook/payme', {
      method: 'POST',
      headers: { 'x-paycom-signature': validSig },
      body: JSON.stringify(webhookPayload),
    })
    assert.equal(validHook.status, 200)
    assert.equal(validHook.body.result.success, true)

    const paidTxn = await api(`/api/v1/payments/check/${txnId}`, { token: buyerToken })
    assert.equal(paidTxn.body.data.status, 'paid')
  })

  it('manages logistics and broadcasts real-time delivery updates via WebSocket', async () => {
    const drvRes = await api('/api/v1/logistics/drivers', {
      method: 'POST',
      token: driverToken,
      body: JSON.stringify({
        name: 'Akmal Rahimov',
        phone: '+998901112233',
        vehicleType: 'MAN TGS',
        vehiclePlate: '01A123BB',
        maxWeightKg: 10000,
        currentLat: 41.3,
        currentLng: 69.2,
      }),
    })
    assert.equal(drvRes.status, 201)
    driverId = drvRes.body.data.id

    const reqRes = await api('/api/v1/logistics/requests', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({
        cropName: 'Olma',
        weightKg: 1000,
        pickupAddress: 'Toshkent',
        deliveryAddress: 'Samarqand',
        pickupLat: 41.2995,
        pickupLng: 69.2401,
        deliveryLat: 39.6542,
        deliveryLng: 66.9597,
      }),
    })
    assert.equal(reqRes.status, 201)
    assert.ok(reqRes.body.data.distance_km > 200)
    assert.ok(reqRes.body.data.estimated_price > 100000)
    transportRequestId = reqRes.body.data.id

    const delRes = await api('/api/v1/logistics/deliveries', {
      method: 'POST',
      token: driverToken,
      body: JSON.stringify({ requestId: transportRequestId, driverId }),
    })
    assert.equal(delRes.status, 201)
    deliveryId = delRes.body.data.id

    const wsMessages: Array<Record<string, unknown>> = []
    const ws = new WebSocket(`${wsBaseUrl}/ws/delivery/${deliveryId}`)
    await new Promise<void>((resolve) => {
      ws.on('open', () => resolve())
    })
    ws.on('message', (data) => {
      wsMessages.push(JSON.parse(data.toString()))
    })

    const progRes = await api(`/api/v1/logistics/deliveries/${deliveryId}/progress`, {
      method: 'PATCH',
      token: driverToken,
      body: JSON.stringify({ lat: 40.5, lng: 68.0, progress: 0.5, status: 'in_transit' }),
    })
    assert.equal(progRes.status, 200)

    await new Promise((r) => setTimeout(r, 80))
    ws.close()

    assert.ok(wsMessages.some((m) => m.type === 'delivery_update' && m.progress === 0.5))
  })

  it('serves AI endpoints and role-protected analytics', async () => {
    const yieldRes = await api('/api/v1/ai/yield-prediction', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({ areaHa: 5, cropName: 'Olma', soilType: 'qora tuproq' }),
    })
    assert.equal(yieldRes.status, 200)
    assert.ok(yieldRes.body.data.predictedYieldKg > 0)

    const diseaseRes = await api('/api/v1/ai/disease-detection', {
      method: 'POST',
      token: farmerToken,
      body: JSON.stringify({ imageBase64: 'ZmFrZQ==', cropType: 'Olma' }),
    })
    assert.equal(diseaseRes.status, 200)
    assert.ok(diseaseRes.body.data.disease)

    const marketRes = await api('/api/v1/ai/market-analysis', { token: farmerToken })
    assert.equal(marketRes.status, 200)
    assert.ok(Array.isArray(marketRes.body.data.products))

    const myStats = await api('/api/v1/analytics/me', { token: farmerToken })
    assert.equal(myStats.status, 200)
    assert.equal(myStats.body.data.role, 'farmer')

    const buyerOverview = await api('/api/v1/analytics/overview', { token: buyerToken })
    assert.equal(buyerOverview.status, 403)

    const adminOverview = await api('/api/v1/analytics/overview', { token: adminToken })
    assert.equal(adminOverview.status, 200)
    assert.ok(adminOverview.body.data.marketplace.totalOrders >= 1)

    // Notifications created for farmer during order & delivery
    const notifRes = await api('/api/v1/notifications', { token: farmerToken })
    assert.equal(notifRes.status, 200)
    assert.ok(notifRes.body.data.length >= 2)
    assert.ok(buyerId && farmerId)
  })
})
