import { useState } from 'react'
import type { EntryType, ID } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { useQuickNoteMutations, useQuickNotes, useTaxonomy } from '@/hooks/queries'
import { fmtDate } from '@/lib/dates'
import { entryPath } from '@/lib/entries'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const DEST: Record<EntryType, string> = { task: '«Задачи»', note: '«Заметки»', event: '«Календарь»' }

export function InboxPage() {
  const items = useQuickNotes()
  const { categories, tags, categoryName } = useTaxonomy()
  const { create, update, remove, convert } = useQuickNoteMutations()
  const [text, setText] = useState('')
  const [openId, setOpenId] = useState<ID | null | undefined>(undefined)

  const list = items.data ?? []
  // По умолчанию раскрыта первая запись — как в прототипе.
  const open = openId === undefined ? (list[0]?.id ?? null) : openId

  function add() {
    const value = text.trim()
    if (!value) return
    setText('')
    create.mutate(value, { onSuccess: () => toast('Сохранено в быстрые заметки') })
  }

  function move(id: ID, type: EntryType, hasDate: boolean, categoryId: ID | null) {
    if (type === 'event' && !hasDate) return toast('Чтобы сделать событие, укажите дату')
    convert.mutate({ id, type }, {
      onSuccess: (entry) => {
        setOpenId(undefined)
        const cat = categoryName(categoryId)
        toast(`Перенесено в ${DEST[type]}${cat ? ` · ${cat}` : ''}`, { link: { to: entryPath(entry), label: 'Открыть' } })
      },
    })
  }

  return (
    <Page>
      <h1 className="h1">Быстрые заметки</h1>
      <p className="mt-1.5 mb-0 text-tx2">Записывайте мысли и дела сразу, а разберите их позже.</p>
      <div className="qadd mt-6">
        <span className="flex text-tx2"><Icon name="plus" /></span>
        <label className="sr-only" htmlFor="inq">Быстрая заметка</label>
        <input id="inq" className="inp" placeholder="Что нужно не забыть? Нажмите Enter, чтобы сохранить" maxLength={200} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} />
      </div>

      {items.isPending ? (
        <ListSkeleton rows={4} />
      ) : items.isError ? (
        <ErrorState error={items.error} onRetry={() => items.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="inbox" title="Всё разобрано" text="Новые быстрые заметки появятся здесь" />
      ) : (
        <>
          <div className="hsec mt-7">Не разобрано · {list.length}</div>
          <div className="flex flex-col gap-px">
            {list.map((x) => {
              const isOpen = open === x.id
              return (
                <div key={x.id} className={cn('-mx-2.5 rounded-md', isOpen && 'row-open')}>
                  <button className="row hov m-0 w-full" onClick={() => setOpenId(isOpen ? null : x.id)} aria-expanded={isOpen}>
                    <span className="min-w-0 grow truncate text-[15px]">{x.text}</span>
                    <span className="meta">{fmtDate(x.createdAt)}</span>
                    <span className="flex text-tx2"><Icon name={isOpen ? 'chevDown' : 'chevRight'} size={14} /></span>
                  </button>
                  {isOpen && (
                    <div className="flex flex-wrap items-center gap-1 px-2.5 pb-2.5">
                      <label className="sr-only" htmlFor={`cat-${x.id}`}>Категория</label>
                      <Select plain id={`cat-${x.id}`} value={x.categoryId ?? ''} onChange={(e) => update.mutate({ id: x.id, categoryId: e.target.value || null })}>
                        <option value="">Без категории</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </Select>
                      <label className="sr-only" htmlFor={`tag-${x.id}`}>Тег</label>
                      <Select plain id={`tag-${x.id}`} value={x.tagId ?? ''} onChange={(e) => update.mutate({ id: x.id, tagId: e.target.value || null })}>
                        <option value="">Без тега</option>
                        {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </Select>
                      <label className="sr-only" htmlFor={`date-${x.id}`}>Дата</label>
                      <input id={`date-${x.id}`} type="date" className="psel" value={x.date ?? ''} onChange={(e) => update.mutate({ id: x.id, date: e.target.value || null })} />
                      <div className="grow" />
                      <span className="meta mr-1">Сделать:</span>
                      <Button size="sm" disabled={convert.isPending} onClick={() => move(x.id, 'task', !!x.date, x.categoryId)}><Icon name="task" size={14} />Задачей</Button>
                      <Button size="sm" disabled={convert.isPending} onClick={() => move(x.id, 'note', !!x.date, x.categoryId)}><Icon name="note" size={14} />Заметкой</Button>
                      <Button size="sm" disabled={convert.isPending} onClick={() => move(x.id, 'event', !!x.date, x.categoryId)}><Icon name="event" size={14} />Событием</Button>
                      <Button variant="ghost" size="iconSm" aria-label="Удалить запись" title="Удалить"
                        onClick={() => remove.mutate(x.id, { onSuccess: () => { setOpenId(null); toast('Запись удалена') } })}>
                        <Icon name="trash" size={14} />
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </Page>
  )
}
