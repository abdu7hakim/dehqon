import { useEffect, useState } from 'react'
import { getMyAnalytics, isDriverRole, isSellerRole, logout, roleLabel, updateProfile } from '../services/auth'
import { getCart } from '../services/marketplace'

export default function Profile({ user, onUserUpdate, onLogout }) {
  const [analytics, setAnalytics] = useState(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    firstName: user.firstName || '',
    lastName: user.lastName || '',
    phone: user.phone || '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  const isSeller = isSellerRole(user.role)
  const isDriver = isDriverRole(user.role)
  const cartCount = getCart(user).reduce((s, i) => s + i.quantity, 0)

  useEffect(() => {
    getMyAnalytics()
      .then(setAnalytics)
      .catch(() => {})
  }, [user.id])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const updated = await updateProfile(user.id, {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      })
      onUserUpdate(updated)
      setEditing(false)
      setSavedMsg('Profil muvaffaqiyatli yangilandi')
    } catch (err) {
      setError(err.message || 'Profilni yangilashda xatolik')
    } finally {
      setSaving(false)
    }
  }

  const statCards = isSeller
    ? [
        { label: 'Mahsulotlar', value: analytics?.products?.total ?? 0, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        { label: 'Fermalar', value: analytics?.farms?.count ?? 0, color: 'text-blue-600', bg: 'bg-blue-50' },
        { label: 'Sotuvlar', value: `${Number(analytics?.sales?.revenue ?? 0).toLocaleString()} so'm`, color: 'text-violet-600', bg: 'bg-violet-50' },
      ]
    : isDriver
      ? [
          { label: 'Jami reyslar', value: analytics?.deliveries?.total ?? 0, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: "Yo'lda", value: analytics?.deliveries?.inTransit ?? 0, color: 'text-purple-600', bg: 'bg-purple-50' },
          { label: 'Yetkazilgan', value: analytics?.deliveries?.delivered ?? 0, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ]
      : [
          { label: 'Savatda', value: cartCount, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Buyurtmalar', value: analytics?.orders?.totalOrders ?? 0, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          { label: 'Xarajatlar', value: `${Number(analytics?.orders?.totalSpent ?? 0).toLocaleString()} so'm`, color: 'text-violet-600', bg: 'bg-violet-50' },
        ]

  const initials =
    `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'U'

  return (
    <div className="max-w-lg mx-auto">
      <div className="grid grid-cols-3 gap-3 mb-6">
        {statCards.map((s) => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4 text-center`}>
            <p className={`text-base sm:text-lg font-bold ${s.color} truncate`}>{s.value}</p>
            <p className="text-[11px] text-gray-500 font-medium mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {isSeller && analytics?.products && (
        <div className="bg-white border border-gray-100 rounded-2xl p-4 mb-6">
          <div className="flex items-center justify-between">
            <span className="text-xs text-gray-500">Jami zaxiradagi mahsulot</span>
            <span className="text-lg font-bold text-gray-900">
              {Number(analytics.products.totalStock || 0).toLocaleString()}
            </span>
          </div>
          <p className="text-[11px] text-gray-400 mt-1">
            Zaxira qiymati: {Number(analytics.products.stockValue || 0).toLocaleString()} so'm
          </p>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-700">
          {savedMsg}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
        <div className="h-24 bg-gradient-to-r from-emerald-500 to-green-600" />
        <div className="px-6 pb-6">
          <div className="flex justify-center -mt-12 mb-4">
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-500 to-green-600 border-4 border-white flex items-center justify-center text-white text-2xl font-bold shadow-md">
              {initials}
            </div>
          </div>

          <div className="text-center mb-6">
            <h2 className="text-xl font-bold text-gray-900">
              {user.firstName} {user.lastName}
            </h2>
            <p className="text-sm text-gray-500">{user.email || user.phone}</p>
            <span className="inline-block mt-2 text-xs font-medium px-3 py-1 rounded-full bg-emerald-50 text-emerald-700">
              {roleLabel(user.role)}
            </span>
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="space-y-3 border-t border-gray-100 pt-4">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={form.firstName}
                  onChange={(e) => setForm((p) => ({ ...p, firstName: e.target.value }))}
                  placeholder="Ism"
                  className="px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
                <input
                  type="text"
                  value={form.lastName}
                  onChange={(e) => setForm((p) => ({ ...p, lastName: e.target.value }))}
                  placeholder="Familiya"
                  className="px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
              </div>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+998901234567"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2 bg-emerald-600 text-white text-sm font-medium rounded-xl"
                >
                  {saving ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-600 text-sm rounded-xl"
                >
                  Bekor
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 border-t border-gray-100 pt-4">
              {[
                { label: 'Ism', value: user.firstName },
                { label: 'Familiya', value: user.lastName },
                { label: 'Email', value: user.email || '—' },
                { label: 'Telefon', value: user.phone || '—' },
                { label: 'Rol', value: roleLabel(user.role) },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between text-sm">
                  <span className="text-gray-500">{label}</span>
                  <span className="font-medium text-gray-900">{value}</span>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="w-full mt-2 py-2 border border-gray-200 hover:bg-gray-50 text-gray-700 font-medium rounded-xl text-sm transition-all"
              >
                Profilni tahrirlash
              </button>
            </div>
          )}

          <button
            onClick={() => {
              logout()
              onLogout()
            }}
            className="w-full mt-3 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-xl transition-all flex items-center justify-center gap-2 text-sm"
          >
            Tizimdan chiqish
          </button>
        </div>
      </div>
    </div>
  )
}
