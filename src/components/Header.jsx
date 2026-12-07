import { useEffect, useState } from 'react'
import logo from '../assets/logo.png'
import { isSellerRole, roleLabel } from '../services/auth'
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications'

export default function Header({
  user,
  navPages,
  currentPage,
  onNavigate,
  cartCount,
  onCartClick,
  onProfileClick,
}) {
  const [showProfileMenu, setShowProfileMenu] = useState(false)
  const [showMobileNav, setShowMobileNav] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notifications, setNotifications] = useState([])

  const isSeller = isSellerRole(user.role)
  const unreadCount = notifications.filter((n) => !n.isRead).length

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const items = await getNotifications()
        if (active) setNotifications(items)
      } catch {
        // Ignore transient notification poll error
      }
    }
    load()
    const timer = setInterval(load, 20000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [user.id])

  const handleMarkRead = async (id) => {
    try {
      await markNotificationRead(id)
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)))
    } catch {
      // ignore
    }
  }

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead()
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    } catch {
      // ignore
    }
  }

  const initials =
    `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase() || 'U'

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileNav((v) => !v)}
              className="md:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100"
              aria-label="Menyu"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d={showMobileNav ? 'M6 18L18 6M6 6l12 12' : 'M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5'} />
              </svg>
            </button>
            <button
              onClick={() => onNavigate(navPages[0]?.id || 'marketplace')}
              className="flex items-center gap-2 shrink-0"
            >
              <img src={logo} alt="Dehqon AI" className="h-7 w-auto object-contain" />
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {navPages.map((p) => (
              <button
                key={p.id}
                onClick={() => onNavigate(p.id)}
                className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-all ${
                  currentPage === p.id
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {!isSeller && (
              <button
                onClick={onCartClick}
                className="relative p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-all"
                title="Savat"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
                </svg>
                {cartCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4.5 h-4.5 bg-emerald-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {cartCount > 9 ? '9+' : cartCount}
                  </span>
                )}
              </button>
            )}

            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setShowNotifications(false)
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((v) => !v)
                  setShowProfileMenu(false)
                }}
                className="relative p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-all"
                title="Bildirishnomalar"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                </svg>
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-gray-200 z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-900">Bildirishnomalar</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onMouseDown={handleMarkAll}
                        className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700"
                      >
                        Barchasini o'qish
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-gray-400 text-center py-6">Bildirishnoma yo'q</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onMouseDown={() => !n.isRead && handleMarkRead(n.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-all ${
                            n.isRead ? 'opacity-65' : 'bg-emerald-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-gray-900">{n.title}</p>
                            {!n.isRead && <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />}
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">{n.body}</p>
                          <p className="text-[10px] text-gray-400 mt-1">
                            {new Date(n.createdAt).toLocaleString('uz-UZ')}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div
              className="relative"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setShowProfileMenu(false)
              }}
            >
              <button
                onClick={() => {
                  setShowProfileMenu(!showProfileMenu)
                  setShowNotifications(false)
                }}
                className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-gray-100 transition-all"
              >
                <div className="w-8 h-8 rounded-full bg-emerald-600 flex items-center justify-center text-white text-sm font-semibold">
                  {initials}
                </div>
              </button>
              {showProfileMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-50">
                  <div className="px-4 py-2 border-b border-gray-100">
                    <p className="text-sm font-medium text-gray-900">
                      {user.firstName} {user.lastName}
                    </p>
                    <p className="text-xs text-gray-500">{user.email || user.phone}</p>
                    <span className="inline-block mt-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {roleLabel(user.role)}
                    </span>
                  </div>
                  <button
                    onMouseDown={() => {
                      setShowProfileMenu(false)
                      onProfileClick()
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                    </svg>
                    Profil
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {showMobileNav && (
          <nav className="md:hidden pb-3 pt-1 border-t border-gray-100 flex flex-col gap-1">
            {navPages.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  onNavigate(p.id)
                  setShowMobileNav(false)
                }}
                className={`w-full text-left px-3 py-2 text-sm font-medium rounded-lg transition-all ${
                  currentPage === p.id
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </header>
  )
}
