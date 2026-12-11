import { useState } from 'react'
import type { CalendarView, Category } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { ErrorState } from '@/components/shared/States'
import { Page, Seg, TagPill } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useCategories, useCategoryMutations, useSettings, useTagMutations, useTags, useUpdateSettings,
} from '@/hooks/queries'
import { useTheme, type Theme } from '@/hooks/useTheme'
import { TAG_RE } from '@/lib/text'
import { AccountSection } from './AccountSection'
import { toast } from '@/lib/toast'

const THEMES = [['light', 'Светлая'], ['dark', 'Тёмная']] as const

function CategoryRow({ category }: { category: Category }) {
  const { update, remove } = useCategoryMutations()
  const [name, setName] = useState(category.name)

  function commit() {
    const value = name.trim()
    if (!value) return setName(category.name)
    if (value !== category.name) update.mutate({ id: category.id, name: value })
  }

  return (
    <div className="row">
      <label className="sr-only" htmlFor={`cat-${category.id}`}>Название категории</label>
      <input id={`cat-${category.id}`} className="inp h-7 text-sm" maxLength={50} value={name}
        onChange={(e) => setName(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <select aria-label={`Цвет категории ${category.name}`} value={category.color} onChange={e => update.mutate({ id: category.id, color: e.target.value as Category['color'] })}>
        {Object.entries({gray:'Серый',brown:'Коричневый',orange:'Оранжевый',yellow:'Жёлтый',green:'Зелёный',blue:'Синий',purple:'Фиолетовый',pink:'Розовый',red:'Красный'}).map(([v,label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <Button variant="ghost" size="icon" className="ml-2" aria-label={`Удалить категорию ${category.name}`} title="Удалить категорию"
        onClick={() => remove.mutate(category.id, { onSuccess: () => toast(`Категория «${category.name}» удалена`) })}>
        <Icon name="trash" />
      </Button>
    </div>
  )
}

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const settings = useSettings()
  const updateSettings = useUpdateSettings()
  const categories = useCategories()
  const tags = useTags()
  const catMut = useCategoryMutations()
  const tagMut = useTagMutations()
  const [newCat, setNewCat] = useState('')
  const [newTag, setNewTag] = useState('')
  const [tagErr, setTagErr] = useState('')

  function addCategory() {
    const name = newCat.trim()
    if (!name) return
    catMut.create.mutate({ name }, { onSuccess: () => setNewCat(''), onError: (e) => toast(e.message) })
  }

  function addTag() {
    const name = newTag.trim().toLowerCase()
    if (!name) return
    if (!TAG_RE.test(name)) return setTagErr('Тег: 1–30 символов — буквы, цифры, «_» и «-»')
    tagMut.create.mutate({ name }, { onSuccess: () => { setNewTag(''); setTagErr('') }, onError: (e) => setTagErr(e.message) })
  }

  return (
    <Page width={720}>
      <h1 className="h1">Настройки</h1>

      <div className="hsec mt-7">Оформление</div>
      <div className="row justify-between">
        <span>Тема</span>
        <Seg value={theme} onChange={(t: Theme) => setTheme(t)} options={THEMES} label="Тема оформления" />
      </div>
      <div className="row justify-between">
        <label htmlFor="st-view">Вид календаря по умолчанию</label>
        <Select plain id="st-view" value={settings.data?.calendarView ?? 'week'} disabled={!settings.data}
          onChange={(e) => updateSettings.mutate({ calendarView: e.target.value as CalendarView })}>
          <option value="day">День</option>
          <option value="week">Неделя</option>
          <option value="month">Месяц</option>
        </Select>
      </div>

      <div className="hsec mt-6">Категории</div>
      {categories.isPending ? (
        <div className="flex flex-col gap-3 py-2">{[40, 32, 36].map((w) => <Skeleton key={w} className="h-4" style={{ width: `${w}%` }} />)}</div>
      ) : categories.isError ? (
        <ErrorState error={categories.error} onRetry={() => categories.refetch()} />
      ) : (
        <>
          {categories.data.map((c) => <CategoryRow key={c.id} category={c} />)}
          {categories.data.length === 0 && <div className="meta py-2 text-sm">Категорий пока нет</div>}
          <div className="row">
            <span className="flex w-4 justify-center text-tx2"><Icon name="plus" size={12} /></span>
            <label className="sr-only" htmlFor="st-newcat">Новая категория</label>
            <input id="st-newcat" className="inp h-7 text-sm" placeholder="Новая категория — Enter" maxLength={50} value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory() } }} />
          </div>
        </>
      )}

      <div className="hsec mt-6">Теги</div>
      {tags.isError ? (
        <ErrorState error={tags.error} onRetry={() => tags.refetch()} />
      ) : (
        <div className="flex flex-wrap items-center gap-2 py-1.5">
          {tags.isPending && <Skeleton className="h-6 w-56" />}
          {(tags.data ?? []).map((t) => (
            <TagPill key={t.id} tag={t} className="h-6 pr-1">
              <button className="tagx" aria-label={`Удалить тег ${t.name}`} onClick={() => tagMut.remove.mutate(t.id)}>
                <Icon name="close" size={10} style={{ strokeWidth: 2.2 }} />
              </button>
            </TagPill>
          ))}
          <label className="sr-only" htmlFor="st-newtag">Новый тег</label>
          <Input id="st-newtag" className="h-[26px] w-[170px] px-2 text-[13px]" placeholder="Новый тег — Enter" maxLength={30} invalid={!!tagErr}
            value={newTag} onChange={(e) => { setNewTag(e.target.value); setTagErr('') }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag() } }} />
        </div>
      )}
      {tagErr && <FieldError className="mt-0">{tagErr}</FieldError>}
      <div className="meta mt-1 whitespace-normal">
        Категории и теги общие для заметок, задач и событий. При удалении записи остаются, метка с них снимается.
      </div>

      <AccountSection />
    </Page>
  )
}
