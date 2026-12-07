const ACCESS_TOKEN_KEY = 'dehqon_access_token'
const REFRESH_TOKEN_KEY = 'dehqon_refresh_token'
const CURRENT_USER_KEY = 'dehqon_current_user'

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

let unauthorizedHandler = null
let refreshPromise = null

export function onUnauthorized(handler) {
  unauthorizedHandler = handler
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    localStorage.removeItem(CURRENT_USER_KEY)
    return null
  }
}

export function saveAuthSession({ accessToken, refreshToken, user }) {
  if (accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
  if (user) localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user))
}

export function updateStoredUser(user) {
  if (user) {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user))
  } else {
    localStorage.removeItem(CURRENT_USER_KEY)
  }
}

export function clearAuthSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(CURRENT_USER_KEY)
}

async function tryRefreshTokens() {
  if (refreshPromise) return refreshPromise

  const refreshToken = getRefreshToken()
  if (!refreshToken) return false

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return false
      const payload = await res.json()
      if (payload?.data?.accessToken) {
        saveAuthSession(payload.data)
        return true
      }
      return false
    } catch {
      return false
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message)
    this.status = status
    this.details = details
  }
}

export async function apiRequest(path, options = {}, { skipAuth = false, retry = true } = {}) {
  const headers = new Headers(options.headers || {})
  const isFormData = options.body instanceof FormData

  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (!skipAuth) {
    const token = getAccessToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (response.status === 401 && !skipAuth && retry) {
    const refreshed = await tryRefreshTokens()
    if (refreshed) {
      return apiRequest(path, options, { skipAuth, retry: false })
    }
    clearAuthSession()
    if (unauthorizedHandler) unauthorizedHandler()
  }

  const text = await response.text()
  let json
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!response.ok) {
    const firstFieldError = json?.errors ? Object.values(json.errors).flat()[0] : null
    const message = firstFieldError || json?.message || `So'rovda xatolik (${response.status})`
    throw new ApiError(message, response.status, json?.errors || null)
  }

  return json
}

export function buildWsUrl(path) {
  if (API_BASE) {
    return `${API_BASE.replace(/^http/, 'ws')}${path}`
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}${path}`
}
