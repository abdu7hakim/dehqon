import { useEffect, useState } from 'react'
import Auth from './components/Auth'
import Home from './components/Home'
import { onUnauthorized } from './services/api'
import { fetchMe, getCurrentUser, logout } from './services/auth'

function App() {
  const [user, setUser] = useState(() => getCurrentUser())

  useEffect(() => {
    onUnauthorized(() => setUser(null))
    fetchMe().then((freshUser) => {
      if (freshUser) setUser(freshUser)
    })
  }, [])

  if (!user) return <Auth onAuth={setUser} />
  return (
    <Home
      user={user}
      onUserUpdate={setUser}
      onLogout={() => {
        logout()
        setUser(null)
      }}
    />
  )
}

export default App
