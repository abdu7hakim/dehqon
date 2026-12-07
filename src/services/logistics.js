import { apiRequest, buildWsUrl } from './api'

function normalizeRequest(row) {
  return {
    id: row.id,
    requesterId: row.requester_id,
    cropName: row.crop_name,
    weightKg: Number(row.weight_kg),
    pickupAddress: row.pickup_address,
    deliveryAddress: row.delivery_address,
    pickupLat: row.pickup_lat,
    pickupLng: row.pickup_lng,
    deliveryLat: row.delivery_lat,
    deliveryLng: row.delivery_lng,
    distanceKm: row.distance_km,
    estimatedPrice: row.estimated_price,
    description: row.description || '',
    status: row.status,
    createdAt: row.created_at,
  }
}

function normalizeDriver(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    phone: row.phone,
    vehicleType: row.vehicle_type,
    vehiclePlate: row.vehicle_plate,
    maxWeightKg: Number(row.max_weight_kg),
    isAvailable: Boolean(row.is_available),
    lat: row.current_lat ?? 41.3112,
    lng: row.current_lng ?? 69.2797,
  }
}

function normalizeDelivery(row) {
  return {
    id: row.id,
    requestId: row.request_id,
    driverId: row.driver_id,
    driverName: row.driver_name || '',
    vehiclePlate: row.vehicle_plate || '',
    status: row.status,
    currentLat: row.current_lat ?? row.pickup_lat ?? 41.3,
    currentLng: row.current_lng ?? row.pickup_lng ?? 69.2,
    progress: Number(row.progress ?? 0),
    cropName: row.crop_name || '',
    weightKg: Number(row.weight_kg || 0),
    pickupAddress: row.pickup_address || '',
    deliveryAddress: row.delivery_address || '',
    pickupLat: row.pickup_lat,
    pickupLng: row.pickup_lng,
    deliveryLat: row.delivery_lat,
    deliveryLng: row.delivery_lng,
    assignedAt: row.assigned_at,
    startedAt: row.started_at,
    deliveredAt: row.delivered_at,
  }
}

export async function getTransportRequests() {
  const res = await apiRequest('/api/v1/logistics/requests')
  return (res.data || []).map(normalizeRequest)
}

export async function createTransportRequest(data) {
  const payload = {
    cropName: data.cropName || data.description || 'Qishloq xo‘jaligi mahsuloti',
    weightKg: Number(data.weightKg),
    pickupAddress: data.pickupAddress,
    deliveryAddress: data.deliveryAddress,
    ...(data.pickupLat != null ? { pickupLat: Number(data.pickupLat) } : {}),
    ...(data.pickupLng != null ? { pickupLng: Number(data.pickupLng) } : {}),
    ...(data.deliveryLat != null ? { deliveryLat: Number(data.deliveryLat) } : {}),
    ...(data.deliveryLng != null ? { deliveryLng: Number(data.deliveryLng) } : {}),
    ...(data.description ? { description: data.description } : {}),
  }
  const res = await apiRequest('/api/v1/logistics/requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return normalizeRequest(res.data)
}

export async function getDrivers() {
  const res = await apiRequest('/api/v1/logistics/drivers')
  return (res.data || []).map(normalizeDriver)
}

export async function registerDriver(data) {
  const res = await apiRequest('/api/v1/logistics/drivers', {
    method: 'POST',
    body: JSON.stringify({
      name: data.name,
      phone: data.phone,
      vehicleType: data.vehicleType,
      vehiclePlate: data.vehiclePlate,
      maxWeightKg: Number(data.maxWeightKg),
      currentLat: data.currentLat ?? 41.3112,
      currentLng: data.currentLng ?? 69.2797,
    }),
  })
  return normalizeDriver(res.data)
}

export async function getDeliveries() {
  const res = await apiRequest('/api/v1/logistics/deliveries')
  return (res.data || []).map(normalizeDelivery)
}

export async function assignDelivery({ requestId, driverId }) {
  const res = await apiRequest('/api/v1/logistics/deliveries', {
    method: 'POST',
    body: JSON.stringify({ requestId, driverId }),
  })
  return res.data
}

export async function updateDeliveryProgress(deliveryId, payload) {
  const res = await apiRequest(`/api/v1/logistics/deliveries/${deliveryId}/progress`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
  return res.data
}

export function subscribeDeliverySocket(deliveryId, onUpdate) {
  const ws = new WebSocket(buildWsUrl(`/ws/delivery/${deliveryId}`))
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data)
      if (msg.type === 'delivery_update') onUpdate(msg)
    } catch {
      // ignore invalid message
    }
  }
  return () => ws.close()
}

export function calculateDistance(lat1, lng1, lat2, lng2) {
  const R = 6371
  const dlat = ((lat2 - lat1) * Math.PI) / 180
  const dlng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dlat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dlng / 2) ** 2
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10
}

export function calculatePrice(distanceKm, weightKg) {
  return Math.round((15000 + distanceKm * 1800 + weightKg * 120) / 100) * 100
}
