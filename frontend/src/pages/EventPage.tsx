import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { CalendarEvent, EventInput, Participant, ParticipantStatus } from '@/api'
import { ENTRY_ICON, Icon, type IconName } from '@/components/shared/Icon'
import { ReminderEditor } from '@/components/shared/Reminders'
import { SharePanel } from '@/components/shared/SharePanel'
import { EmptyState, ErrorState } from '@/components/shared/States'
import { Avatar, TagPill, TagToggles } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, Select, Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useEntries, useCreateEntry, useEntry, useMe, useTaxonomy, useUpdateEntry } from '@/hooks/queries'
import { fmtDate, MONTH_GEN, MONTH_SHORT, parseISO, todayISO, WD_FULL, weekdayIndex } from '@/lib/dates'
import { EMAIL_RE } from '@/lib/text'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const STATUS: Record<ParticipantStatus, [label: string, cls: string]> = {
  organizer: ['Организатор', 'text-tx2'],
  accepted: ['Придёт', 'rule-ok'],
  pending: ['Ждёт ответа', 'text-tx2'],
  declined: ['Не придёт', 'late'],
}

type FormState = Required<Pick<EventInput, 'title' | 'date' | 'start' | 'end' | 'place' | 'categoryId' | 'tagIds' | 'description' | 'participants' | 'reminders'>>

function guest(email: string): Participant {
  const name = email.split('@')[0]
  return { email, name, initials: name.slice(0, 2).toUpperCase(), color: 'green', status: 'pending' }
}

function Shell({ children, actions, panel }: { children: ReactNode; actions?: ReactNode; panel?: ReactNode }) {
  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between pr-3 pl-4">
        <Button asChild variant="ghost" className="h-[30px] px-2"><Link to="/calendar"><Icon name="chevLeft" />Календарь</Link></Button>
        {actions}
      </div>
      <div className={cn('grow overflow-y-auto', panel && 'xl:pr-[400px]')}>
        <div className="mx-auto w-full max-w-[756px] px-6 pt-12 pb-24">{children}</div>
      </div>
      {panel}
    </div>
  )
}

function PropLine({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center">
      <div className="flex w-[150px] shrink-0 items-center gap-2 text-tx2"><Icon name={icon} />{label}</div>
      <div className="flex items-center gap-1.5 px-2">{children}</div>
    </div>
  )
}

export function EventPage({ mode }: { mode: 'view' | 'edit' | 'new' }) {
  const { id } = useParams()
  const event = useEntry('event', mode === 'new' ? undefined : id)

  if (mode === 'new') return <EventForm />
  if (event.isPending) {
    return (
      <Shell>
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-14 w-80" /><Skeleton className="h-4 w-72" /><Skeleton className="h-4 w-56" /><Skeleton className="h-24 w-full" />
        </div>
      </Shell>
    )
  }
  if (event.isError) {
    const notFound = 'status' in event.error && event.error.status === 404
    return (
      <Shell>
        {notFound ? (
          <EmptyState icon="event" title="Событие не найдено" text="Возможно, оно было удалено">
            <Button asChild className="mt-2"><Link to="/calendar">К календарю</Link></Button>
          </EmptyState>
        ) : (
          <ErrorState error={event.error} onRetry={() => event.refetch()} />
        )}
      </Shell>
    )
  }
  return mode === 'edit' ? <EventForm key={event.data.id} event={event.data} /> : <EventView event={event.data} />
}

