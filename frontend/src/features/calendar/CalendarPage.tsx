import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { CalendarEvent, CalendarView, ID, Task } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { ErrorState } from '@/components/shared/States'
import { Seg } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCreateEntry, useEntries, useSettings, useTaxonomy, useUpdateEntry } from '@/hooks/queries'
import {
  addDays, addMonths, fmtDayMonth, MONTH_GEN, MONTH_NOM, nowTime, parseISO, startOfWeek, timeToHours, todayISO,
  WD_FULL, WD_SHORT, weekdayIndex,
} from '@/lib/dates'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const HOUR_PX = 52
const POP_W = 320
const VIEWS = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц']] as const

interface Anchor {
  left: number
  top: number
}
type Selection = { kind: 'event' | 'task'; id: ID; pos: Anchor }
interface Draft {
  date: string
  kind: 'event' | 'task'
  title: string
  start: string
  end: string
  bad: boolean
  pos: Anchor
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Раскладывает пересекающиеся события дня по колонкам. */
function layoutDay(events: CalendarEvent[]) {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
  const out: { event: CalendarEvent; col: number; cols: number }[] = []
  let cluster: { event: CalendarEvent; col: number }[] = []
  let clusterEnd = ''
  const flush = () => {
    const cols = Math.max(0, ...cluster.map((c) => c.col)) + 1
    cluster.forEach((c) => out.push({ ...c, cols }))
    cluster = []
  }
  for (const event of sorted) {
    if (cluster.length && event.start >= clusterEnd) flush()
    const taken = new Set(cluster.filter((c) => c.event.end > event.start).map((c) => c.col))
    let col = 0
    while (taken.has(col)) col++
    cluster.push({ event, col })
    if (event.end > clusterEnd) clusterEnd = event.end
  }
  flush()
  return out
}

function weekLabel(start: string): string {
  const a = parseISO(start)
  const b = parseISO(addDays(start, 6))
  if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${MONTH_GEN[a.getMonth()]} ${a.getFullYear()}`
  return `${a.getDate()} ${MONTH_GEN[a.getMonth()]} – ${b.getDate()} ${MONTH_GEN[b.getMonth()]} ${b.getFullYear()}`
}

export function CalendarPage() {
  const [params, setParams] = useSearchParams()
  const settings = useSettings()
  const { categoryName } = useTaxonomy()
  const createEntry = useCreateEntry()
  const updateEntry = useUpdateEntry()
  const rootRef = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<Selection | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [, setTick] = useState(0)

  const today = todayISO()
  const view = (params.get('view') as CalendarView | null) ?? settings.data?.calendarView ?? 'week'
  const date = params.get('date') ?? today

  // С сервера запрашивается только видимый диапазон дат.
  const monthGridStart = startOfWeek(`${date.slice(0, 8)}01`)
  const range =
    view === 'month'
      ? { dateFrom: monthGridStart, dateTo: addDays(monthGridStart, 41) }
      : view === 'day'
        ? { dateFrom: date, dateTo: date }
        : { dateFrom: startOfWeek(date), dateTo: addDays(startOfWeek(date), 6) }
  const events = useEntries('event', range, { keepPrevious: true })
  const notes = useEntries('note', range, { keepPrevious: true })
  const tasks = useEntries('task', range, { keepPrevious: true })

  const closePop = () => {
    setSel(null)
    setDraft(null)
  }
  const go = (next: { view?: CalendarView; date?: string }) => {
    closePop()
    setParams({ view: next.view ?? view, date: next.date ?? date }, { replace: true })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePop()
    window.addEventListener('keydown', onKey)
    const timer = setInterval(() => setTick((t) => t + 1), 60_000) // двигаем линию текущего времени
    return () => {
      window.removeEventListener('keydown', onKey)
      clearInterval(timer)
    }
  }, [])

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const e of events.data ?? []) map.set(e.date, [...(map.get(e.date) ?? []), e])
    return map
  }, [events.data])
  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>()
    for (const t of tasks.data ?? []) if (t.dueDate) map.set(t.dueDate, [...(map.get(t.dueDate) ?? []), t])
    return map
  }, [tasks.data])

  /** Позиция всплывающей карточки рядом с элементом, в координатах страницы календаря. */
  function anchor(rect: DOMRect, mode: 'side' | 'below' = 'side'): Anchor {
    const root = rootRef.current!.getBoundingClientRect()
    const maxLeft = Math.max(8, root.width - POP_W - 8)
    if (mode === 'below') {
      return { left: Math.min(Math.max(8, rect.right - root.left - POP_W), maxLeft), top: rect.bottom - root.top + 6 }
    }
    const right = rect.right - root.left + 6
    const left = right + POP_W <= root.width - 8 ? right : rect.left - root.left - POP_W - 6
    const top = Math.min(Math.max(8, rect.top - root.top), Math.max(8, root.height - 250))
    return { left: Math.min(Math.max(8, left), maxLeft), top }
  }

  const openItem = (kind: 'event' | 'task', id: ID) => (e: ReactMouseEvent<HTMLElement>) => {
    e.stopPropagation()
    setDraft(null)
    setSel({ kind, id, pos: anchor(e.currentTarget.getBoundingClientRect()) })
  }
  const startDraft = (day: string, pos: Anchor, start = '10:00', end = '11:00') => {
    setSel(null)
    setDraft({ date: day, kind: 'event', title: '', start, end, bad: false, pos })
  }

  function saveDraft() {
    if (!draft) return
    const title = draft.title.trim()
    if (!title) return setDraft({ ...draft, bad: true })
    if (draft.kind === 'event') {
      if (!events.isSuccess || events.isPlaceholderData) return toast('Дождитесь загрузки событий этого периода')
      if (draft.end > draft.start && (events.data ?? []).some(e => e.date === draft.date && e.start < draft.end && e.end > draft.start) && !window.confirm('В это время есть другое событие. Сохранить пересечение?')) return
      if (draft.end <= draft.start) return toast('Время окончания должно быть позже начала')
      createEntry.mutate(
        { type: 'event', input: { title, date: draft.date, start: draft.start, end: draft.end } },
        { onSuccess: () => toast('Событие создано') },
      )
    } else {
      createEntry.mutate({ type: 'task', input: { title, dueDate: draft.date } }, { onSuccess: () => toast('Задача создана') })
    }
    setDraft(null)
  }

  /* ---------- Данные представлений ---------- */

  const days = view === 'day' ? [date] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i))
  const gridEvents = days.flatMap((d) => eventsByDay.get(d) ?? [])
  const h0 = Math.min(8, ...gridEvents.map((e) => Math.floor(timeToHours(e.start))))
  const h1 = Math.max(20, ...gridEvents.map((e) => Math.ceil(timeToHours(e.end))))
  const hours = Array.from({ length: h1 - h0 }, (_, i) => `${pad(h0 + i)}:00`)
  const nowTop = (timeToHours(nowTime()) - h0) * HOUR_PX

  const cells = Array.from({ length: 42 }, (_, i) => addDays(monthGridStart, i))

  const label =
    view === 'month'
      ? `${MONTH_NOM[parseISO(date).getMonth()]} ${parseISO(date).getFullYear()}`
      : view === 'day'
        ? `${WD_FULL[weekdayIndex(date)]}, ${fmtDayMonth(date)}`
        : weekLabel(days[0])

  const shift = (dir: 1 | -1) =>
    go({ date: view === 'day' ? addDays(date, dir) : view === 'week' ? addDays(date, 7 * dir) : addMonths(date, dir) })

  const selEvent = sel?.kind === 'event' ? events.data?.find((e) => e.id === sel.id) : undefined
  const selTask = sel?.kind === 'task' ? tasks.data?.find((t) => t.id === sel.id) : undefined
  const error = notes.error ?? events.error ?? tasks.error
  const loading = events.isPending || tasks.isPending

  return (
    <div ref={rootRef} className="relative flex h-full min-w-0 flex-col">
      <div className="flex min-h-16 shrink-0 flex-wrap items-center gap-2 px-6 py-2">
        <h1 className="m-0 w-[250px] text-xl font-bold tracking-[-0.01em] whitespace-nowrap">{label}</h1>
        <Button onClick={() => go({ date: today })}>Сегодня</Button>
        <Button variant="ghost" size="icon" aria-label="Назад" onClick={() => shift(-1)}><Icon name="chevLeft" /></Button>
        <Button variant="ghost" size="icon" aria-label="Вперёд" onClick={() => shift(1)}><Icon name="chevRight" /></Button>
        <div className="grow" />
        <Seg value={view} onChange={(v) => go({ view: v })} options={VIEWS} label="Представление календаря" />
        <Button variant="primary"
          onClick={(e) => startDraft(date, anchor(e.currentTarget.getBoundingClientRect(), 'below'))}>
          <Icon name="plus" />Создать
        </Button>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={() => { void events.refetch(); void tasks.refetch(); void notes.refetch() }} />
      ) : view !== 'month' ? (
        <>
          <div className="flex max-h-[35%] shrink-0 overflow-y-auto border-b border-line pl-14">
            {days.map((d) => {
              const dayTasks = tasksByDay.get(d) ?? []
              return (
                <div key={d} className={cn('min-w-0 flex-1 border-l border-line px-2 pt-1 pb-2', d === today && 'col-today')}>
                  <div className="flex items-center gap-1.5">
                    <span className="meta">{(view === 'day' ? WD_FULL : WD_SHORT)[weekdayIndex(d)]}</span>
                    <button className={cn('daynum', d === today && 'now')} title="Открыть день" onClick={() => go({ view: 'day', date: d })}>
                      {parseISO(d).getDate()}
                    </button>
                  </div>
                  <div className="mt-1 flex min-h-[47px] flex-col gap-[3px]">
                    {(view === 'day' ? dayTasks : dayTasks.slice(0, 2)).map((t) => (
                      <button key={t.id} className={cn('tk', sel?.id === t.id && 'sel')} title={t.title} onClick={openItem('task', t.id)}>
                        <span className="dot c-gray" />
                        <span className={cn(t.done && 'done')}>{t.title}</span>
                      </button>
                    ))}
                    {(notes.data ?? []).filter(n => n.date === d).map(n => <Link className="tk" key={n.id} to={`/notes/${n.id}`}>{n.title || 'Без названия'}</Link>)}
                    {view !== 'day' && dayTasks.length > 2 && (
                      <button className="mmore" onClick={() => go({ view: 'day', date: d })}>+{dayTasks.length - 2} ещё</button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          <div className={cn('flex grow overflow-y-auto pt-2.5', view === 'day' ? 'dayv' : 'weekv', loading && 'opacity-60')} aria-busy={loading}>
            <div className="w-14 shrink-0">
              {hours.map((h) => (
                <div key={h} className="-translate-y-2 pr-2 text-right text-[11px] text-tx2" style={{ height: HOUR_PX }}>{h}</div>
              ))}
            </div>
            {days.map((d) => (
              <div key={d} className={cn('relative min-w-0 flex-1 border-l border-line', d === today && 'col-today')}
                style={{
                  height: hours.length * HOUR_PX,
                  backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px)',
                  backgroundSize: `100% ${HOUR_PX}px`,
                }}>
                <button aria-label={`Создать запись на ${fmtDayMonth(d)}`} title="Создать запись" className="slot absolute inset-0 h-full w-full"
                  onClick={(e) => {
                    const col = e.currentTarget.getBoundingClientRect()
                    const hour = Math.min(h1 - 1, Math.max(h0, h0 + Math.floor((e.clientY - col.top) / HOUR_PX)))
                    startDraft(d, anchor(new DOMRect(col.left, e.clientY - 20, col.width, 40)), `${pad(hour)}:00`, `${pad(Math.min(hour + 1, 23))}:${hour === 23 ? '59' : '00'}`)
                  }} />
                {layoutDay(eventsByDay.get(d) ?? []).map(({ event: e, col, cols }) => {
                  const top = Math.round((timeToHours(e.start) - h0) * HOUR_PX) + 1
                  const height = Math.max(18, Math.round((timeToHours(e.end) - timeToHours(e.start)) * HOUR_PX) - 3)
                  return (
                    <button key={e.id} className={cn('ev c-blue', height < 44 && 'short', sel?.id === e.id && 'sel')}
                      style={{ top, height, left: `calc(${(col * 100) / cols}% + 3px)`, right: 'auto', width: `calc(${100 / cols}% - 6px)` }}
                      title={`${e.title} · ${e.start}–${e.end}${e.place ? ` · ${e.place}` : ''}`} onClick={openItem('event', e.id)}>
                      <b>{e.title || 'Без названия'}</b>
                      <span className="tm">{e.start}–{e.end}</span>
                      <span className="pl">{e.place}</span>
                    </button>
                  )
                })}
                {d === today && nowTop >= 0 && nowTop <= hours.length * HOUR_PX && (
                  <div className="pointer-events-none absolute right-0 left-0 h-0.5 bg-danger" style={{ top: nowTop }} />
                )}
              </div>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid shrink-0 grid-cols-7 border-b border-line">
            {WD_SHORT.map((w) => <div key={w} className="meta px-2 pb-1.5">{w}</div>)}
          </div>
          <div className={cn('grid min-h-0 grow grid-cols-7 grid-rows-6', loading && 'opacity-60')} aria-busy={loading}>
            {cells.map((d) => {
              const inMonth = d.slice(0, 7) === date.slice(0, 7)
              const items: { key: string; node: ReactNode }[] = [
                ...[...(eventsByDay.get(d) ?? [])].sort((a, b) => a.start.localeCompare(b.start)).map((e) => ({
                  key: e.id,
                  node: (
                    <button className={cn('mchip c-blue', sel?.id === e.id && 'sel')} title={`${e.start}–${e.end} · ${e.title}`} onClick={openItem('event', e.id)}>
                      <span className="mt">{e.start}</span><span className="ml">{e.title || 'Без названия'}</span>
                    </button>
                  ),
                })),
                ...(notes.data ?? []).filter(n => n.date === d).map(n => ({ key: n.id, node: <Link to={`/notes/${n.id}`}>{n.title || 'Без названия'}</Link> })),
                ...(tasksByDay.get(d) ?? []).map((t) => ({
                  key: t.id,
                  node: (
                    <button className={cn('mchip mtask', t.done && 'done', sel?.id === t.id && 'sel')} title={`Задача: ${t.title}`} onClick={openItem('task', t.id)}>
                      <span className="ml">{t.title}</span>
                    </button>
                  ),
                })),
              ]
              const shown = items.slice(0, items.length > 3 ? 2 : 3)
              return (
                <div key={d} className={cn('mcell relative min-h-0 overflow-hidden border-r border-b border-line px-1.5 py-1', d === today && 'col-today')}>
                  <button aria-label={`Создать запись на ${fmtDayMonth(d)}`} title="Создать запись" className="slot absolute inset-0 h-full w-full"
                    onClick={(e) => startDraft(d, anchor(e.currentTarget.getBoundingClientRect()))} />
                  <span className={cn('daynum pointer-events-none relative text-[13px]', d === today && 'now', !inMonth && 'faint')}>{parseISO(d).getDate()}</span>
                  <div className="relative mt-0.5 flex flex-col gap-0.5">
                    {shown.map((it) => <div key={it.key}>{it.node}</div>)}
                    {items.length > 3 && (
                      <button className="mmore" title="Открыть день" onClick={(e) => { e.stopPropagation(); go({ view: 'day', date: d }) }}>
                        +{items.length - 2} ещё
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {sel && (selEvent || selTask) && (
        <div className="pop absolute z-30 w-[320px] px-4 pt-3.5 pb-3" role="dialog" aria-label="Сведения о записи" style={sel.pos}>
          <div className="flex items-center justify-between">
            <span className="meta">
              {selEvent ? 'Событие' : 'Задача'}
              {categoryName((selEvent ?? selTask)!.categoryId) && ` · ${categoryName((selEvent ?? selTask)!.categoryId)}`}
            </span>
            <button className="hbtn" aria-label="Закрыть" onClick={closePop}><Icon name="close" size={14} /></button>
          </div>
          <div className="mt-1.5 text-[17px] leading-[1.35] font-semibold">{(selEvent ?? selTask)!.title || 'Без названия'}</div>
          <div className="mt-2.5 flex flex-col gap-1.5 text-[13.5px] text-sbt">
            {selEvent ? (
              <>
                <span className="flex items-center gap-2"><Icon name="clock" size={14} />{WD_FULL[weekdayIndex(selEvent.date)]}, {fmtDayMonth(selEvent.date)} · {selEvent.start}–{selEvent.end}</span>
                <span className="flex items-center gap-2"><Icon name="place" size={14} />{selEvent.place || 'Место не указано'}</span>
                <span className="flex items-center gap-2">
                  <Icon name="people" size={14} />
                  {selEvent.participants.length <= 1 ? 'Только вы' : `Участников: ${selEvent.participants.length}`}
                </span>
              </>
            ) : (
              <span className="flex items-center gap-2">
                <Icon name="clock" size={14} />Срок: {selTask!.dueDate ? fmtDayMonth(selTask!.dueDate) : 'не задан'}{selTask!.done ? ' · выполнена' : ''}
              </span>
            )}
          </div>
          <div className="mt-3.5 flex gap-1.5">
            {selEvent ? (
              <>
                <Button asChild><Link to={`/events/${selEvent.id}`}>Открыть</Link></Button>
                <Button asChild variant="ghost"><Link to={`/events/${selEvent.id}/edit`}><Icon name="pencil" size={14} />Изменить</Link></Button>
              </>
            ) : (
              <>
                <Button onClick={() => updateEntry.mutate({ type: 'task', id: selTask!.id, patch: { done: !selTask!.done } })}>
                  {selTask!.done ? 'Вернуть в работу' : 'Отметить выполненной'}
                </Button>
                <Button asChild variant="ghost"><Link to={`/tasks/${selTask!.id}`}>Открыть в задачах</Link></Button>
              </>
            )}
          </div>
        </div>
      )}

      {draft && (
        <div className="pop absolute z-30 w-[320px] px-4 pt-3.5 pb-3" role="dialog" aria-label="Новая запись" style={draft.pos}>
          <div className="flex items-center justify-between">
            <span className="meta">Новая запись · {WD_SHORT[weekdayIndex(draft.date)]}, {fmtDayMonth(draft.date)}</span>
            <button className="hbtn" aria-label="Закрыть" onClick={closePop}><Icon name="close" size={14} /></button>
          </div>
          <label className="sr-only" htmlFor="d-title">Название</label>
          <Input id="d-title" autoFocus className="mt-2.5" placeholder="Название" maxLength={200} invalid={draft.bad} value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value, bad: false })}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); saveDraft() } }} />
          <div className="mt-2.5 flex items-center gap-2">
            <Seg value={draft.kind} onChange={(kind) => setDraft({ ...draft, kind })} options={[['event', 'Событие'], ['task', 'Задача']] as const} label="Тип записи" />
            {draft.kind === 'event' && (
              <>
                <label className="sr-only" htmlFor="d-s">Начало</label>
                <Input id="d-s" type="time" className="h-[30px] px-1.5 text-[13px]" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
                <label className="sr-only" htmlFor="d-e">Окончание</label>
                <Input id="d-e" type="time" className="h-[30px] px-1.5 text-[13px]" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} />
              </>
            )}
          </div>
          <div className="mt-3.5 flex gap-1.5">
            <Button variant="primary" onClick={saveDraft} disabled={createEntry.isPending}>Создать</Button>
            <Button asChild variant="ghost">
              <Link to={`/events/new?${new URLSearchParams({ date: draft.date, start: draft.start, end: draft.end, title: draft.title })}`}>Все поля</Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
