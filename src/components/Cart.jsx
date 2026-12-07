import { useEffect, useState } from 'react'
import {
  clearCart,
  createOrder,
  createPayment,
  getCart,
  getMyOrders,
  removeFromCart,
  updateCartItem,
  updateOrderStatus,
} from '../services/marketplace'

const ORDER_STATUS = {
  pending: { label: 'Kutilmoqda', cls: 'bg-yellow-50 text-yellow-700' },
  confirmed: { label: 'Tasdiqlangan', cls: 'bg-blue-50 text-blue-700' },
  shipped: { label: "Yo'lda", cls: 'bg-purple-50 text-purple-700' },
  delivered: { label: 'Yetkazilgan', cls: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'Bekor qilingan', cls: 'bg-red-50 text-red-600' },
}

export default function Cart({ user, onCartUpdate }) {
  const [tab, setTab] = useState('cart')
  const [cart, setCart] = useState(() => getCart(user))
  const [orders, setOrders] = useState([])
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [provider, setProvider] = useState('cash')
  const [submitting, setSubmitting] = useState(false)
  const [checkoutMsg, setCheckoutMsg] = useState(null)
  const [error, setError] = useState('')
  const [showConfirm, setShowConfirm] = useState(false)

  const total = cart.reduce((s, i) => s + i.price * i.quantity, 0)
  const totalItems = cart.reduce((s, i) => s + i.quantity, 0)

  const loadOrders = async () => {
    try {
      const list = await getMyOrders()
      setOrders(list)
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    let active = true
    getMyOrders()
      .then((list) => {
        if (active) setOrders(list)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  const handleUpdate = (productId, delta) => {
    setCart(updateCartItem(user, productId, delta))
    onCartUpdate()
  }

  const handleRemove = (productId) => {
    setCart(removeFromCart(user, productId))
    onCartUpdate()
  }

  const handleClear = () => {
    clearCart(user)
    setCart([])
    onCartUpdate()
    setShowConfirm(false)
  }

  const handleCheckout = async (e) => {
    e.preventDefault()
    if (!deliveryAddress.trim()) {
      setError('Yetkazib berish manzilini kiriting')
      return
    }
    setSubmitting(true)
    setError('')
    setCheckoutMsg(null)

    try {
      const order = await createOrder({
        deliveryAddress: deliveryAddress.trim(),
        notes: notes.trim() || undefined,
        items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      })

      const payment = await createPayment({ orderId: order.id, provider })

      clearCart(user)
      setCart([])
      onCartUpdate()
      setDeliveryAddress('')
      setNotes('')
      await loadOrders()

      setCheckoutMsg({
        orderId: order.id,
        provider,
        paymentUrl: payment.payment_url,
      })
      setTab('orders')
    } catch (err) {
      setError(err.message || 'Buyurtma berishda xatolik')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancelOrder = async (orderId) => {
    try {
      const updated = await updateOrderStatus(orderId, 'cancelled')
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)))
    } catch (err) {
      setError(err.message || 'Bekor qilishda xatolik')
    }
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Savat va Buyurtmalar</h1>
          <p className="text-sm text-gray-500 mt-1">
            {totalItems} ta savatda • {orders.length} ta buyurtma
          </p>
        </div>
        <div className="flex bg-gray-100 rounded-xl p-1">
          <button
            onClick={() => setTab('cart')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${tab === 'cart' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
          >
            Savat ({totalItems})
          </button>
          <button
            onClick={() => setTab('orders')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${tab === 'orders' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
          >
            Buyurtmalarim ({orders.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {checkoutMsg && (
        <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          <p className="font-medium">
            Buyurtma #{checkoutMsg.orderId.slice(0, 8)} muvaffaqiyatli yaratildi!
          </p>
          {checkoutMsg.paymentUrl && (
            <a
              href={checkoutMsg.paymentUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block mt-1.5 text-xs font-semibold underline text-emerald-700"
            >
              {checkoutMsg.provider.toUpperCase()} orqali to'lov sahifasiga o'tish →
            </a>
          )}
        </div>
      )}

      {tab === 'orders' ? (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 text-sm">
              Hali buyurtmalaringiz yo'q
            </div>
          ) : (
            orders.map((order) => {
              const badge = ORDER_STATUS[order.status] || { label: order.status, cls: 'bg-gray-100 text-gray-600' }
              return (
                <div key={order.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">Buyurtma #{order.id.slice(0, 8)}</p>
                      <p className="text-xs text-gray-400">{order.deliveryAddress}</p>
                    </div>
                    <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-gray-600 my-3 border-y border-gray-50 py-2">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between">
                        <span>{item.productName} × {item.quantity}</span>
                        <span>{(item.quantity * item.unitPrice).toLocaleString()} so'm</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-gray-900">
                      Jami: {order.totalPrice.toLocaleString()} so'm
                    </span>
                    {order.status === 'pending' && (
                      <button
                        onClick={() => handleCancelOrder(order.id)}
                        className="px-3 py-1.5 border border-red-200 text-red-600 text-xs font-medium rounded-lg hover:bg-red-50"
                      >
                        Bekor qilish
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      ) : cart.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-base font-medium text-gray-900">Savat bo'sh</p>
          <p className="text-sm text-gray-400 mt-1">Mahsulotlarni ko'rish uchun Marketplace ga o'ting</p>
        </div>
      ) : (
        <>
          <div className="flex justify-end mb-3">
            {showConfirm ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">Ishonchingiz komilmi?</span>
                <button onClick={handleClear} className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-medium rounded-lg">Ha</button>
                <button onClick={() => setShowConfirm(false)} className="px-3 py-1.5 border border-gray-200 text-gray-600 text-xs font-medium rounded-lg">Yo'q</button>
              </div>
            ) : (
              <button onClick={() => setShowConfirm(true)} className="px-3.5 py-1.5 border border-red-200 text-red-500 text-xs font-medium rounded-xl hover:bg-red-50">
                Savatni tozalash
              </button>
            )}
          </div>

          <div className="space-y-3">
            {cart.map((item) => (
              <div key={item.productId} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  {item.category && (
                    <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                      {item.category}
                    </span>
                  )}
                  <h3 className="font-medium text-gray-900 text-sm mt-1">{item.name}</h3>
                  <p className="text-sm font-bold text-gray-900 mt-0.5">
                    {item.price.toLocaleString()} so'm/{item.unit || 'kg'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleUpdate(item.productId, -1)}
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 text-sm"
                  >−</button>
                  <span className="w-8 text-center text-sm font-semibold text-gray-900">{item.quantity}</span>
                  <button
                    onClick={() => handleUpdate(item.productId, 1)}
                    disabled={item.maxQuantity && item.quantity >= item.maxQuantity}
                    className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 disabled:opacity-40 text-sm"
                  >+</button>
                </div>
                <p className="text-sm font-bold text-gray-900 w-24 text-right">
                  {(item.price * item.quantity).toLocaleString()} so'm
                </p>
                <button
                  onClick={() => handleRemove(item.productId)}
                  className="p-2 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCheckout} className="mt-6 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Yetkazib berish manzili</label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Toshkent, Chilonzor 9-kvartal"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:border-emerald-500"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">To'lov usuli</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:border-emerald-500"
                >
                  <option value="cash">Naqd pul (yetkazilganda)</option>
                  <option value="payme">Payme</option>
                  <option value="click">Click</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Izoh (ixtiyoriy)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Qo'shimcha ma'lumot..."
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="border-t border-gray-100 pt-3 flex items-center justify-between">
              <span className="text-base font-semibold text-gray-900">Jami ({totalItems} ta):</span>
              <span className="text-2xl font-bold text-gray-900">{total.toLocaleString()} so'm</span>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-medium rounded-xl transition-all flex items-center justify-center gap-2"
            >
              {submitting ? 'Rasmiylashtirilmoqda...' : 'Xarid qilish'}
            </button>
          </form>
        </>
      )}
    </div>
  )
}
