import { Fragment, useCallback, useEffect, useState } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { isDriverRole } from '../services/auth'
import {
  assignDelivery,
  createTransportRequest,
  getDeliveries,
  getDrivers,
  getTransportRequests,
  registerDriver,
  subscribeDeliverySocket,
  updateDeliveryProgress,
} from '../services/logistics'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

const customIcons = {
  pickup: new L.DivIcon({
    html: '<div style="background:#059669;width:1.4rem;height:1.4rem;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>',
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }),
  delivery: new L.DivIcon({
    html: '<div style="background:#dc2626;width:1.4rem;height:1.4rem;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>',
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }),
  driver: new L.DivIcon({
    html: '<div style="background:#2563eb;width:1.4rem;height:1.4rem;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>',
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  }),
  live: new L.DivIcon({
    html: '<div style="background:#7c3aed;width:1.2rem;height:1.2rem;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 4px rgba(124,58,237,.35)"></div>',
    className: '',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  }),
}

const tabs = [
  { id: 'deliveries', label: 'Yetkazib berishlar' },
  { id: 'requests', label: "Transport so'rovlari" },
  { id: 'drivers', label: 'Haydovchilar' },
]

const emptyReq = {
  cropName: '',
  pickupAddress: '',
  deliveryAddress: '',
  weightKg: '',
  pickupLat: '41.2995',
  pickupLng: '69.2401',
  deliveryLat: '39.6542',
  deliveryLng: '66.9597',
  description: '',
}

function FitBounds({ points }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => L.latLng(p[0], p[1])))
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40] })
    }
  }, [map, points])
  return null
}

