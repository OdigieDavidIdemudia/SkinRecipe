import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAdminMe } from '../api.js'
import { useAuth } from '../state/AuthContext.jsx'

export default function AdminGate({ children }) {
  const { user, loading } = useAuth()
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    if (loading) return
    if (!user) {
      setStatus('denied')
      return
    }
    let active = true
    setStatus('checking')
    getAdminMe()
      .then(() => {
        if (active) setStatus('ok')
      })
      .catch(() => {
        if (active) setStatus('denied')
      })
    return () => {
      active = false
    }
  }, [loading, user])

  if (loading || status === 'checking') {
    return (
      <div className="container">
        <div className="page-header">
          <h1>Checking admin access…</h1>
        </div>
      </div>
    )
  }

  if (status === 'denied') {
    return (
      <div className="container preview-wrap">
        <div className="page-header">
          <h1>Admin access required</h1>
          <p>This area is limited to the SkinRecipe admin accounts.</p>
        </div>
        <Link className="button button--secondary" to="/">
          Back to SkinRecipe
        </Link>
      </div>
    )
  }

  return children
}
