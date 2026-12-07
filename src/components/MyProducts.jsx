import { useEffect, useRef, useState } from 'react'
import {
  createProduct,
  deleteProduct,
  getMyProducts,
  getSellerOrders,
  updateOrderStatus,
  updateProduct,
} from '../services/marketplace'

const categories = ['Meva', 'Sabzavot', 'Don mahsulotlari', 'Chorva', 'Parranda', 'Boshqa']
const emptyForm = { name: '', category: '', price: '', quantity: '', unit: 'kg', description: '', image: '' }

const ORDER_STATUS_LABEL = {
  pending: 'Kutilmoqda',
  confirmed: 'Tasdiqlangan',
  shipped: "Yo'lga chiqqan",
  delivered: 'Yetkazilgan',
  cancelled: 'Bekor qilingan',
}

export default function MyProducts() {
  const [tab, setTab] = useState('products')
  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [imagePreview, setImagePreview] = useState(null)
  const fileRef = useRef(null)

  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [prods, sales] = await Promise.all([getMyProducts(), getSellerOrders()])
      setProducts(prods.filter((p) => p.isActive))
      setOrders(sales)
    } catch (err) {
      setError(err.message || "Ma'lumotlarni yuklashda xatolik")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([getMyProducts(), getSellerOrders()])
      .then(([prods, sales]) => {
        if (!active) return
        setProducts(prods.filter((p) => p.isActive))
        setOrders(sales)
      })
      .catch((err) => {
        if (active) setError(err.message || "Ma'lumotlarni yuklashda xatolik")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const totalStock = products.reduce((s, p) => s + (p.quantity || 0), 0)
  const activeCount = products.filter((p) => p.quantity > 0).length
  const outCount = products.filter((p) => p.quantity === 0).length
  const totalValue = products.reduce((s, p) => s + (p.quantity || 0) * Number(p.price), 0)
  const categoryCount = new Set(products.map((p) => p.category)).size

  const resetForm = () => {
    setForm(emptyForm)
    setErrors({})
    setEditingId(null)
    setShowForm(false)
    setImagePreview(null)
  }

  const openEdit = (p) => {
    setForm({
      name: p.name,
      category: p.category,
      price: String(p.price),
      quantity: String(p.quantity),
      unit: p.unit || 'kg',
      description: p.description || '',
      image: p.image || '',
    })
    setImagePreview(p.image || null)
    setErrors({})
    setEditingId(p.id)
    setShowForm(true)
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const handleImage = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setImagePreview(reader.result)
      setForm((prev) => ({ ...prev, image: reader.result }))
    }
    reader.readAsDataURL(file)
  }

  const removeImage = () => {
    setImagePreview(null)
    setForm((prev) => ({ ...prev, image: '' }))
    if (fileRef.current) fileRef.current.value = ''
  }

  const validate = () => {
    const errs = {}
    if (!form.name.trim()) errs.name = 'Nomi majburiy'
    if (!form.category) errs.category = 'Kategoriya tanlang'
    if (!form.price || isNaN(form.price) || Number(form.price) <= 0) errs.price = "Noto'g'ri narx"
    if (form.quantity === '' || isNaN(form.quantity) || Number(form.quantity) < 0) errs.quantity = "Noto'g'ri miqdor"
    return errs
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate()
    if (Object.keys(errs).length) {
      setErrors(errs)
      return
    }
    setSaving(true)
    setError('')
    try {
      const data = {
        name: form.name.trim(),
        category: form.category,
        price: Number(form.price),
        quantity: Number(form.quantity),
        unit: form.unit || 'kg',
        description: form.description,
        image: form.image,
      }
      if (editingId) {
        const updated = await updateProduct(editingId, data)
        setProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)))
      } else {
        const created = await createProduct(data)
        setProducts((prev) => [created, ...prev])
      }
      resetForm()
    } catch (err) {
      setError(err.message || 'Saqlashda xatolik')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteProduct(id)
      setProducts((prev) => prev.filter((p) => p.id !== id))
    } catch (err) {
      setError(err.message || "O'chirishda xatolik")
    }
  }

  const handleOrderStatus = async (orderId, status) => {
    try {
      const updated = await updateOrderStatus(orderId, status)
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)))
      if (status === 'cancelled') loadData()
    } catch (err) {
      setError(err.message || 'Statusni yangilashda xatolik')
    }
  }

  const inputClass = (name) =>
    `w-full px-3 py-2.5 border rounded-lg text-sm outline-none transition-all ${
      errors[name] ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white focus:border-gray-400'
    }`

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Mening mahsulotlarim</h1>
          <p className="text-sm text-gray-500 mt-1">
            {products.length} ta mahsulot • {orders.length} ta buyurtma
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-gray-100 rounded-xl p-1">
            <button
              onClick={() => setTab('products')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${tab === 'products' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
            >
              Mahsulotlar
            </button>
            <button
              onClick={() => setTab('orders')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg ${tab === 'orders' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}
            >
              Buyurtmalar ({orders.length})
            </button>
          </div>
          {tab === 'products' && (
            <button
              onClick={() => {
                if (!showForm) resetForm()
                setShowForm(!showForm)
                setEditingId(null)
              }}
              className="flex items-center gap-1.5 px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-xl transition-all"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {showForm ? 'Bekor qilish' : 'Yangi mahsulot'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {tab === 'orders' ? (
        <div className="space-y-3">
          {orders.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 text-sm">
              Hali buyurtmalar kelmagan
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Buyurtma #{order.id.slice(0, 8)}</p>
                    <p className="text-xs text-gray-400">{order.deliveryAddress}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                      {ORDER_STATUS_LABEL[order.status] || order.status}
                    </span>
                    <span className="text-sm font-bold text-gray-900">
                      {order.totalPrice.toLocaleString()} so'm
                    </span>
                  </div>
                </div>
                <div className="space-y-1 text-xs text-gray-600 mb-3">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex justify-between">
                      <span>{item.productName} × {item.quantity}</span>
                      <span>{(item.quantity * item.unitPrice).toLocaleString()} so'm</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-50">
                  {order.status === 'pending' && (
                    <>
                      <button
                        onClick={() => handleOrderStatus(order.id, 'confirmed')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg"
                      >
                        Tasdiqlash
                      </button>
                      <button
                        onClick={() => handleOrderStatus(order.id, 'cancelled')}
                        className="px-3 py-1.5 border border-red-200 text-red-600 text-xs font-medium rounded-lg hover:bg-red-50"
                      >
                        Bekor qilish
                      </button>
                    </>
                  )}
                  {order.status === 'confirmed' && (
                    <button
                      onClick={() => handleOrderStatus(order.id, 'shipped')}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg"
                    >
                      Yo'lga chiqarish
                    </button>
                  )}
                  {order.status === 'shipped' && (
                    <button
                      onClick={() => handleOrderStatus(order.id, 'delivered')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg"
                    >
                      Yetkazildi deb belgilash
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: 'Aktiv', value: activeCount, color: 'text-emerald-600', bg: 'bg-emerald-50' },
              { label: 'Tugagan', value: outCount, color: outCount > 0 ? 'text-red-500' : 'text-gray-400', bg: outCount > 0 ? 'bg-red-50' : 'bg-gray-50' },
              { label: 'Kategoriya', value: categoryCount, color: 'text-blue-600', bg: 'bg-blue-50' },
              { label: 'Zaxira', value: totalStock.toLocaleString(), color: 'text-amber-600', bg: 'bg-amber-50' },
            ].map((s) => (
              <div key={s.label} className={`${s.bg} rounded-2xl p-4`}>
                <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>

          {totalValue > 0 && (
            <div className="bg-white border border-gray-100 rounded-2xl p-4 mb-6 shadow-sm flex items-center justify-between">
              <span className="text-xs text-gray-500">Jami zaxira qiymati</span>
              <span className="text-lg font-bold text-gray-900">{totalValue.toLocaleString()} so'm</span>
            </div>
          )}

          {showForm && (
            <form onSubmit={handleSubmit} className="bg-white border border-gray-100 rounded-2xl p-6 mb-8 shadow-sm">
              <h3 className="text-base font-semibold text-gray-900 mb-5">
                {editingId ? 'Mahsulotni tahrirlash' : "Yangi mahsulot qo'shish"}
              </h3>
              <div className="mb-5">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Mahsulot rasmi</label>
                <div className="flex items-center gap-4">
                  <div className={`w-24 h-24 rounded-xl border-2 border-dashed flex items-center justify-center overflow-hidden ${imagePreview ? 'border-emerald-200' : 'border-gray-200'}`}>
                    {imagePreview ? (
                      <img src={imagePreview} alt="preview" className="w-full h-full object-cover" />
                    ) : (
                      <svg className="w-8 h-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.41a2.25 2.25 0 013.182 0l2.909 2.91m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
                      </svg>
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <input ref={fileRef} type="file" accept="image/*" onChange={handleImage} className="hidden" id="productImage" />
                    <label htmlFor="productImage" className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-50 cursor-pointer text-center">
                      Rasm tanlash
                    </label>
                    {imagePreview && (
                      <button type="button" onClick={removeImage} className="text-xs text-red-500 hover:text-red-600">
                        O'chirish
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">Mahsulot nomi</label>
                  <input type="text" name="name" value={form.name} onChange={handleChange} placeholder="Olma" className={inputClass('name')} />
                  {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">Kategoriya</label>
                  <select name="category" value={form.category} onChange={handleChange} className={inputClass('category')}>
                    <option value="">Tanlang</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {errors.category && <p className="text-red-500 text-xs mt-1">{errors.category}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">Narxi (so'm)</label>
                  <input type="number" name="price" value={form.price} onChange={handleChange} placeholder="15000" className={inputClass('price')} />
                  {errors.price && <p className="text-red-500 text-xs mt-1">{errors.price}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">Soni</label>
                  <input type="number" name="quantity" value={form.quantity} onChange={handleChange} placeholder="100" className={inputClass('quantity')} />
                  {errors.quantity && <p className="text-red-500 text-xs mt-1">{errors.quantity}</p>}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1.5">O'lchov birligi</label>
                  <select name="unit" value={form.unit} onChange={handleChange} className={inputClass('unit')}>
                    <option value="kg">kg</option>
                    <option value="dona">dona</option>
                    <option value="litr">litr</option>
                    <option value="qop">qop</option>
                  </select>
                </div>
              </div>
              <div className="mb-4">
                <label className="block text-xs font-medium text-gray-600 mb-1.5">Tavsif</label>
                <textarea name="description" value={form.description} onChange={handleChange} placeholder="Mahsulot haqida qisqacha..." rows={2} className={inputClass('description')} />
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={saving} className="px-6 py-2.5 bg-gray-900 hover:bg-gray-800 disabled:bg-gray-400 text-white text-sm font-medium rounded-xl transition-all">
                  {saving ? 'Saqlanmoqda...' : editingId ? 'Saqlash' : "Qo'shish"}
                </button>
                <button type="button" onClick={resetForm} className="px-6 py-2.5 border border-gray-200 text-gray-600 text-sm font-medium rounded-xl hover:bg-gray-50 transition-all">
                  Bekor qilish
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="bg-white border border-gray-100 rounded-2xl h-64 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 && !showForm ? (
            <div className="text-center py-24">
              <p className="text-base font-medium text-gray-900">Hali mahsulot yo'q</p>
              <p className="text-sm text-gray-400 mt-1">Yangi mahsulot qo'shish uchun yuqoridagi tugmani bosing</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((p) => {
                const outOfStock = p.quantity === 0
                return (
                  <div key={p.id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden hover:shadow-sm transition-all flex flex-col">
                    <div className={`h-40 flex items-center justify-center ${p.image ? '' : outOfStock ? 'bg-gray-50' : 'bg-emerald-50'} overflow-hidden relative`}>
                      {outOfStock && (
                        <div className="absolute top-2 right-2 z-10">
                          <span className="text-[11px] font-medium text-red-500 bg-white/90 px-2 py-0.5 rounded-full shadow-sm">Tugagan</span>
                        </div>
                      )}
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                      ) : (
                        <svg className={`w-10 h-10 ${outOfStock ? 'text-gray-300' : 'text-emerald-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272" />
                        </svg>
                      )}
                    </div>
                    <div className="p-4 flex flex-col flex-1">
                      <span className={`w-fit text-[11px] font-medium px-2 py-0.5 rounded-full ${outOfStock ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-600'}`}>
                        {p.category}
                      </span>
                      <h3 className="text-sm font-semibold text-gray-900 mt-2">{p.name}</h3>
                      {p.description && <p className="text-xs text-gray-400 mt-1 mb-3 line-clamp-2">{p.description}</p>}
                      <div className="flex items-end justify-between mt-auto pt-3 border-t border-gray-50">
                        <div>
                          <p className="text-lg font-bold text-gray-900">{Number(p.price).toLocaleString()} so'm</p>
                          <p className={`text-xs mt-0.5 ${outOfStock ? 'text-red-400' : 'text-gray-400'}`}>
                            {p.quantity} {p.unit} qoldi
                          </p>
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => openEdit(p)} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-all">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                            </svg>
                          </button>
                          <button onClick={() => handleDelete(p.id)} className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