export default function Logistics({ user }) {
  const [tab, setTab] = useState('deliveries')
  const [requests, setRequests] = useState([])
  const [drivers, setDrivers] = useState([])
  const [deliveries, setDeliveries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyReq)
  const [selectedDriverForReq, setSelectedDriverForReq] = useState({})
  const [driverRegForm, setDriverRegForm] = useState({
    name: `${user.firstName} ${user.lastName}`,
    phone: user.phone || '+998901234567',
    vehicleType: 'MAN TGS',
    vehiclePlate: '',
    maxWeightKg: '5000',
  })

  const isDriver = isDriverRole(user.role)
  const myDriverProfile = drivers.find((d) => d.userId === user.id)

  const loadAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [reqs, drvs, dels] = await Promise.all([
        getTransportRequests(),
        getDrivers(),
        getDeliveries(),
      ])
      setRequests(reqs)
      setDrivers(drvs)
      setDeliveries(dels)
    } catch (err) {
      setError(err.message || "Logistika ma'lumotlarini yuklab bo'lmadi")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([getTransportRequests(), getDrivers(), getDeliveries()])
      .then(([reqs, drvs, dels]) => {
        if (!active) return
        setRequests(reqs)
        setDrivers(drvs)
        setDeliveries(dels)
      })
      .catch((err) => {
        if (active) setError(err.message || "Logistika ma'lumotlarini yuklab bo'lmadi")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const activeDeliveryKey = deliveries
    .filter((d) => d.status === 'assigned' || d.status === 'in_transit')
    .map((d) => d.id)
    .sort()
    .join(',')

  // Subscribe to WebSocket updates for active deliveries
  useEffect(() => {
    const activeIds = activeDeliveryKey ? activeDeliveryKey.split(',') : []

    const unsubs = activeIds.map((id) =>
      subscribeDeliverySocket(id, (msg) => {
        setDeliveries((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: msg.status ?? d.status,
                  progress: msg.progress ?? d.progress,
                  currentLat: msg.lat ?? d.currentLat,
                  currentLng: msg.lng ?? d.currentLng,
                  deliveredAt: msg.deliveredAt ?? d.deliveredAt,
                }
              : d,
          ),
        )
      }),
    )

    return () => {
      unsubs.forEach((fn) => fn())
    }
  }, [activeDeliveryKey])

  const handleSubmitRequest = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const created = await createTransportRequest({
        ...form,
        pickupLat: form.pickupLat ? Number(form.pickupLat) : undefined,
        pickupLng: form.pickupLng ? Number(form.pickupLng) : undefined,
        deliveryLat: form.deliveryLat ? Number(form.deliveryLat) : undefined,
        deliveryLng: form.deliveryLng ? Number(form.deliveryLng) : undefined,
      })
      setRequests((prev) => [created, ...prev])
      setForm(emptyReq)
      setShowForm(false)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAssignDriver = async (requestId) => {
    const driverId = selectedDriverForReq[requestId] || myDriverProfile?.id
    if (!driverId) {
      setError('Haydovchini tanlang')
      return
    }
    setError('')
    try {
      await assignDelivery({ requestId, driverId })
      await loadAll()
      setTab('deliveries')
    } catch (err) {
      setError(err.message)
    }
  }

  const handleRegisterDriver = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await registerDriver(driverRegForm)
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const handleAdvanceDelivery = async (d, nextStatus, nextProgress) => {
    setError('')
    try {
      const lat =
        d.pickupLat && d.deliveryLat
          ? d.pickupLat + (d.deliveryLat - d.pickupLat) * nextProgress
          : d.currentLat
      const lng =
        d.pickupLng && d.deliveryLng
          ? d.pickupLng + (d.deliveryLng - d.pickupLng) * nextProgress
          : d.currentLng

      await updateDeliveryProgress(d.id, {
        status: nextStatus,
        progress: nextProgress,
        lat,
        lng,
      })
      await loadAll()
    } catch (err) {
      setError(err.message)
    }
  }

  const statusColor = (s) => {
    const map = {
      pending: 'bg-yellow-50 text-yellow-600',
      assigned: 'bg-blue-50 text-blue-600',
      in_transit: 'bg-purple-50 text-purple-600',
      delivered: 'bg-emerald-50 text-emerald-600',
      cancelled: 'bg-red-50 text-red-500',
    }
    return map[s] || 'bg-gray-50 text-gray-500'
  }
  const statusLabel = (s) => {
    const map = {
      pending: 'Kutilmoqda',
      assigned: 'Haydovchi tayinlangan',
      in_transit: "Yo'lda",
      delivered: 'Yetkazilgan',
      cancelled: 'Bekor qilingan',
    }
    return map[s] || s
  }

  const inTransit = deliveries.filter((d) => d.status === 'in_transit' || d.status === 'assigned')
  const availableDrivers = drivers.filter((d) => d.isAvailable)

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-gray-900">Logistika</h1>
        <p className="text-sm text-gray-500 mt-1">Mahsulotlarni tashish va real-time WebSocket kuzatuv</p>
      </div>

      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Driver self-registration card if driver user has no vehicle profile yet */}
      {isDriver && !loading && !myDriverProfile && (
        <form onSubmit={handleRegisterDriver} className="bg-blue-50 border border-blue-200 rounded-2xl p-5 mb-6">
          <h3 className="text-sm font-semibold text-blue-900 mb-3">Haydovchi profilini faollashtirish</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={driverRegForm.vehicleType}
              onChange={(e) => setDriverRegForm((p) => ({ ...p, vehicleType: e.target.value }))}
              placeholder="Transport turi (MAN TGS)"
              className="px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs"
              required
            />
            <input
              type="text"
              value={driverRegForm.vehiclePlate}
              onChange={(e) => setDriverRegForm((p) => ({ ...p, vehiclePlate: e.target.value }))}
              placeholder="Davlat raqami (01 A 123 BB)"
              className="px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs"
              required
            />
            <input
              type="number"
              value={driverRegForm.maxWeightKg}
              onChange={(e) => setDriverRegForm((p) => ({ ...p, maxWeightKg: e.target.value }))}
              placeholder="Yuk sig'imi (kg)"
              className="px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs"
              required
            />
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-xl">
              Profilni saqlash
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Faol yetkazishlar', value: inTransit.length, color: 'text-purple-600', bg: 'bg-purple-50' },
          { label: "Bo'sh haydovchilar", value: `${availableDrivers.length}/${drivers.length}`, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: "Jami so'rovlar", value: requests.length, color: 'text-amber-600', bg: 'bg-amber-50' },
          { label: 'Yetkazilgan', value: deliveries.filter((d) => d.status === 'delivered').length, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ].map((s) => (
          <div key={s.label} className={`${s.bg} rounded-2xl p-4`}>
            <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-xs text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6 w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-all ${
              tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-500">{requests.length} ta so'rov</p>
            {!isDriver && (
              <button
                onClick={() => setShowForm(!showForm)}
                className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white text-sm font-medium rounded-xl"
              >
                {showForm ? 'Bekor qilish' : "+ Yangi so'rov"}
              </button>
            )}
          </div>

          {showForm && (
            <form onSubmit={handleSubmitRequest} className="bg-white border border-gray-100 rounded-2xl p-6 mb-6 shadow-sm">
              <h3 className="text-base font-semibold text-gray-900 mb-4">Yangi transport so'rovi</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                <input
                  type="text"
                  value={form.cropName}
                  onChange={(e) => setForm((p) => ({ ...p, cropName: e.target.value }))}
                  placeholder="Mahsulot (Olma)"
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
                <input
                  type="text"
                  value={form.pickupAddress}
                  onChange={(e) => setForm((p) => ({ ...p, pickupAddress: e.target.value }))}
                  placeholder="Qayerdan (Toshkent)"
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
                <input
                  type="text"
                  value={form.deliveryAddress}
                  onChange={(e) => setForm((p) => ({ ...p, deliveryAddress: e.target.value }))}
                  placeholder="Qayerga (Samarqand)"
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
                <input
                  type="number"
                  value={form.weightKg}
                  onChange={(e) => setForm((p) => ({ ...p, weightKg: e.target.value }))}
                  placeholder="Og'irligi (kg)"
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none"
                  required
                />
              </div>
              <details className="mb-4">
                <summary className="text-xs text-gray-500 cursor-pointer">Koordinatalar (narx/masofa hisobi uchun)</summary>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                  <input type="number" step="any" value={form.pickupLat} onChange={(e) => setForm((p) => ({ ...p, pickupLat: e.target.value }))} placeholder="Pickup Lat" className="px-3 py-2 border border-gray-200 rounded-xl text-xs" />
                  <input type="number" step="any" value={form.pickupLng} onChange={(e) => setForm((p) => ({ ...p, pickupLng: e.target.value }))} placeholder="Pickup Lng" className="px-3 py-2 border border-gray-200 rounded-xl text-xs" />
                  <input type="number" step="any" value={form.deliveryLat} onChange={(e) => setForm((p) => ({ ...p, deliveryLat: e.target.value }))} placeholder="Delivery Lat" className="px-3 py-2 border border-gray-200 rounded-xl text-xs" />
                  <input type="number" step="any" value={form.deliveryLng} onChange={(e) => setForm((p) => ({ ...p, deliveryLng: e.target.value }))} placeholder="Delivery Lng" className="px-3 py-2 border border-gray-200 rounded-xl text-xs" />
                </div>
              </details>
              <button type="submit" className="px-5 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-xl">
                So'rov yuborish
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3 space-y-3 max-h-[600px] overflow-y-auto pr-1">
              {requests.length === 0 ? (
                <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 text-sm">
                  Hali so'rov yo'q
                </div>
              ) : (
                requests.map((r) => (
                  <div key={r.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {r.pickupAddress} → {r.deliveryAddress}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {r.cropName} • {r.weightKg} kg
                          {r.distanceKm ? ` • ${r.distanceKm} km` : ''}
                          {r.estimatedPrice ? ` • ~${Number(r.estimatedPrice).toLocaleString()} so'm` : ''}
                        </p>
                      </div>
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${statusColor(r.status)}`}>
                        {statusLabel(r.status)}
                      </span>
                    </div>

                    {r.status === 'pending' && (availableDrivers.length > 0 || myDriverProfile) && (
                      <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-50">
                        {!isDriver && (
                          <select
                            value={selectedDriverForReq[r.id] || ''}
                            onChange={(e) =>
                              setSelectedDriverForReq((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className="flex-1 min-w-[180px] px-3 py-1.5 border border-gray-200 rounded-lg text-xs"
                          >
                            <option value="">Haydovchi tanlang</option>
                            {availableDrivers
                              .filter((d) => d.maxWeightKg >= r.weightKg)
                              .map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name} ({d.vehicleType}, max {d.maxWeightKg} kg)
                                </option>
                              ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAssignDriver(r.id)}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg"
                        >
                          {isDriver ? 'Buyurtmani qabul qilish' : 'Haydovchi biriktirish'}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="lg:col-span-2 bg-gray-50 rounded-2xl overflow-hidden h-[400px] lg:h-[550px]">
              <MapContainer center={[41.3, 69.2]} zoom={5} className="w-full h-full" zoomControl={false}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {requests
                  .filter((r) => r.pickupLat && r.deliveryLat)
                  .slice(0, 20)
                  .map((r) => (
                    <Fragment key={r.id}>
                      <Marker position={[r.pickupLat, r.pickupLng]} icon={customIcons.pickup}>
                        <Popup>{r.pickupAddress}</Popup>
                      </Marker>
                      <Marker position={[r.deliveryLat, r.deliveryLng]} icon={customIcons.delivery}>
                        <Popup>{r.deliveryAddress}</Popup>
                      </Marker>
                      <Polyline
                        positions={[[r.pickupLat, r.pickupLng], [r.deliveryLat, r.deliveryLng]]}
                        color="#059669"
                        weight={1.5}
                        dashArray="6 4"
                        opacity={0.5}
                      />
                    </Fragment>
                  ))}
                <FitBounds
                  points={requests
                    .filter((r) => r.pickupLat && r.deliveryLat)
                    .flatMap((r) => [[r.pickupLat, r.pickupLng], [r.deliveryLat, r.deliveryLng]])}
                />
              </MapContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'drivers' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-3 space-y-3">
            {drivers.length === 0 ? (
              <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 text-sm">
                Hali haydovchi yo'q
              </div>
            ) : (
              drivers.map((d) => (
                <div key={d.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-sm font-medium text-gray-900">{d.name}</p>
                      <p className="text-xs text-gray-400">{d.vehicleType} • {d.vehiclePlate}</p>
                    </div>
                    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${d.isAvailable ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>
                      {d.isAvailable ? "Bo'sh" : 'Band'}
                    </span>
                  </div>
                  <div className="flex gap-4 text-xs text-gray-500">
                    <span>📦 Max {d.maxWeightKg} kg</span>
                    <span>📞 {d.phone}</span>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="lg:col-span-2 bg-gray-50 rounded-2xl overflow-hidden h-[450px]">
            <MapContainer center={[41.3, 69.2]} zoom={6} className="w-full h-full" zoomControl={false}>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {drivers.map((d) => (
                <Marker key={d.id} position={[d.lat, d.lng]} icon={customIcons.driver}>
                  <Popup>
                    <div className="text-xs">
                      <p className="font-medium">{d.name}</p>
                      <p>{d.vehicleType} • {d.vehiclePlate}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}
              <FitBounds points={drivers.map((d) => [d.lat, d.lng])} />
            </MapContainer>
          </div>
        </div>
      )}

      {tab === 'deliveries' && (
        <div>
          {inTransit.some((d) => d.pickupLat && d.deliveryLat) && (
            <div className="bg-gray-50 rounded-2xl overflow-hidden h-[380px] mb-6">
              <MapContainer center={[40.5, 68]} zoom={6} className="w-full h-full" zoomControl={false}>
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {inTransit
                  .filter((d) => d.pickupLat && d.deliveryLat)
                  .map((d) => (
                    <Fragment key={d.id}>
                      <Marker position={[d.pickupLat, d.pickupLng]} icon={customIcons.pickup}>
                        <Popup>{d.pickupAddress}</Popup>
                      </Marker>
                      <Marker position={[d.deliveryLat, d.deliveryLng]} icon={customIcons.delivery}>
                        <Popup>{d.deliveryAddress}</Popup>
                      </Marker>
                      <Polyline
                        positions={[[d.pickupLat, d.pickupLng], [d.deliveryLat, d.deliveryLng]]}
                        color="#059669"
                        weight={2}
                        dashArray="8 6"
                      />
                      <Marker position={[d.currentLat, d.currentLng]} icon={customIcons.live}>
                        <Popup>
                          <div className="text-xs">
                            <p className="font-medium">{d.cropName}</p>
                            <p>{Math.round(d.progress * 100)}% bajarildi</p>
                          </div>
                        </Popup>
                      </Marker>
                    </Fragment>
                  ))}
                <FitBounds
                  points={inTransit
                    .filter((d) => d.pickupLat && d.deliveryLat)
                    .flatMap((d) => [
                      [d.pickupLat, d.pickupLng],
                      [d.deliveryLat, d.deliveryLng],
                      [d.currentLat, d.currentLng],
                    ])}
                />
              </MapContainer>
            </div>
          )}

          <div className="space-y-3">
            {deliveries.length === 0 ? (
              <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center text-gray-400 text-sm">
                Hali yetkazib berishlar yo'q
              </div>
            ) : (
              deliveries.map((d) => {
                const pct = Math.round((d.progress || 0) * 100)
                const canUpdate = (isDriver && myDriverProfile?.id === d.driverId) || user.role === 'admin'
                return (
                  <div key={d.id} className="bg-white border border-gray-100 rounded-2xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {d.pickupAddress} → {d.deliveryAddress}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {d.cropName} • {d.weightKg} kg • 🚚 {d.driverName} ({d.vehiclePlate})
                        </p>
                      </div>
                      <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${statusColor(d.status)}`}>
                        {statusLabel(d.status)}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>{d.pickupAddress}</span>
                        <span className="font-semibold text-purple-600">{pct}%</span>
                        <span>{d.deliveryAddress}</span>
                      </div>
                      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-purple-600 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {canUpdate && d.status !== 'delivered' && d.status !== 'cancelled' && (
                      <div className="flex gap-2 mt-3 pt-3 border-t border-gray-50">
                        {d.status === 'assigned' && (
                          <button
                            onClick={() => handleAdvanceDelivery(d, 'in_transit', 0.25)}
                            className="px-3 py-1.5 bg-purple-600 text-white text-xs font-medium rounded-lg"
                          >
                            Yo'lga chiqdim (25%)
                          </button>
                        )}
                        {d.status === 'in_transit' && d.progress < 0.75 && (
                          <button
                            onClick={() => handleAdvanceDelivery(d, 'in_transit', 0.75)}
                            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg"
                          >
                            Yarim yo'l (75%)
                          </button>
                        )}
                        <button
                          onClick={() => handleAdvanceDelivery(d, 'delivered', 1)}
                          className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg"
                        >
                          Yetkazildi (100%)
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
