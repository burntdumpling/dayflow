import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { ID, Priority, Task } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { ReminderEditor } from '@/components/shared/Reminders'
import { SharePanel } from '@/components/shared/SharePanel'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { PRIORITY, PriorityFlag, TagPill, TagToggles } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Input, Label, Select, Textarea } from '@/components/ui/input'
import { useAutosave, useCreateEntry, useEntries, useEntry, useTaxonomy, useUpdateEntry } from '@/hooks/queries'
import { fmtDate, todayISO } from '@/lib/dates'
import { displayTitle, isOverdue } from '@/lib/entries'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const FILTERS = [['all', 'Все'], ['active', 'Активные'], ['done', 'Выполненные'], ['overdue', 'Просроченные']] as const
type Filter = (typeof FILTERS)[number][0]

const EMPTY: Record<Filter, [string, string]> = {
  all: ['Задач пока нет', 'Добавьте первую в поле выше'],
  active: ['Все задачи выполнены', 'Новых дел пока нет'],
  done: ['Нет выполненных задач', 'Отмеченные задачи появятся здесь'],
  overdue: ['Просроченных задач нет', 'Все сроки под контролем'],
}

export function TasksPage() {
  const { id: selectedId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tasks = useEntries('task')
  const { categoryName, tagsOf } = useTaxonomy()
  const createEntry = useCreateEntry()
  const updateEntry = useUpdateEntry()
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<'due' | 'pri'>('due')
  const inputRef = useRef<HTMLInputElement>(null)
  const today = todayISO()

  // «Создать → Задачу» в сайдбаре ведёт сюда с ?new=1 и ставит фокус в поле ввода.
  useEffect(() => {
    if (params.get('new')) {
      inputRef.current?.focus()
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const rows = useMemo(() => {
    const list = (tasks.data ?? []).filter(
      (t) => filter === 'all' || (filter === 'active' && !t.done) || (filter === 'done' && t.done) || (filter === 'overdue' && isOverdue(t)),
    )
    return list.sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (sort === 'pri' && a.priority !== b.priority) return PRIORITY[a.priority].order - PRIORITY[b.priority].order
      return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
    })
  }, [tasks.data, filter, sort])

  const own = tasks.data?.find((t) => t.id === selectedId)
  // Задачи нет в своём списке — возможно, это чужая задача, к которой открыт доступ.
  const shared = useEntry('task', selectedId && tasks.isSuccess && !own ? selectedId : undefined)
  const selected = own ?? shared.data

  function add() {
    const title = text.trim()
    if (!title) return
    setText('')
    if (filter === 'done' || filter === 'overdue') setFilter('all')
    createEntry.mutate({ type: 'task', input: { title, dueDate: today } }, { onSuccess: (t) => navigate(`/tasks/${t.id}`) })
  }

  function moveSelected(status: 'archived' | 'trashed') {
    if (!selected) return
    const { id } = selected
    updateEntry.mutate({ type: 'task', id, patch: { status } })
    navigate('/tasks')
    toast(status === 'archived' ? 'Задача перенесена в архив' : 'Задача перемещена в корзину', {
      undo: () => updateEntry.mutate({ type: 'task', id, patch: { status: 'active' } }),
    })
  }

  return (
    <div className="relative flex h-full min-w-0">
      <div className="min-w-0 grow overflow-y-auto px-6 py-10 md:py-14 md:pr-12 md:pl-[72px]">
        <h1 className="h1">Задачи</h1>
        <div className="qadd mt-6">
          <span className="flex text-tx2"><Icon name="plus" /></span>
          <label className="sr-only" htmlFor="newtask">Новая задача</label>
          <input ref={inputRef} id="newtask" className="inp" placeholder="Новая задача — введите название и нажмите Enter" maxLength={200} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
          <span className="kc">Enter</span>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-1.5">
          {FILTERS.map(([value, label]) => (
            <button key={value} className={cn('chip', filter === value && 'cur')} onClick={() => setFilter(value)}>{label}</button>
          ))}
          <div className="grow" />
          <span className="flex text-tx2"><Icon name="sort" /></span>
          <label className="sr-only" htmlFor="tsort">Сортировка</label>
          <Select plain id="tsort" className="text-sbt" value={sort} onChange={(e) => setSort(e.target.value as 'due' | 'pri')}>
            <option value="due">По сроку</option>
            <option value="pri">По приоритету</option>
          </Select>
        </div>

        {tasks.isPending ? (
          <ListSkeleton rows={8} />
        ) : tasks.isError ? (
          <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
        ) : (
          <div className="mt-3 flex flex-col gap-px">
            {rows.map((t) => (
              <div key={t.id} className={cn('row hov', selectedId === t.id && 'sel')}>
                <input type="checkbox" className="chk round" aria-label={`Выполнить: ${t.title}`} checked={t.done}
                  onChange={() => updateEntry.mutate({ type: 'task', id: t.id, patch: { done: !t.done } })} />
                <button className="flex h-6 min-w-0 grow items-center gap-2.5" onClick={() => navigate(`/tasks/${t.id}`)}>
                  <span className={cn('truncate text-[15px]', t.done && 'done', !t.title.trim() && 'text-tx2')}>{displayTitle(t.title)}</span>
                  {t.noteId && (
                    <span className="flex text-tx2" title="Связана с заметкой"><Icon name="link" size={13} /><span className="sr-only">Связана с заметкой</span></span>
                  )}
                  <span className="grow" />
                  <span className="hidden w-[150px] justify-end gap-1 overflow-hidden xl:flex">
                    {tagsOf(t.tagIds).map((g) => <TagPill key={g.id} tag={g} />)}
                  </span>
                  <span className="meta hidden w-[76px] truncate sm:block">{categoryName(t.categoryId)}</span>
                  <span className={cn('w-20 shrink-0 text-[12.5px]', isOverdue(t) ? 'late' : 'text-tx2')}>
                    {t.dueDate ? (t.dueDate === today ? 'Сегодня' : fmtDate(t.dueDate)) : 'Без срока'}
                  </span>
                  <PriorityFlag priority={t.priority} />
                </button>
              </div>
            ))}
            {rows.length === 0 && <EmptyState icon="task" title={EMPTY[filter][0]} text={EMPTY[filter][1]} />}
          </div>
        )}
      </div>

      {selected && (
        <TaskPanel key={selected.id} task={selected} onClose={() => navigate('/tasks')} onMove={moveSelected} />
      )}
    </div>
  )
}

function PropRow({ icon, label, htmlFor, children }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; htmlFor?: string; children: React.ReactNode }) {
  const Tag = htmlFor ? 'label' : 'span'
  return (
    <div className="flex min-h-[34px] items-center">
      <Tag {...(htmlFor ? { htmlFor } : {})} className="flex w-[124px] shrink-0 items-center gap-2 text-tx2"><Icon name={icon} />{label}</Tag>
      {children}
    </div>
  )
}

function TaskPanel({ task, onClose, onMove }: { task: Task; onClose: () => void; onMove: (status: 'archived' | 'trashed') => void }) {
  const { categories, tags } = useTaxonomy()
  const notes = useEntries('note')
  const { save } = useAutosave('task', task.id)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description)
  const [shareOpen, setShareOpen] = useState(false)
  const owner = task.access === 'owner'
  const canEdit = task.access !== 'view'

  const toggleTag = (id: ID) =>
    save({ tagIds: task.tagIds.includes(id) ? task.tagIds.filter((x) => x !== id) : [...task.tagIds, id] })

  return (
    <>
      <aside aria-label="Редактирование задачи" className="flex h-full w-[400px] max-w-full shrink-0 flex-col overflow-y-auto border-l border-line bg-bg px-5 pt-2.5 pb-6 max-lg:absolute max-lg:right-0 max-lg:z-40">
        <div className="flex h-9 items-center gap-0.5">
          <span className="meta flex grow items-center gap-1.5"><Icon name="task" size={14} />{owner ? 'Задача' : 'Чужая задача'}</span>
          {owner && <>
          <Button variant="ghost" size="icon" onClick={() => onMove('archived')} aria-label="В архив" title="В архив"><Icon name="archive" /></Button>
          <Button variant="ghost" size="icon" onClick={() => onMove('trashed')} aria-label="Удалить" title="Удалить"><Icon name="trash" /></Button>
          </>}
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Закрыть панель" title="Закрыть"><Icon name="close" /></Button>
        </div>
        <fieldset disabled={!canEdit} className="contents">
        <div className="mt-3.5 flex items-center gap-2.5">
          <input type="checkbox" className="chk round" aria-label="Выполнена" checked={task.done} onChange={() => save({ done: !task.done })} />
          <label className="sr-only" htmlFor="t-title">Название задачи</label>
          <input id="t-title" className="inp h-9 text-xl font-semibold" maxLength={200} placeholder="Без названия" value={title}
            onChange={(e) => {
                const value = e.target.value
                setTitle(value)
                if (value.trim()) save({ title: value })
              }}
              onBlur={() => {
                if (!title.trim()) {
                  setTitle(task.title)
                  toast('Укажите заголовок записи')
                }
              }} />
        </div>
        <div className="mt-3.5 flex flex-col gap-0.5">
          <PropRow icon="event" label="Срок" htmlFor="t-due">
            <Input id="t-due" type="date" className="h-[30px] w-40 px-2" value={task.dueDate ?? ''} onChange={(e) => save({ dueDate: e.target.value || null })} />
          </PropRow>
          <ReminderEditor values={task.reminders} onChange={reminders => save({ reminders })} />
          <PropRow icon="flag" label="Приоритет" htmlFor="t-pri">
            <Select plain id="t-pri" value={task.priority} onChange={(e) => save({ priority: e.target.value as Priority })}>
              <option value="high">Высокий</option>
              <option value="medium">Средний</option>
              <option value="low">Низкий</option>
            </Select>
          </PropRow>
          {owner && <>
          <PropRow icon="folder" label="Категория" htmlFor="t-cat">
            <Select plain id="t-cat" value={task.categoryId ?? ''} onChange={(e) => save({ categoryId: e.target.value || null })}>
              <option value="">Без категории</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </PropRow>
          <PropRow icon="tag" label="Теги">
            <div className="pl-2"><TagToggles tags={tags} selected={task.tagIds} onToggle={toggleTag} label="Теги задачи" /></div>
          </PropRow>
          <PropRow icon="link" label="Заметка" htmlFor="t-note">
            <Select plain id="t-note" className="max-w-[170px] truncate" value={task.noteId ?? ''} onChange={(e) => save({ noteId: e.target.value || null })}>
              <option value="">Не связана</option>
              {(notes.data ?? []).map((n) => <option key={n.id} value={n.id}>{displayTitle(n.title)}</option>)}
            </Select>
            {task.noteId && <Button asChild variant="ghost" size="xs"><Link to={`/notes/${task.noteId}`}>Открыть</Link></Button>}
          </PropRow>
          </>}
        </div>
        <Label htmlFor="t-desc" className="mt-[18px]">Описание</Label>
        <Textarea id="t-desc" rows={6} placeholder="Добавьте подробности, ссылки или шаги" value={description}
          onChange={(e) => { setDescription(e.target.value); save({ description: e.target.value }) }} />
        </fieldset>
        <div className="grow" />
        <div className="meta mt-4 flex items-center gap-1.5">
          {canEdit ? (
            <><span className="flex text-ok"><Icon name="check" size={14} /></span>Изменения сохраняются автоматически</>
          ) : (
            <><Icon name="eye" size={14} />Только просмотр — задача принадлежит другому пользователю</>
          )}
        </div>
      </aside>
      {shareOpen && <SharePanel entry={task} onClose={() => setShareOpen(false)} />}
    </>
  )
}
