import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { ID, Priority } from '@/api'
import { EntryGroups, type GroupRow } from '@/components/shared/EntryGroups'
import { Icon } from '@/components/shared/Icon'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page, Seg, TYPE_SEG, type TypeFilter } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { useAllEntries, useTaxonomy } from '@/hooks/queries'
import { entryInfo, entryPath } from '@/lib/entries'
import { pluralEntries } from '@/lib/text'
import { cn } from '@/lib/utils'

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const { categories, tags, categoryName, tagsOf } = useTaxonomy()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [type, setType] = useState<TypeFilter>('all')
  const [cat, setCat] = useState<ID | ''>('')
  const tagIds = (params.get('tag') ?? '').split(',').filter(Boolean)
  const [priority, setPriority] = useState<Priority | ''>('')
  const [state, setState] = useState('')
  const [dateFrom, setFrom] = useState('')
  const [dateTo, setTo] = useState('')
  const query = useDebounced(q.trim(), 250)

  const setTags = (ids: ID[]) => {
    const next = new URLSearchParams(params)
    if (ids.length) next.set('tag', ids.join(','))
    else next.delete('tag')
    setParams(next, { replace: true })
  }

  const result = useAllEntries(
    { priority: priority || undefined, done: state ? state === 'done' : undefined, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined, q: query || undefined, type: type === 'all' ? undefined : type, categoryId: cat || undefined, tagIds: tagIds.length ? tagIds : undefined },
    { keepPrevious: true },
  )

  const rows: GroupRow[] = (result.data ?? []).map((e) => ({
    id: e.id, type: e.type, title: e.title, info: entryInfo(e), tags: tagsOf(e.tagIds), category: categoryName(e.categoryId), to: entryPath(e),
  }))
  const n = rows.length

  function reset() {
    setPriority(''); setState(''); setFrom(''); setTo('')
    setQ('')
    setType('all')
    setCat('')
    setParams({}, { replace: true })
  }

  return (
    <Page width={900}>
      <h1 className="h1">Поиск</h1>
      <div className="qadd mt-6">
        <span className="flex text-tx2"><Icon name="search" /></span>
        <label className="sr-only" htmlFor="sq">Поиск по заметкам, задачам и событиям</label>
        <input id="sq" className="inp" autoFocus placeholder="Искать в заметках, задачах и событиях" maxLength={200} value={q} onChange={(e) => setQ(e.target.value)} />
        {q && <button className="hbtn" aria-label="Очистить" onClick={() => setQ('')}><Icon name="close" size={14} /></button>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-line pb-3">
        <Seg value={type} onChange={setType} options={TYPE_SEG} label="Тип записей" />
        <label className="sr-only" htmlFor="s-cat">Категория</label>
        <Select id="s-cat" className="h-8 w-40" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Все категории</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select aria-label="Приоритет" value={priority} onChange={e => setPriority(e.target.value as Priority | '')}><option value="">Все приоритеты</option><option value="high">Высокий</option><option value="medium">Средний</option><option value="low">Низкий</option></Select>
        <Select aria-label="Выполнение" value={state} onChange={e => setState(e.target.value)}><option value="">Все статусы задач</option><option value="open">Запланирована</option><option value="done">Выполнена</option></Select>
        <label>С <input type="date" value={dateFrom} max={dateTo} onChange={e => setFrom(e.target.value)} /></label>
        <label>По <input type="date" value={dateTo} min={dateFrom} onChange={e => setTo(e.target.value)} /></label>
        <span className="meta">Теги:</span>
        {tags.map((t) => {
          const on = tagIds.includes(t.id)
          return (
            <button key={t.id} className={cn('tag', on ? `c-${t.color}` : 'off')} aria-pressed={on}
              onClick={() => setTags(on ? tagIds.filter((x) => x !== t.id) : [...tagIds, t.id])}>
              {t.name}
            </button>
          )
        })}
      </div>

      {result.isPending ? (
        <ListSkeleton rows={6} />
      ) : result.isError ? (
        <ErrorState error={result.error} onRetry={() => result.refetch()} />
      ) : n === 0 ? (
        <EmptyState icon="search" title="Ничего не найдено" text="Измените запрос или сбросьте фильтры">
          <Button className="mt-2" onClick={reset}>Сбросить фильтры</Button>
        </EmptyState>
      ) : (
        <div className={cn('transition-opacity', result.isPlaceholderData && 'opacity-60')}>
          <div className="meta mt-3.5 text-[13px]" aria-live="polite">
            Найдено: {pluralEntries(n)}{query ? ` по запросу «${query}»` : ''}
          </div>
          <EntryGroups rows={rows} query={query} />
        </div>
      )}
    </Page>
  )
}
