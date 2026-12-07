import { apiRequest } from './api'

export async function predictYield(areaHa, cropName, soilType = 'qumoq') {
  const res = await apiRequest('/api/v1/ai/yield-prediction', {
    method: 'POST',
    body: JSON.stringify({ areaHa: Number(areaHa), cropName, soilType }),
  })
  return res.data
}

export async function detectDisease(file, cropType = 'ekin') {
  const formData = new FormData()
  formData.append('image', file)
  formData.append('cropType', cropType)

  const res = await apiRequest('/api/v1/ai/disease-detection', {
    method: 'POST',
    body: formData,
  })
  return res.data
}

export async function getWeatherAdvisory(lat, lng) {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng) })
  const res = await apiRequest(`/api/v1/ai/weather-advice?${params.toString()}`)
  return res.data
}

export async function getMarketAnalysis() {
  const res = await apiRequest('/api/v1/ai/market-analysis')
  return res.data
}
