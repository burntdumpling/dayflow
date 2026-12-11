import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Icon, type IconName } from './Icon'

/** Заглушка списка на время загрузки. */
export function ListSkeleton({ rows = 5, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="mt-3 flex flex-col gap-1" aria-busy="true" aria-label="Загрузка">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={tall ? 'flex flex-col gap-2 py-2.5' : 'flex h-10 items-center gap-2.5'}>
          {tall ? (
            <>
              <Skeleton className="h-4" style={{ width: `${32 + ((i * 17) % 30)}%` }} />
              <Skeleton className="h-3.5" style={{ width: `${55 + ((i * 13) % 35)}%` }} />
              <Skeleton className="h-3 w-40" />
            </>
          ) : (
            <>
              <Skeleton className="h-[18px] w-[18px] rounded-full" />
              <Skeleton className="h-4" style={{ width: `${30 + ((i * 23) % 40)}%` }} />
              <div className="grow" />
              <Skeleton className="h-3.5 w-20" />
            </>
          )}
        </div>
      ))}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <Icon name="alert" size={30} className="text-danger" />
      <b>Не удалось загрузить данные</b>
      <span>{error instanceof Error ? error.message : 'Проверьте соединение и попробуйте ещё раз'}</span>
      {onRetry && <Button className="mt-2" onClick={onRetry}>Повторить</Button>}
    </div>
  )
}

export function EmptyState({
  icon, title, text, children,
}: { icon: IconName; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} className="text-tx3" />
      <b>{title}</b>
      {text && <span>{text}</span>}
      {children}
    </div>
  )
}
