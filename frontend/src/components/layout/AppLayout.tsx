import { ReminderDelivery } from '@/components/shared/Reminders'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { session } from '@/api'
import { Sidebar } from './Sidebar'

/** Каркас авторизованной части: сайдбар + рабочая область. */
export function AppLayout() {
  const [menu, setMenu] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    const onUnauthorized = () => navigate('/login', { replace: true })
    window.addEventListener('organizer:unauthorized', onUnauthorized)
    return () => window.removeEventListener('organizer:unauthorized', onUnauthorized)
  }, [navigate])

  useEffect(() => setMenu(false), [location.pathname])

  if (!session.getToken()) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <div className="flex h-full overflow-hidden bg-bg text-tx">
      <ReminderDelivery />
      <div className={menu ? 'absolute top-11 bottom-0 z-50 md:static' : 'hidden md:block'}><Sidebar /></div>
      <main className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <button className="self-start px-4 py-2 md:hidden" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰ Меню</button>
        <Outlet />
      </main>
    </div>
  )
}
