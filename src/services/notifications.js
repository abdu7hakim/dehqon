import { apiRequest } from './api'

export async function getNotifications() {
  const res = await apiRequest('/api/v1/notifications')
  return res.data || []
}

export async function markNotificationRead(id) {
  const res = await apiRequest(`/api/v1/notifications/${id}/read`, { method: 'PATCH' })
  return res.data
}

export async function markAllNotificationsRead() {
  const res = await apiRequest('/api/v1/notifications/read-all', { method: 'POST' })
  return res.data
}
