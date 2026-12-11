import { useEffect } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { session } from '@/api'
import { Sidebar } from './Sidebar'

/** Каркас авторизованной части: сайдбар + рабочая область. */
export function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const onUnauthorized = () => navigate('/login', { replace: true })
    window.addEventListener('organizer:unauthorized', onUnauthorized)
    return () => window.removeEventListener('organizer:unauthorized', onUnauthorized)
  }, [navigate])

  if (!session.getToken()) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <div className="flex h-full overflow-hidden bg-bg text-tx">
      <Sidebar />
      <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
