import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ID } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Highlight, Page, TagPill } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { useCreateEntry, useEntries, useTaxonomy } from '@/hooks/queries'
import { fmtDate } from '@/lib/dates'
import { displayTitle } from '@/lib/entries'
import { cn } from '@/lib/utils'

export function NotesPage() {
  const navigate = useNavigate()
  const notes = useEntries('note')
  const { categories, categoryName, tagsOf } = useTaxonomy()
  const createEntry = useCreateEntry()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'date' | 'title'>('date')
  const [cat, setCat] = useState<ID | ''>('')

  const query = q.trim().toLowerCase()
  const rows = useMemo(() => {
    const list = (notes.data ?? []).filter((n) => {
      if (cat && n.categoryId !== cat) return false
      if (!query) return true
      const hay = `${n.title} ${n.excerpt} ${tagsOf(n.tagIds).map((t) => t.name).join(' ')}`.toLowerCase()
      return hay.includes(query)
    })
    return list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return sort === 'title' ? displayTitle(a.title).localeCompare(displayTitle(b.title), 'ru') : a.updatedAt < b.updatedAt ? 1 : -1
    })
  }, [notes.data, cat, query, sort, tagsOf])

  const createNote = () =>
    createEntry.mutate({ type: 'note', input: { categoryId: cat || null } }, { onSuccess: (n) => navigate(`/notes/${n.id}`) })

  return (
    <Page>
      <h1 className="h1">Заметки</h1>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative w-[360px] max-w-full">
          <label className="sr-only" htmlFor="q">Поиск заметок</label>
          <span className="absolute top-2.5 left-2.5 flex text-tx2"><Icon name="search" /></span>
          <Input id="q" className="pl-[34px]" placeholder="Поиск заметок..." maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button variant="primary" size="md" onClick={createNote} disabled={createEntry.isPending}><Icon name="plus" />Новая заметка</Button>
        <div className="grow" />
        <span className="flex text-tx2"><Icon name="sort" /></span>
        <label className="sr-only" htmlFor="nsort">Сортировка</label>
        <Select plain id="nsort" className="text-sbt" value={sort} onChange={(e) => setSort(e.target.value as 'date' | 'title')}>
          <option value="date">По дате изменения</option>
          <option value="title">По названию</option>
        </Select>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <button className={cn('chip', cat === '' && 'cur')} onClick={() => setCat('')}>Все</button>
        {categories.map((c) => (
          <button key={c.id} className={cn('chip', cat === c.id && 'cur')} onClick={() => setCat(c.id)}>{c.name}</button>
        ))}
      </div>

      {notes.isPending ? (
        <ListSkeleton tall />
      ) : notes.isError ? (
        <ErrorState error={notes.error} onRetry={() => notes.refetch()} />
      ) : (
        <div className="mt-4 flex flex-col gap-0.5">
          {rows.map((n) => (
            <Link key={n.id} to={`/notes/${n.id}`} className="hov -mx-3 flex flex-col gap-0.5 rounded-md px-3 py-2.5">
              <span className="flex items-center gap-2 text-[15px] leading-[22px] font-medium">
                <span className={cn(!n.title.trim() && 'text-tx2')}><Highlight text={displayTitle(n.title)} query={query} /></span>
                {n.pinned && (
                  <span className="flex text-tx2" title="Закреплена"><Icon name="pin" size={14} /><span className="sr-only">Закреплена</span></span>
                )}
              </span>
              {n.excerpt && <span className="truncate text-sm leading-5 text-tx2"><Highlight text={n.excerpt} query={query} /></span>}
              <span className="mt-0.5 flex items-center gap-2 text-[12.5px] leading-[18px] text-tx2">
                {fmtDate(n.updatedAt)}
                {n.categoryId && <span>{categoryName(n.categoryId)}</span>}
                {tagsOf(n.tagIds).map((t) => <TagPill key={t.id} tag={t} />)}
              </span>
            </Link>
          ))}
          {rows.length === 0 && (
            query ? (
              <EmptyState icon="note" title="Ничего не найдено" text="Попробуйте изменить запрос или выбрать другую категорию" />
            ) : (
              <EmptyState icon="note" title={cat ? 'В этой категории пока нет заметок' : 'Заметок пока нет'} text="Создайте первую кнопкой «Новая заметка»" />
            )
          )}
        </div>
      )}
    </Page>
  )
}
