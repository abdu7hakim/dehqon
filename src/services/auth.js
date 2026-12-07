import {
  apiRequest,
  clearAuthSession,
  getAccessToken,
  getStoredUser,
  saveAuthSession,
  updateStoredUser,
} from './api'

export function getCurrentUser() {
  return getStoredUser()
}

export function isSellerRole(role) {
  return role === 'farmer' || role === 'sotuvchi'
}

export function isDriverRole(role) {
  return role === 'driver' || role === 'haydovchi'
}

export function roleLabel(role) {
  if (role === 'farmer' || role === 'sotuvchi') return 'Sotuvchi / Dehqon'
  if (role === 'buyer' || role === 'haridor') return 'Haridor'
  if (role === 'driver' || role === 'haydovchi') return 'Haydovchi'
  if (role === 'admin') return 'Administrator'
  return role
}

export async function register({ firstName, lastName, email, phone, password, role }) {
  try {
    const payload = {
      firstName,
      lastName,
      password,
      role,
      ...(email?.trim() ? { email: email.trim() } : {}),
      ...(phone?.trim() ? { phone: phone.trim() } : {}),
    }
    const res = await apiRequest(
      '/api/v1/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      { skipAuth: true },
    )
    saveAuthSession(res.data)
    return { user: res.data.user }
  } catch (err) {
    return { error: err.message }
  }
}

export async function login({ identifier, email, password }) {
  try {
    const res = await apiRequest(
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier || email, password }),
      },
      { skipAuth: true },
    )
    saveAuthSession(res.data)
    return { user: res.data.user }
  } catch (err) {
    return { error: err.message }
  }
}

export async function fetchMe() {
  if (!getAccessToken()) return null
  try {
    const res = await apiRequest('/api/v1/auth/me')
    updateStoredUser(res.data)
    return res.data
  } catch {
    return null
  }
}

export async function updateProfile(userId, data) {
  const res = await apiRequest(`/api/v1/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
  updateStoredUser(res.data)
  return res.data
}

export async function getMyAnalytics() {
  const res = await apiRequest('/api/v1/analytics/me')
  return res.data
}

export function logout() {
  clearAuthSession()
}
