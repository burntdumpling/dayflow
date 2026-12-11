import { useState } from 'react'
import type { Permission, SharedEntry } from '@/api'
import { EntryGroups, type GroupRow } from '@/components/shared/EntryGroups'
import { EmptyState, ErrorState, ListSkeleton } from '@/components/shared/States'
import { Page, Seg, TYPE_SEG, type TypeFilter } from '@/components/shared/bits'
import { Select } from '@/components/ui/input'
import { useShared } from '@/hooks/queries'
import { entryPath } from '@/lib/entries'
import { fmtDate } from '@/lib/dates'

const PERM: Record<Permission, string> = { edit: 'редактирование', view: 'просмотр' }

function info(x: SharedEntry): string {
  if (x.type === 'task') return `${x.ownerName} · ${x.dueDate ? `срок ${fmtDate(x.dueDate)}` : 'без срока'}`
  if (x.type === 'event') return `${x.ownerName} · ${fmtDate(x.date)} · ${x.start}–${x.end}`
  return `${x.ownerName} · открыт ${fmtDate(x.sharedAt)}`
}

export function SharedPage() {
  const shared = useShared()
  const [type, setType] = useState<TypeFilter>('all')
  const [perm, setPerm] = useState<Permission | ''>('')

  const rows: GroupRow[] = (shared.data ?? [])
    .filter((x) => (type === 'all' || x.type === type) && (!perm || x.permission === perm))
    .map((x) => ({
      id: x.id, type: x.type, title: x.title, info: info(x), extra: PERM[x.permission],
      tags: x.tags.map((t) => ({ id: t.name, ...t })), category: x.categoryName ?? '', to: entryPath(x),
    }))

  return (
    <Page width={900}>
      <h1 className="h1">Доступные мне</h1>
      <p className="mt-1.5 mb-0 text-tx2">Заметки, задачи и события, которыми с вами поделились другие пользователи.</p>
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-line pb-3">
        <Seg value={type} onChange={setType} options={TYPE_SEG} label="Тип записей" />
        <div className="grow" />
        <label className="sr-only" htmlFor="sh-perm">Права</label>
        <Select plain id="sh-perm" className="text-sbt" value={perm} onChange={(e) => setPerm(e.target.value as Permission | '')}>
          <option value="">Любые права</option>
          <option value="edit">Редактирование</option>
          <option value="view">Только просмотр</option>
        </Select>
      </div>
      {shared.isPending ? (
        <ListSkeleton rows={5} />
      ) : shared.isError ? (
        <ErrorState error={shared.error} onRetry={() => shared.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon="people" title="Здесь пока пусто" text="Когда с вами поделятся записью, она появится в этом разделе" />
      ) : (
        <EntryGroups rows={rows} />
      )}
    </Page>
  )
}
