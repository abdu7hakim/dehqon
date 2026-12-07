import { useState } from 'react'
import { isDriverRole, isSellerRole } from '../services/auth'
import { getCart } from '../services/marketplace'
import AIAnalysis from './AIAnalysis'
import Cart from './Cart'
import Farms from './Farms'
import Header from './Header'
import Logistics from './Logistics'
import Marketplace from './Marketplace'
import MyProducts from './MyProducts'
import Profile from './Profile'

const sellerPages = [
  { id: 'products', label: 'Mening mahsulotlarim' },
  { id: 'farms', label: 'Fermalarim' },
  { id: 'logistics', label: 'Logistika' },
  { id: 'ai', label: 'AI Tahlil' },
  { id: 'profile', label: 'Profil' },
]

const buyerPages = [
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'logistics', label: 'Logistika' },
  { id: 'ai', label: 'AI Tahlil' },
  { id: 'profile', label: 'Profil' },
]

const driverPages = [
  { id: 'logistics', label: 'Logistika' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'profile', label: 'Profil' },
]

export default function Home({ user, onUserUpdate, onLogout }) {
  const isSeller = isSellerRole(user.role)
  const isDriver = isDriverRole(user.role)
  const navPages = isSeller ? sellerPages : isDriver ? driverPages : buyerPages
  const defaultPage = isSeller ? 'products' : isDriver ? 'logistics' : 'marketplace'

  const [currentPage, setCurrentPage] = useState(defaultPage)
  const [cartCount, setCartCount] = useState(() =>
    getCart(user).reduce((s, i) => s + i.quantity, 0),
  )

  const refreshCart = () => setCartCount(getCart(user).reduce((s, i) => s + i.quantity, 0))

  const renderPage = () => {
    switch (currentPage) {
      case 'marketplace':
        return <Marketplace user={user} onCartUpdate={refreshCart} />
      case 'products':
        return <MyProducts user={user} />
      case 'farms':
        return <Farms />
      case 'cart':
        return <Cart user={user} onCartUpdate={refreshCart} />
      case 'profile':
        return <Profile user={user} onUserUpdate={onUserUpdate} onLogout={onLogout} />
      case 'ai':
        return <AIAnalysis />
      case 'logistics':
        return <Logistics user={user} />
      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <Header
        user={user}
        navPages={navPages}
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        cartCount={cartCount}
        onCartClick={() => setCurrentPage('cart')}
        onProfileClick={() => setCurrentPage('profile')}
      />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {renderPage()}
      </main>
    </div>
  )
}
