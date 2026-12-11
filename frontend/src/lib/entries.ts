import type { Entry, EntryType, Task } from '@/api'
import { fmtDate, todayISO } from './dates'
import { PRIORITY } from '@/components/shared/bits'

export const TYPE_LABEL: Record<EntryType, string> = { note: 'Заметка', task: 'Задача', event: 'Событие' }

export const entryPath = (e: Pick<Entry, 'type' | 'id'>) =>
  e.type === 'note' ? `/notes/${e.id}` : e.type === 'task' ? `/tasks/${e.id}` : `/events/${e.id}`

export const displayTitle = (title: string) => title.trim() || 'Untitled'

export const isOverdue = (t: Task) => !t.done && !!t.dueDate && t.dueDate < todayISO()

/** Краткая строка сведений о записи для результатов поиска. */
export function entryInfo(e: Entry): string {
  if (e.type === 'event') return [fmtDate(e.date), `${e.start}–${e.end}`, e.place].filter(Boolean).join(' · ')
  if (e.type === 'task') {
    const due = e.dueDate ? `Срок ${fmtDate(e.dueDate)}` : 'Без срока'
    const state = e.done ? 'выполнена' : isOverdue(e) ? 'просрочена' : `${PRIORITY[e.priority].label.toLowerCase()} приоритет`
    return `${due} · ${state}`
  }
  return e.excerpt
}
