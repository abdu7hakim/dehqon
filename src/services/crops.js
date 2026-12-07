import { apiRequest } from './api'

function normalizeCrop(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    growthDays: row.growth_days,
    createdAt: row.created_at,
  }
}

function normalizePlanting(row) {
  return {
    id: row.id,
    farmId: row.farm_id,
    fieldId: row.field_id,
    cropId: row.crop_id,
    cropName: row.crop_name || '',
    cropCategory: row.crop_category || '',
    areaHa: Number(row.area_ha),
    plantedDate: row.planted_date,
    expectedHarvestDate: row.expected_harvest_date,
    actualHarvestDate: row.actual_harvest_date,
    yieldKg: row.yield_kg != null ? Number(row.yield_kg) : null,
    status: row.status,
  }
}

export async function getCrops() {
  const res = await apiRequest('/api/v1/crops')
  return (res.data || []).map(normalizeCrop)
}

export async function createCrop(data) {
  const res = await apiRequest('/api/v1/crops', {
    method: 'POST',
    body: JSON.stringify({
      name: data.name,
      category: data.category,
      growthDays: data.growthDays ? Number(data.growthDays) : undefined,
    }),
  })
  return normalizeCrop(res.data)
}

export async function getPlantings(farmId) {
  const res = await apiRequest(`/api/v1/crops/plantings/farm/${farmId}`)
  return (res.data || []).map(normalizePlanting)
}

export async function createPlanting(farmId, data) {
  const res = await apiRequest(`/api/v1/crops/plantings/farm/${farmId}`, {
    method: 'POST',
    body: JSON.stringify({
      cropId: data.cropId,
      fieldId: data.fieldId || undefined,
      areaHa: Number(data.areaHa),
      plantedDate: data.plantedDate,
      expectedHarvestDate: data.expectedHarvestDate || undefined,
    }),
  })
  return normalizePlanting(res.data)
}

export async function harvestPlanting(plantingId, yieldKg) {
  const res = await apiRequest(`/api/v1/crops/plantings/${plantingId}/harvest`, {
    method: 'PATCH',
    body: JSON.stringify({ yieldKg: Number(yieldKg) }),
  })
  return normalizePlanting(res.data)
}
