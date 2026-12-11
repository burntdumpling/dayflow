import { useState } from 'react'
import type { Entry, ID } from '@/api'
import { ENTRY_ICON, Icon } from '@/components/shared/Icon'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page, Seg, TYPE_SEG, type TypeFilter } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAllEntries, useDeleteEntry, useEmptyTrash, useTaxonomy, useUpdateEntry } from '@/hooks/queries'
import { daysBetween, fmtDate, toISO, todayISO } from '@/lib/dates'
import { displayTitle, TYPE_LABEL } from '@/lib/entries'
import { pluralDays } from '@/lib/text'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const RETENTION_DAYS = 30

function daysLeft(e: Entry): number {
  if (!e.trashedAt) return RETENTION_DAYS
  return Math.max(0, RETENTION_DAYS - daysBetween(toISO(new Date(e.trashedAt)), todayISO()))
}

/** Архив и корзина — один экран в двух режимах. */
export function ArchivePage({ mode }: { mode: 'archive' | 'trash' }) {
  const trash = mode === 'trash'
  const entries = useAllEntries({ status: trash ? 'trashed' : 'archived' })
  const { categoryName } = useTaxonomy()
  const updateEntry = useUpdateEntry()
  const deleteEntry = useDeleteEntry()
  const emptyTrash = useEmptyTrash()
  const [type, setType] = useState<TypeFilter>('all')
  const [q, setQ] = useState('')
  const [confirmId, setConfirmId] = useState<ID | null>(null)
  const [clearing, setClearing] = useState(false)

  const query = q.trim().toLowerCase()
  const total = entries.data?.length ?? 0
  const rows = (entries.data ?? [])
    .filter((e) => (type === 'all' || e.type === type) && (!query || displayTitle(e.title).toLowerCase().includes(query)))
    .sort((a, b) => ((a.trashedAt ?? a.archivedAt ?? '') < (b.trashedAt ?? b.archivedAt ?? '') ? 1 : -1))

  function restore(e: Entry) {
    updateEntry.mutate({ type: e.type, id: e.id, patch: { status: 'active' } })
    setConfirmId(null)
    toast(`«${displayTitle(e.title)}» ${trash ? 'восстановлено' : 'возвращено из архива'}`)
  }

  function toTrash(e: Entry) {
    updateEntry.mutate({ type: e.type, id: e.id, patch: { status: 'trashed' } })
    toast(`«${displayTitle(e.title)}» перемещено в корзину`, {
      undo: () => updateEntry.mutate({ type: e.type, id: e.id, patch: { status: 'archived' } }),
    })
  }

  function kill(e: Entry) {
    deleteEntry.mutate({ type: e.type, id: e.id }, { onSuccess: () => toast(`«${displayTitle(e.title)}» удалено навсегда`) })
    setConfirmId(null)
  }

  return (
    <Page width={900}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="h1">{trash ? 'Корзина' : 'Архив'}</h1>
          <p className="mt-1.5 mb-0 text-tx2">
            {trash
              ? 'Заметки, задачи и события хранятся здесь 30 дней, затем удаляются автоматически и безвозвратно.'
              : 'Записи, скрытые из основных списков. Их можно вернуть в любой момент.'}
          </p>
        </div>
        {trash && total > 0 && (
          clearing ? (
            <div className="flex items-center gap-2">
              <span className="meta text-[13px]">Удалить всё без возможности восстановления?</span>
              <Button variant="solidDanger" disabled={emptyTrash.isPending}
                onClick={() => emptyTrash.mutate(undefined, { onSuccess: () => { setClearing(false); toast('Корзина очищена') } })}>
                Удалить всё
              </Button>
              <Button onClick={() => setClearing(false)}>Отмена</Button>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setClearing(true)}><Icon name="trash" />Очистить корзину</Button>
          )
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-line pb-3">
        <Seg value={type} onChange={setType} options={TYPE_SEG} label="Тип записей" />
        <div className="grow" />
        <div className="relative w-[260px]">
          <label className="sr-only" htmlFor="bq">Поиск</label>
          <span className="absolute top-2 left-2.5 flex text-tx2"><Icon name="search" /></span>
          <Input id="bq" className="h-8 pl-[34px]" placeholder={trash ? 'Поиск в корзине' : 'Поиск в архиве'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {entries.isPending ? (
        <ListSkeleton rows={5} />
      ) : entries.isError ? (
        <ErrorState error={entries.error} onRetry={() => entries.refetch()} />
      ) : rows.length === 0 ? (
        total === 0 ? (
          <EmptyState icon={trash ? 'trash' : 'archive'} title={trash ? 'Корзина пуста' : 'Архив пуст'}
            text={trash ? 'Удалённые записи будут храниться здесь 30 дней' : 'Отправляйте сюда записи, которые больше не нужны под рукой'} />
        ) : (
          <EmptyState icon={trash ? 'trash' : 'archive'} title="Ничего не найдено" text="Измените запрос или тип записей" />
        )
      ) : (
        <div className="mt-3 flex flex-col gap-px">
          {rows.map((e) => {
            const left = daysLeft(e)
            const cat = categoryName(e.categoryId)
            return (
              <div key={e.id} className="row hov">
                <span className="flex text-tx2"><Icon name={ENTRY_ICON[e.type]} /></span>
                <div className="flex min-w-0 grow flex-col leading-5">
                  <span className="truncate text-[15px]">{displayTitle(e.title)}</span>
                  <span className="meta">
                    {TYPE_LABEL[e.type]}{cat ? ` · ${cat}` : ''}
                    {trash ? ` · удалено ${fmtDate(e.trashedAt)}` : ` · в архиве с ${fmtDate(e.archivedAt)}`}
                  </span>
                </div>
                {trash && confirmId !== e.id && (
                  <span className={cn('w-[130px] shrink-0 text-right text-[13px]', left <= 7 ? 'late' : 'text-tx2')}>Осталось {pluralDays(left)}</span>
                )}
                {confirmId === e.id ? (
                  <div className="ml-2 flex shrink-0 items-center gap-1.5">
                    <span className="meta text-[13px]">Удалить без возможности восстановления?</span>
                    <Button variant="solidDanger" onClick={() => kill(e)}>Удалить</Button>
                    <Button onClick={() => setConfirmId(null)}>Отмена</Button>
                  </div>
                ) : (
                  <div className="ml-2 flex shrink-0 gap-0.5">
                    <Button variant="ghost" size="sm" onClick={() => restore(e)}><Icon name="restore" size={14} />{trash ? 'Восстановить' : 'Вернуть'}</Button>
                    <Button variant="danger" size="sm" onClick={() => (trash ? setConfirmId(e.id) : toTrash(e))}>{trash ? 'Удалить навсегда' : 'В корзину'}</Button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Page>
  )
}
