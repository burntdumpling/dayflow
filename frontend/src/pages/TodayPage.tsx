import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '@/components/shared/Icon'
import { ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page, PriorityFlag, Seg } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { useCreateEntry, useEntries, useQuickNoteMutations, useTaxonomy, useUpdateEntry } from '@/hooks/queries'
import { fmtDate, fmtWeekdayDate, todayISO } from '@/lib/dates'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const KINDS = [['task', 'Задача'], ['note', 'Заметка'], ['event', 'Событие']] as const
type Kind = (typeof KINDS)[number][0]

const PLACEHOLDER: Record<Kind, string> = {
  task: 'Новая задача на сегодня — Enter, чтобы добавить',
  note: 'Быстрая заметка — Enter, чтобы сохранить в быстрые заметки',
  event: 'Новое событие — Enter, чтобы сохранить в быстрые заметки',
}

export function TodayPage() {
  const today = todayISO()
  const tasks = useEntries('task')
  const events = useEntries('event')
  const { categoryName } = useTaxonomy()
  const createEntry = useCreateEntry()
  const updateEntry = useUpdateEntry()
  const quick = useQuickNoteMutations()
  const [text, setText] = useState('')
  const [kind, setKind] = useState<Kind>('task')

  const todayTasks = (tasks.data ?? []).filter((t) => t.dueDate === today)
  const overdue = (tasks.data ?? []).filter((t) => t.dueDate && t.dueDate < today && !t.done)
  const done = todayTasks.filter((t) => t.done).length
  const percent = todayTasks.length ? Math.round((done * 100) / todayTasks.length) : 0
  const todayEvents = (events.data ?? []).filter((e) => e.date === today).sort((a, b) => a.start.localeCompare(b.start))

  function add() {
    const value = text.trim()
    if (!value) return
    setText('')
    if (kind === 'task') createEntry.mutate({ type: 'task', input: { title: value, dueDate: today } })
    else
      quick.create.mutate(value, {
        onSuccess: () =>
          toast(kind === 'note' ? 'Заметка сохранена в быстрые заметки' : 'Событие сохранено в быстрые заметки — укажите время при разборе',
            { link: { to: '/inbox', label: 'Открыть' } }),
      })
  }

  const toggle = (id: string, isDone: boolean) => updateEntry.mutate({ type: 'task', id, patch: { done: !isDone } })

  return (
    <Page width={900}>
      <div className="text-sm text-tx2">Сегодня</div>
      <h1 className="h1">{fmtWeekdayDate(today)}</h1>

      <div className="qadd mt-7">
        <span className="flex text-tx2"><Icon name="plus" /></span>
        <label className="sr-only" htmlFor="quick">Быстрая запись</label>
        <input id="quick" className="inp" placeholder={PLACEHOLDER[kind]} maxLength={200} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
        <Seg value={kind} onChange={setKind} options={KINDS} label="Тип записи" />
      </div>

      <div className="mt-9 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section>
          <div className="hsec justify-between">
            <span className="flex items-center gap-2"><Icon name="task" size={14} />Задачи на сегодня</span>
            <span className="flex items-center gap-2 font-normal">
              <span className="bar w-24" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Выполнено задач за день">
                <span style={{ width: `${percent}%` }} />
              </span>
              {done} из {todayTasks.length}
            </span>
          </div>
          {tasks.isPending ? (
            <ListSkeleton rows={4} />
          ) : tasks.isError ? (
            <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
          ) : (
            <>
              {todayTasks.map((t) => (
                <label key={t.id} className="row hov cursor-pointer">
                  <input type="checkbox" className="chk round" checked={t.done} onChange={() => toggle(t.id, t.done)} />
                  <span className={cn('min-w-0 grow truncate text-[15px]', t.done && 'done')}>{t.title}</span>
                  <span className="meta w-[76px] truncate">{categoryName(t.categoryId)}</span>
                  <PriorityFlag priority={t.priority} />
                </label>
              ))}
              {todayTasks.length === 0 && <div className="meta py-3 text-sm">На сегодня задач нет — добавьте первую в поле выше</div>}

              {overdue.length > 0 && (
                <>
                  <div className="hsec late mt-7"><Icon name="clock" size={14} />Просрочено</div>
                  {overdue.map((t) => (
                    <div key={t.id} className="row hov">
                      <input type="checkbox" className="chk round" aria-label={`Выполнить: ${t.title}`} checked={t.done} onChange={() => toggle(t.id, t.done)} />
                      <Link to={`/tasks/${t.id}`} className="min-w-0 grow truncate text-[15px]">{t.title}</Link>
                      <span className="late w-[76px] text-[12.5px]">до {fmtDate(t.dueDate).slice(0, 5)}</span>
                      <Button variant="ghost" size="xs" title="Перенести срок на сегодня"
                        onClick={() => updateEntry.mutate({ type: 'task', id: t.id, patch: { dueDate: today } }, { onSuccess: () => toast('Задача перенесена на сегодня') })}>
                        <Icon name="restore" size={13} />Перенести на сегодня
                      </Button>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </section>

        <section>
          <div className="hsec"><Icon name="event" size={14} />События</div>
          {events.isPending ? (
            <ListSkeleton rows={3} />
          ) : events.isError ? (
            <ErrorState error={events.error} onRetry={() => events.refetch()} />
          ) : (
            <>
              {todayEvents.map((e) => (
                <Link key={e.id} to={`/events/${e.id}`} className="row hov items-stretch gap-3">
                  <span className="flex w-12 shrink-0 flex-col text-[13px] leading-5">
                    <span className="font-semibold">{e.start}</span>
                    <span className="text-tx2">{e.end}</span>
                  </span>
                  <span className="c-blue solid w-1 shrink-0 rounded-sm" />
                  <span className="flex min-w-0 flex-col leading-5">
                    <span className="truncate text-[15px] font-medium">{e.title}</span>
                    <span className="meta">{e.place}</span>
                  </span>
                </Link>
              ))}
              {todayEvents.length === 0 && <div className="meta py-3 text-sm">На сегодня событий нет</div>}
            </>
          )}
        </section>
      </div>
    </Page>
  )
}
