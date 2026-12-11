import { Link } from 'react-router-dom'
import { dismissToast, useToast } from '@/lib/toast'
import { Icon } from './Icon'

export function Toaster() {
  const t = useToast()
  if (!t) return null
  return (
    <div
      role="status"
      className="toast fixed inset-x-4 bottom-7 z-[80] mx-auto flex w-fit max-w-[calc(100vw-32px)] items-center gap-3.5 py-2.5 pr-2.5 pl-4 print:hidden"
    >
      <span>{t.text}</span>
      {t.undo && (
        <button className="toast-act shrink-0 whitespace-nowrap" onClick={() => { t.undo?.(); dismissToast() }}>
          Отменить
        </button>
      )}
      {t.link && <Link className="shrink-0 whitespace-nowrap" to={t.link.to} onClick={dismissToast}>{t.link.label}</Link>}
      <button className="flex shrink-0 opacity-70" style={{ color: 'var(--toast-tx)' }} aria-label="Закрыть уведомление" onClick={dismissToast}>
        <Icon name="close" size={14} />
      </button>
    </div>
  )
}