function EventView({ event }: { event: CalendarEvent }) {
  const navigate = useNavigate()
  const { categoryName, tagsOf } = useTaxonomy()
  const updateEntry = useUpdateEntry()
  const [shareOpen, setShareOpen] = useState(false)
  const [invite, setInvite] = useState('')
  const [inviteErr, setInviteErr] = useState('')
  const d = parseISO(event.date)
  const tags = tagsOf(event.tagIds)
  const owner = event.access === 'owner'
  const canEdit = event.access !== 'view'

  function addGuest() {
    const email = invite.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) return setInviteErr('Введите корректный адрес электронной почты')
    if (event.participants.some((p) => p.email === email)) return setInviteErr('Этот участник уже приглашён')
    updateEntry.mutate(
      { type: 'event', id: event.id, patch: { participants: [...event.participants, guest(email)] } },
      { onSuccess: () => toast(`Приглашение отправлено: ${email}`) },
    )
    setInvite('')
    setInviteErr('')
  }

  function move(status: 'archived' | 'trashed') {
    updateEntry.mutate({ type: 'event', id: event.id, patch: { status } })
    navigate('/calendar')
    toast(status === 'archived' ? 'Событие перенесено в архив' : 'Событие перемещено в корзину', {
      undo: () => updateEntry.mutate({ type: 'event', id: event.id, patch: { status: 'active' } }),
    })
  }

  return (
    <Shell
      panel={shareOpen ? <SharePanel entry={event} top={44} onClose={() => setShareOpen(false)} /> : undefined}
      actions={
        <div className="flex items-center gap-0.5">
          {canEdit && <Button asChild variant="ghost" size="icon" aria-label="Изменить" title="Изменить"><Link to={`/events/${event.id}/edit`}><Icon name="pencil" /></Link></Button>}
          {owner && <>
          <Button variant="ghost" size="icon" onClick={() => move('archived')} aria-label="В архив" title="В архив"><Icon name="archive" /></Button>
          <Button variant="ghost" size="icon" onClick={() => move('trashed')} aria-label="Удалить" title="Удалить"><Icon name="trash" /></Button>
          </>}
          {!owner && <span className="meta pr-2">{canEdit ? 'Чужое событие · можно редактировать' : 'Чужое событие · только просмотр'}</span>}
        </div>
      }
    >
      <div className="flex items-center gap-[18px]">
        <div className="datebox" aria-hidden="true"><i>{MONTH_SHORT[d.getMonth()]}</i><b>{d.getDate()}</b></div>
        <div className="min-w-0">
          <div className="meta flex items-center gap-1.5"><Icon name="event" size={14} />Событие</div>
          <h1 className="h1">{event.title || 'Без названия'}</h1>
        </div>
      </div>
      <div className="mt-[18px] text-base">
        {WD_FULL[weekdayIndex(event.date)]}, {d.getDate()} {MONTH_GEN[d.getMonth()]} {d.getFullYear()} · {event.start}–{event.end}
      </div>
      <div className="mt-3.5 flex flex-col gap-px">
        <PropLine icon="place" label="Место">{event.place || <span className="text-tx3">Не указано</span>}</PropLine>
        {owner && (
          <>
            <PropLine icon="folder" label="Категория">{categoryName(event.categoryId) || <span className="text-tx3">Без категории</span>}</PropLine>
            <PropLine icon="tag" label="Теги">
              {tags.map((t) => <TagPill key={t.id} tag={t} />)}
              {tags.length === 0 && <span className="text-tx3">Пусто</span>}
            </PropLine>
          </>
        )}
      </div>
      <div className="mt-4 mb-5 h-px bg-line" />
      <p className={cn('m-0 text-base leading-[1.65] whitespace-pre-line', !event.description && 'text-tx3')}>
        {event.description || 'Описание не добавлено'}
      </p>

      <div className="hsec mt-7"><Icon name="people" size={14} />Участники</div>
      {event.participants.map((p) => (
        <div key={p.email} className="row">
          <Avatar initials={p.initials} color={p.color} />
          <span className="flex min-w-0 grow flex-col leading-[18px]">
            <span className="font-medium">{p.name}</span>
            <span className="meta">{p.email}</span>
          </span>
          <span className={cn('text-[13px]', STATUS[p.status][1])}>{STATUS[p.status][0]}</span>
        </div>
      ))}
      {canEdit && <div className="mt-2 flex gap-1.5">
        <label className="sr-only" htmlFor="inv">Email участника</label>
        <Input id="inv" className="h-8 w-[300px]" placeholder="Email участника" invalid={!!inviteErr} value={invite}
          onChange={(e) => { setInvite(e.target.value); setInviteErr('') }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest() } }} />
        <Button onClick={addGuest}>Пригласить</Button>
      </div>}
      {inviteErr && <FieldError>{inviteErr}</FieldError>}

      {!!event.links?.length && (
        <>
          <div className="hsec mt-7"><Icon name="link" size={14} />Связанные записи</div>
          {event.links.map((l) => (
            <Link key={l.id} to={l.type === 'note' ? `/notes/${l.id}` : `/tasks/${l.id}`} className="row hov">
              <span className="flex text-tx2"><Icon name={ENTRY_ICON[l.type]} /></span>
              <span className="grow">{l.title || 'Без названия'}</span>
              <span className="meta">{l.type === 'note' ? 'Заметка' : `Задача${l.date ? ` · до ${fmtDate(l.date)}` : ''}`}</span>
            </Link>
          ))}
        </>
      )}
    </Shell>
  )
}

