import { apiRequest } from './api'

function normalizeFarm(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    region: row.region || '',
    areaHa: Number(row.area_ha),
    soilType: row.soil_type || '',
    lat: row.lat,
    lng: row.lng,
    createdAt: row.created_at,
  }
}

function normalizeField(row) {
  return {
    id: row.id,
    farmId: row.farm_id,
    name: row.name,
    areaHa: Number(row.area_ha),
    soilType: row.soil_type || '',
    irrigationType: row.irrigation_type || '',
    createdAt: row.created_at,
  }
}

export async function getFarms() {
  const res = await apiRequest('/api/v1/farms')
  return (res.data || []).map(normalizeFarm)
}

export async function createFarm(data) {
  const res = await apiRequest('/api/v1/farms', {
    method: 'POST',
    body: JSON.stringify({
      name: data.name,
      region: data.region || undefined,
      areaHa: Number(data.areaHa),
      soilType: data.soilType || undefined,
    }),
  })
  return normalizeFarm(res.data)
}

export async function deleteFarm(farmId) {
  await apiRequest(`/api/v1/farms/${farmId}`, { method: 'DELETE' })
}

export async function getFields(farmId) {
  const res = await apiRequest(`/api/v1/farms/${farmId}/fields`)
  return (res.data || []).map(normalizeField)
}

export async function addField(farmId, data) {
  const res = await apiRequest(`/api/v1/farms/${farmId}/fields`, {
    method: 'POST',
    body: JSON.stringify({
      name: data.name,
      areaHa: Number(data.areaHa),
      soilType: data.soilType || undefined,
      irrigationType: data.irrigationType || undefined,
    }),
  })
  return normalizeField(res.data)
}
