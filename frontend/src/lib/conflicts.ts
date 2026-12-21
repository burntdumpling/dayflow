import type { Entry } from '@/api'

/** Ответ уже содержит сохранённое событие. Перенос меняет его по тому же id. */
export function moveRequested(saved: Entry): boolean {
  if (saved.type !== 'event' || !saved.overlaps?.length) return false
  const lines = saved.overlaps.map(e =>
    e.start + '–' + e.end + ' ' + (e.title.trim() || 'Без названия'))
  return window.confirm('Событие сохранено. Пересечения:\n' + lines.join('\n') +
    '\nПеренести событие? ОК — изменить время, Отмена — оставить как есть.')
}