function EventForm({ event }: { event?: CalendarEvent }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const me = useMe()
  const { categories, tags } = useTaxonomy()
  const createEntry = useCreateEntry()
  const updateEntry = useUpdateEntry()
  const [form, setForm] = useState<FormState>(() =>
    event
      ? {
          reminders: event.reminders, title: event.title, date: event.date, start: event.start, end: event.end, place: event.place,
          categoryId: event.categoryId, tagIds: event.tagIds, description: event.description, participants: event.participants,
        }
      : {
          reminders: [], title: params.get('title') ?? '', date: params.get('date') ?? todayISO(), start: params.get('start') ?? '10:00',
          end: params.get('end') ?? '11:00', place: '', categoryId: null, tagIds: [], description: '', participants: [],
        },
  )
  const [tried, setTried] = useState(false)
  const [invite, setInvite] = useState('')
  const [inviteErr, setInviteErr] = useState('')
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }))

  const owner = !event || event.access === 'owner'
  const sameDay = useEntries('event', { dateFrom: form.date, dateTo: form.date })
  const errTitle = tried && !form.title.trim()
  const errTime = form.end <= form.start
  const pending = createEntry.isPending || updateEntry.isPending

  function addGuest() {
    const email = invite.trim().toLowerCase()
    if (!email) return
    if (!EMAIL_RE.test(email)) return setInviteErr('Введите корректный адрес электронной почты')
    if (email === me.data?.email || form.participants.some((p) => p.email === email)) return setInviteErr('Этот участник уже приглашён')
    set({ participants: [...form.participants, guest(email)] })
    setInvite('')
    setInviteErr('')
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.title.trim() || errTime) return setTried(true)
    if (sameDay.data?.some(e => e.id !== event?.id && e.start < form.end && e.end > form.start) &&
        !window.confirm('В это время есть другое событие. Сохранить пересечение?')) return
    const input = { ...form, title: form.title.trim() }
    const done = (saved: { id: string }) => {
      toast('Событие сохранено')
      navigate(`/events/${saved.id}`, { replace: true })
    }
    if (event) {
      // Категорию и теги чужого события менять нельзя — не отправляем их вовсе.
      const { categoryId, tagIds, ...guestPatch } = input
      updateEntry.mutate({ type: 'event', id: event.id, patch: owner ? { ...guestPatch, categoryId, tagIds } : guestPatch }, { onSuccess: done })
    }
    else {
      const { participants, ...rest } = input
      // Организатора добавляет сервер; передаём только приглашённых, если они есть.
      const organizer: Participant = { email: me.data?.email ?? '', name: 'Вы', initials: me.data?.initials ?? 'А', color: 'gray', status: 'organizer' }
      createEntry.mutate({ type: 'event', input: participants.length ? { ...rest, participants: [organizer, ...participants] } : rest }, { onSuccess: done })
    }
  }

  return (
    <Shell>
      <div className="meta flex items-center gap-1.5"><Icon name="event" size={14} />Событие</div>
      <h1 className="h1">{event ? 'Редактирование события' : 'Новое событие'}</h1>
      <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-4">
        <div>
          <Label htmlFor="e-title">Название</Label>
          <Input id="e-title" autoFocus={!event} placeholder="Например, семинар или встреча" maxLength={200} invalid={errTitle}
            value={form.title} onChange={(e) => set({ title: e.target.value })} />
          {errTitle && <FieldError>Укажите название события</FieldError>}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div><Label htmlFor="e-date">Дата</Label><Input id="e-date" type="date" value={form.date} onChange={(e) => e.target.value && set({ date: e.target.value })} /></div>
          <div><Label htmlFor="e-s">Начало</Label><Input id="e-s" type="time" value={form.start} onChange={(e) => set({ start: e.target.value })} /></div>
          <div><Label htmlFor="e-e">Окончание</Label><Input id="e-e" type="time" invalid={errTime} value={form.end} onChange={(e) => set({ end: e.target.value })} /></div>
        </div>
        <ReminderEditor values={form.reminders} onChange={reminders => set({ reminders })} />
        {errTime && <FieldError className="-mt-2.5">Время окончания должно быть позже времени начала</FieldError>}
        <div>
          <Label htmlFor="e-place">Место проведения</Label>
          <Input id="e-place" placeholder="Аудитория, адрес или ссылка на встречу" maxLength={200} value={form.place} onChange={(e) => set({ place: e.target.value })} />
        </div>
        {owner && <div className="grid grid-cols-3 gap-3">
          <div>
            <Label htmlFor="e-cat">Категория</Label>
            <Select id="e-cat" value={form.categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value || null })}>
              <option value="">Без категории</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div className="col-span-2">
            <span className="lbl">Теги</span>
            <div className="flex min-h-9 items-center">
              <TagToggles tags={tags} selected={form.tagIds} label="Теги события"
                onToggle={(id) => set({ tagIds: form.tagIds.includes(id) ? form.tagIds.filter((x) => x !== id) : [...form.tagIds, id] })} />
            </div>
          </div>
        </div>}
        <div>
          <Label htmlFor="e-people">Участники</Label>
          <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-line bg-field px-1.5 py-1 focus-within:border-focus">
            {form.participants.filter((p) => p.status !== 'organizer').map((p) => (
              <span key={p.email} className="tag c-gray h-6 pr-1">
                {p.email}
                <button type="button" className="tagx" aria-label={`Убрать участника ${p.email}`}
                  onClick={() => set({ participants: form.participants.filter((x) => x.email !== p.email) })}>
                  <Icon name="close" size={10} style={{ strokeWidth: 2.2 }} />
                </button>
              </span>
            ))}
            <input id="e-people" className="inp h-[26px] min-w-[180px] text-sm" placeholder="Email и Enter" value={invite}
              onChange={(e) => { setInvite(e.target.value); setInviteErr('') }}
              onBlur={addGuest}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addGuest() } }} />
          </div>
          {inviteErr && <FieldError>{inviteErr}</FieldError>}
        </div>
        <div>
          <Label htmlFor="e-desc">Описание</Label>
          <Textarea id="e-desc" rows={4} placeholder="Повестка, ссылки, что взять с собой" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
        <div className="mt-1 flex gap-2">
          <Button type="submit" variant="primary" disabled={pending || !sameDay.isSuccess}>{pending ? 'Сохранение…' : 'Сохранить'}</Button>
          <Button onClick={() => navigate(event ? `/events/${event.id}` : '/calendar')}>Отмена</Button>
        </div>
      </form>
    </Shell>
  )
}
