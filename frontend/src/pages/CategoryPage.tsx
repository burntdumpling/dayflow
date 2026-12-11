import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { Entry } from '@/api'
import { ENTRY_ICON, Icon } from '@/components/shared/Icon'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page, Seg, TagPill, TYPE_SEG, type TypeFilter } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAllEntries, useCategories, useCategoryMutations, useTaxonomy } from '@/hooks/queries'
import { fmtDate } from '@/lib/dates'
import { displayTitle, entryPath } from '@/lib/entries'
import { pluralEntries } from '@/lib/text'
import { toast } from '@/lib/toast'

function when(e: Entry): string {
  if (e.type === 'event') return `${fmtDate(e.date)}, ${e.start}`
  if (e.type === 'task') return e.dueDate ? `Срок ${fmtDate(e.dueDate)}` : 'Без срока'
  return `Изменена ${fmtDate(e.updatedAt)}`
}

export function CategoryPage() {
  const { id } = useParams()
  const categories = useCategories()
  const { tagsOf } = useTaxonomy()
  const { update, remove } = useCategoryMutations()
  const entries = useAllEntries({ categoryId: id })
  const [type, setType] = useState<TypeFilter>('all')
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [deletedName, setDeletedName] = useState<string | null>(null)

  const category = categories.data?.find((c) => c.id === id)
  const name = category?.name ?? deletedName ?? ''
  const deleted = !category && deletedName !== null

  if (categories.isError) return <Page><ErrorState error={categories.error} onRetry={() => categories.refetch()} /></Page>
  if (categories.isSuccess && !category && !deleted) {
    return (
      <Page>
        <EmptyState icon="folder" title="Категория не найдена" text="Возможно, она была удалена">
          <Button asChild className="mt-2"><Link to="/notes">К заметкам</Link></Button>
        </EmptyState>
      </Page>
    )
  }

  const list = deleted ? [] : (entries.data ?? []).filter((e) => type === 'all' || e.type === type).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))

  function saveName() {
    const value = draft.trim()
    if (!value || !category) return
    update.mutate({ id: category.id, name: value }, { onSuccess: () => toast('Категория переименована') })
    setRenaming(false)
  }

  function doDelete() {
    if (!category) return
    setDeletedName(category.name)
    setConfirm(false)
    remove.mutate(category.id, { onSuccess: () => toast(`Категория «${category.name}» удалена`) })
  }

  return (
    <Page>
      <div className="flex items-center gap-2">
        <div className="min-w-0 grow">
          <div className="text-sm text-tx2">Категория</div>
          {renaming ? (
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="rename">Название категории</label>
              <Input id="rename" autoFocus className="h-[38px] max-w-[420px] text-[22px] font-bold" maxLength={50} value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); saveName() } else if (e.key === 'Escape') setRenaming(false)
                }} />
              <Button variant="primary" onClick={saveName}>Сохранить</Button>
              <Button variant="ghost" onClick={() => setRenaming(false)}>Отмена</Button>
            </div>
          ) : name ? (
            <h1 className="h1">{name}</h1>
          ) : (
            <Skeleton className="mt-2 h-8 w-48" />
          )}
        </div>
        {category && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="data-[state=open]:bg-active data-[state=open]:text-tx" aria-label="Действия с категорией" title="Действия с категорией">
                <Icon name="dots" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[220px]" aria-label="Действия с категорией">
              <DropdownMenuItem onSelect={() => { setDraft(category.name); setRenaming(true) }}><Icon name="pencil" />Переименовать</DropdownMenuItem>
              <DropdownMenuItem danger onSelect={() => setConfirm(true)}><Icon name="trash" />Удалить категорию</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {confirm && (
        <div role="alert" className="mt-3.5 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-tx2">Удалить категорию «{name}»? Записи останутся, но без категории.</span>
          <Button variant="solidDanger" size="sm" onClick={doDelete}>Удалить</Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Отмена</Button>
        </div>
      )}

      <div className="mt-6 flex items-center gap-3">
        <Seg value={type} onChange={setType} options={TYPE_SEG} label="Тип записей" />
        <span className="meta">{list.length ? pluralEntries(list.length) : ''}</span>
      </div>

      {deleted ? (
        <EmptyState icon="folder" title="Категория удалена" text="Записи сохранились и остались без категории" />
      ) : entries.isPending ? (
        <ListSkeleton rows={6} />
      ) : entries.isError ? (
        <ErrorState error={entries.error} onRetry={() => entries.refetch()} />
      ) : list.length === 0 ? (
        (entries.data?.length ?? 0) === 0 ? (
          <EmptyState icon="folder" title="В категории пока нет записей" text="Назначьте категорию заметке, задаче или событию" />
        ) : (
          <EmptyState icon="folder" title="Записей этого типа нет" text="Выберите «Все», чтобы увидеть остальные записи категории" />
        )
      ) : (
        <div className="mt-3 flex flex-col gap-px">
          {list.map((e) => (
            <Link key={e.id} to={entryPath(e)} className="row hov">
              <span className="flex text-tx2"><Icon name={ENTRY_ICON[e.type]} /></span>
              <span className="min-w-0 grow truncate text-[15px]">{displayTitle(e.title)}</span>
              <span className="flex gap-1">{tagsOf(e.tagIds).map((t) => <TagPill key={t.id} tag={t} />)}</span>
              <span className="meta w-[150px] text-right">{when(e)}</span>
            </Link>
          ))}
        </div>
      )}
    </Page>
  )
}
