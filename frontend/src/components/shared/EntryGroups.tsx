import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { EntryType, ID, Tag } from '@/api'
import { ENTRY_ICON, Icon } from './Icon'
import { Highlight, TagPill } from './bits'

export interface GroupRow {
  id: ID
  type: EntryType
  title: string
  info: string
  extra?: string
  tags: Tag[]
  category: string
  /** Без ссылки строка не кликабельна (чужие записи в демо-режиме). */
  to?: string
}

const GROUPS: [EntryType, string][] = [['note', 'Заметки'], ['task', 'Задачи'], ['event', 'События']]

/** Результаты, сгруппированные по типу записи: «Поиск» и «Доступные мне». */
export function EntryGroups({ rows, query = '' }: { rows: GroupRow[]; query?: string }): ReactNode {
  return GROUPS.map(([type, label]) => {
    const list = rows.filter((r) => r.type === type)
    if (!list.length) return null
    return (
      <section key={type}>
        <div className="hsec mt-5"><Icon name={ENTRY_ICON[type]} size={14} />{label}</div>
        {list.map((r) => {
          const Row = r.to ? Link : 'div'
          return (
          <Row key={r.id} {...({ to: r.to } as { to: string })} className="row hov">
            <span className="flex text-tx2"><Icon name={ENTRY_ICON[type]} /></span>
            <span className="max-w-[45%] truncate text-[15px]"><Highlight text={r.title || 'Без названия'} query={query} /></span>
            <span className="meta min-w-0 grow truncate"><Highlight text={r.info} query={query} /></span>
            {r.extra && <span className="meta">{r.extra}</span>}
            {r.tags.map((t) => <TagPill key={t.id} tag={t} />)}
            <span className="meta w-[76px] truncate">{r.category}</span>
          </Row>
          )
        })}
      </section>
    )
  })
}
