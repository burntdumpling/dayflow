import type { ReactNode } from 'react'
import type { ID, Priority, Tag } from '@/api'
import { splitMatch } from '@/lib/text'
import { cn } from '@/lib/utils'
import { Icon } from './Icon'

export function TagPill({ tag, className, children }: { tag: Pick<Tag, 'name' | 'color'>; className?: string; children?: ReactNode }) {
  return <span className={cn('tag', `c-${tag.color}`, className)}>{tag.name}{children}</span>
}

/** Сегментированный переключатель. */
export function Seg<T extends string>({
  value, onChange, options, label, className,
}: {
  value: T
  onChange: (value: T) => void
  options: readonly (readonly [T, string])[]
  label: string
  className?: string
}) {
  return (
    <div className={cn('seg', className)} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className={cn(value === v && 'cur', className?.includes('w-full') && 'flex-1')} aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export const TYPE_SEG = [['all', 'Все'], ['note', 'Заметки'], ['task', 'Задачи'], ['event', 'События']] as const
export type TypeFilter = (typeof TYPE_SEG)[number][0]

/** Теги-переключатели: выбранные цветные, остальные приглушённые. */
export function TagToggles({
  tags, selected, onToggle, label,
}: { tags: Tag[]; selected: ID[]; onToggle: (id: ID) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {tags.map((t) => {
        const on = selected.includes(t.id)
        return (
          <button key={t.id} type="button" className={cn('tag', on ? `c-${t.color}` : 'off')} aria-pressed={on} onClick={() => onToggle(t.id)}>
            {t.name}
          </button>
        )
      })}
      {tags.length === 0 && <span className="text-tx3">Тегов пока нет</span>}
    </div>
  )
}

export const PRIORITY: Record<Priority, { label: string; cls: string; order: number }> = {
  high: { label: 'Высокий', cls: 'pri-h', order: 0 },
  medium: { label: 'Средний', cls: 'pri-m', order: 1 },
  low: { label: 'Низкий', cls: 'pri-l', order: 2 },
}

export function PriorityFlag({ priority }: { priority: Priority }) {
  const p = PRIORITY[priority]
  return (
    <span className={cn('flex w-4', p.cls)} title={`Приоритет: ${p.label.toLowerCase()}`}>
      <Icon name="flag" size={13} />
      <span className="sr-only">{p.label}</span>
    </span>
  )
}

/** Текст с подсветкой первого вхождения поискового запроса. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const [a, b, c] = splitMatch(text, query)
  return <>{a}{b && <mark>{b}</mark>}{c}</>
}

/** Стандартная прокручиваемая страница с ограничением ширины. */
export function Page({ width = 800, children }: { width?: number; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto px-6 py-10 md:px-[72px] md:py-14">
      <div style={{ maxWidth: width }}>{children}</div>
    </div>
  )
}

export function Avatar({ initials, color, small }: { initials: string; color: string; small?: boolean }) {
  return (
    <span className={cn('av', `c-${color}`)} style={small ? { width: 20, height: 20, fontSize: 10, border: '2px solid var(--bg)' } : undefined}>
      {initials}
    </span>
  )
}
