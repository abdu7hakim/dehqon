import { apiRequest } from './api'

function normalizeProduct(row) {
  return {
    id: row.id,
    sellerId: row.seller_id,
    sellerName: row.seller_name || 'Fermer',
    name: row.name,
    category: row.category,
    price: Number(row.price),
    quantity: Number(row.quantity),
    unit: row.unit || 'kg',
    description: row.description || '',
    image: row.image_url || '',
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  }
}

function normalizeOrder(row) {
  return {
    id: row.id,
    buyerId: row.buyer_id,
    status: row.status,
    totalPrice: Number(row.total_price),
    deliveryAddress: row.delivery_address || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    items: (row.items || []).map((item) => ({
      id: item.id,
      productId: item.product_id,
      sellerId: item.seller_id,
      productName: item.product_name,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
    })),
  }
}

export async function getProducts({ search = '', category = 'all', page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (search.trim()) params.set('search', search.trim())
  if (category && category !== 'all') params.set('category', category)

  const res = await apiRequest(`/api/v1/marketplace/products?${params.toString()}`)
  return {
    items: (res.data || []).map(normalizeProduct),
    pagination: res.pagination,
  }
}

export async function getMyProducts() {
  const res = await apiRequest('/api/v1/marketplace/products/my')
  return (res.data || []).map(normalizeProduct)
}

export async function createProduct(data) {
  const payload = {
    name: data.name,
    category: data.category,
    price: Number(data.price),
    quantity: Number(data.quantity),
    unit: data.unit || 'kg',
    ...(data.description ? { description: data.description } : {}),
    ...(data.image ? { imageUrl: data.image } : {}),
  }
  const res = await apiRequest('/api/v1/marketplace/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return normalizeProduct(res.data)
}

export async function updateProduct(id, data) {
  const payload = {
    name: data.name,
    category: data.category,
    price: Number(data.price),
    quantity: Number(data.quantity),
    unit: data.unit || 'kg',
    description: data.description || '',
    imageUrl: data.image || '',
  }
  const res = await apiRequest(`/api/v1/marketplace/products/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
  return normalizeProduct(res.data)
}

export async function deleteProduct(id) {
  await apiRequest(`/api/v1/marketplace/products/${id}`, { method: 'DELETE' })
}

export async function createOrder({ deliveryAddress, notes, items }) {
  const res = await apiRequest('/api/v1/marketplace/orders', {
    method: 'POST',
    body: JSON.stringify({ deliveryAddress, notes, items }),
  })
  return normalizeOrder(res.data)
}

export async function getMyOrders() {
  const res = await apiRequest('/api/v1/marketplace/orders')
  return (res.data || []).map(normalizeOrder)
}

export async function getSellerOrders() {
  const res = await apiRequest('/api/v1/marketplace/orders/sales')
  return (res.data || []).map(normalizeOrder)
}

export async function updateOrderStatus(orderId, status) {
  const res = await apiRequest(`/api/v1/marketplace/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  return normalizeOrder(res.data)
}

export async function createPayment({ orderId, provider }) {
  const res = await apiRequest('/api/v1/payments/create', {
    method: 'POST',
    body: JSON.stringify({ orderId, provider }),
  })
  return res.data
}

/* ─── Cart helpers (persisted per user in localStorage) ─── */

function cartStorageKey(user) {
  const key = typeof user === 'string' ? user : user?.id || user?.email || 'guest'
  return `dehqon_cart_${key}`
}

export function getCart(user) {
  try {
    return JSON.parse(localStorage.getItem(cartStorageKey(user)) || '[]')
  } catch {
    return []
  }
}

export function saveCart(user, items) {
  localStorage.setItem(cartStorageKey(user), JSON.stringify(items))
}

export function addToCart(user, product) {
  const cart = getCart(user)
  const existing = cart.find((i) => i.productId === product.id)
  if (existing) {
    if (existing.quantity < product.quantity) {
      existing.quantity += 1
      existing.maxQuantity = product.quantity
    }
  } else if (product.quantity > 0) {
    cart.push({
      productId: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      unit: product.unit || 'kg',
      maxQuantity: product.quantity,
      quantity: 1,
    })
  }
  saveCart(user, cart)
  return cart
}

export function updateCartItem(user, productId, delta) {
  let cart = getCart(user)
  const idx = cart.findIndex((i) => i.productId === productId)
  if (idx === -1) return cart
  const nextQty = cart[idx].quantity + delta
  const maxQty = cart[idx].maxQuantity ?? Infinity
  if (nextQty <= 0) {
    cart = cart.filter((i) => i.productId !== productId)
  } else {
    cart[idx].quantity = Math.min(nextQty, maxQty)
  }
  saveCart(user, cart)
  return cart
}

export function removeFromCart(user, productId) {
  const cart = getCart(user).filter((i) => i.productId !== productId)
  saveCart(user, cart)
  return cart
}

export function clearCart(user) {
  saveCart(user, [])
}
