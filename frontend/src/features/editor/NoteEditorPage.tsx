import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import type { Note } from '@/api'
import { ENTRY_ICON, Icon, type IconName } from '@/components/shared/Icon'
import { SharePanel } from '@/components/shared/SharePanel'
import { EmptyState, ErrorState } from '@/components/shared/States'
import { Avatar, TagPill } from '@/components/shared/bits'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input, Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useAutosave, useEntries, useEntry, useLinkMutations, useMe, useTagMutations, useTaxonomy, useUpdateEntry, type SaveState,
} from '@/hooks/queries'
import { fmtDate } from '@/lib/dates'
import { plural, TAG_RE } from '@/lib/text'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { downloadFile, htmlToMarkdown } from './export'
import { noteExtensions } from './extensions'
import { Toolbar } from './Toolbar'

const TEMPLATES: { icon: IconName; label: string; html: string }[] = [
  { icon: 'note', label: 'Пустая заметка', html: '' },
  {
    icon: 'checklist', label: 'Список дел',
    html: '<h2>Список дел</h2><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>',
  },
  {
    icon: 'ul', label: 'Конспект лекции',
    html: '<h2>Тема</h2><p></p><h3>Основные тезисы</h3><ul><li><p></p></li></ul><h3>Вопросы</h3><ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p></p></li></ul>',
  },
]

function TopBar({ left, children }: { left?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between pr-3 pl-4 print:hidden">
      <div aria-live="polite" className="flex items-center gap-1.5 px-1 text-[13px] text-tx2">{left}</div>
      <div className="flex items-center gap-0.5">{children}</div>
    </div>
  )
}

function SaveBadge({ state }: { state: SaveState }) {
  if (state === 'saving') return <><span className="spin flex"><Icon name="spinner" size={14} /></span>Сохранение…</>
  if (state === 'offline') return <><span className="flex text-danger"><Icon name="offline" size={14} /></span>Нет соединения — изменения сохранены в браузере</>
  return <><span className="flex text-ok"><Icon name="check" size={14} /></span>Сохранено</>
}

export function NoteEditorPage() {
  const { id } = useParams()
  const note = useEntry('note', id)

  if (note.isPending) {
    return (
      <div className="flex h-full flex-col">
        <TopBar />
        <div className="mx-auto flex w-full max-w-[756px] flex-col gap-4 px-6 pt-[76px]" aria-busy="true">
          <Skeleton className="h-10 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="mt-4 h-4 w-full" />
          <Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-3/4" />
        </div>
      </div>
    )
  }
  if (note.isError) {
    const notFound = 'status' in note.error && note.error.status === 404
    return (
      <div className="flex h-full flex-col">
        <TopBar />
        {notFound ? (
          <EmptyState icon="note" title="Заметка не найдена" text="Возможно, она была удалена">
            <Button asChild className="mt-2"><Link to="/notes">К списку заметок</Link></Button>
          </EmptyState>
        ) : (
          <ErrorState error={note.error} onRetry={() => note.refetch()} />
        )}
      </div>
    )
  }
  return <NoteEditor key={note.data.id} note={note.data} />
}

function PropRow({ icon, label, top, children }: { icon: IconName; label: string; top?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex min-h-[30px]', top ? 'items-start' : 'items-center')}>
      <div className="flex h-[30px] w-[132px] shrink-0 items-center gap-2 text-[13px] text-tx2"><Icon name={icon} />{label}</div>
      {children}
    </div>
  )
}

/** Связи заметки с задачами и событиями: список, добавление и удаление. */
function LinksEditor({ note }: { note: Note }) {
  const tasks = useEntries('task')
  const events = useEntries('event')
  const { add, remove } = useLinkMutations(note.id)
  const [picking, setPicking] = useState(false)
  const links = note.links ?? []
  const linked = new Set(links.map((l) => l.id))
  const free = <T extends { id: string }>(list: T[] | undefined) => (list ?? []).filter((e) => !linked.has(e.id))

  return (
    <>
      {links.map((l) => (
        <div key={l.id} className="group flex items-center gap-1">
          <Link to={l.type === 'task' ? `/tasks/${l.id}` : `/events/${l.id}`} className="hov flex h-[30px] min-w-0 items-center gap-2 rounded-[5px] px-2 text-sm">
            <span className="flex text-tx2"><Icon name={ENTRY_ICON[l.type]} /></span>
            <span className="truncate">{l.title || 'Untitled'}</span>
            <span className="meta">
              {l.type === 'task' ? `задача${l.date ? ` · до ${fmtDate(l.date)}` : ''}` : `событие · ${fmtDate(l.date)}, ${l.time}`}
            </span>
          </Link>
          <button className="tagx opacity-0 group-hover:opacity-60 focus-visible:opacity-100" aria-label={`Убрать связь: ${l.title}`} title="Убрать связь"
            onClick={() => remove.mutate(l.id)}>
            <Icon name="close" size={10} style={{ strokeWidth: 2.2 }} />
          </button>
        </div>
      ))}
      {picking ? (
        <>
          <label className="sr-only" htmlFor="link-target">Запись для связи</label>
          <Select plain id="link-target" autoFocus className="max-w-[340px] self-start text-[13px]" value="" onBlur={() => setPicking(false)}
            onChange={(e) => { if (e.target.value) add.mutate(e.target.value); setPicking(false) }}>
            <option value="">Выберите задачу или событие…</option>
            <optgroup label="Задачи">{free(tasks.data).map((t) => <option key={t.id} value={t.id}>{t.title || 'Untitled'}</option>)}</optgroup>
            <optgroup label="События">
              {free(events.data).map((e) => <option key={e.id} value={e.id}>{e.title || 'Без названия'} · {fmtDate(e.date)}</option>)}
            </optgroup>
          </Select>
        </>
      ) : (
        <button className="hov flex h-[30px] items-center gap-1 self-start rounded-[5px] px-2 text-[13px] text-tx2" onClick={() => setPicking(true)}>
          <Icon name="plus" size={12} />Связать с задачей или событием
        </button>
      )}
    </>
  )
}

function NoteEditor({ note }: { note: Note }) {
  const navigate = useNavigate()
  const me = useMe()
  const { categories, tags: allTags, categoryName, tagsOf } = useTaxonomy()
  const tagMut = useTagMutations()
  const updateEntry = useUpdateEntry()
  const { save, state } = useAutosave('note', note.id)
  const [title, setTitle] = useState(note.title)
  const [shareOpen, setShareOpen] = useState(false)
  const [propsOpen, setPropsOpen] = useState(false)
  const [tagOpen, setTagOpen] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const [tagErr, setTagErr] = useState('')

  // Чужая запись: права определяет владелец (просмотр или редактирование).
  const owner = note.access === 'owner'
  const canEdit = note.access !== 'view'

  const editor = useEditor({
    extensions: noteExtensions(canEdit ? 'Введите текст…' : ''),
    content: note.content,
    editable: canEdit,
    editorProps: { attributes: { class: 'note-body', 'aria-label': 'Текст заметки' } },
    onUpdate: ({ editor: e }) => save({ content: e.isEmpty ? '' : e.getHTML() }),
  })
  const isEmpty = useEditorState({ editor, selector: ({ editor: e }) => e?.isEmpty ?? true })

  const tags = tagsOf(note.tagIds)
  const n = note.shares.length
  const accessLabel = n === 0 ? 'Только вы' : `${n} ${plural(n, ['пользователь', 'пользователя', 'пользователей'])}`
  const fileName = title.trim() || 'Untitled'

  async function addTag() {
    const name = tagDraft.trim().toLowerCase()
    if (!name) {
      setTagOpen(false)
      return setTagErr('')
    }
    if (!TAG_RE.test(name)) return setTagErr('Тег: 1–30 символов — буквы, цифры, «_» и «-»')
    if (tags.some((t) => t.name === name)) return setTagErr('Такой тег уже есть')
    if (note.tagIds.length >= 20) return setTagErr('Не более 20 тегов на заметку')
    try {
      const tag = allTags.find((t) => t.name === name) ?? (await tagMut.create.mutateAsync({ name }))
      save({ tagIds: [...note.tagIds, tag.id] })
      setTagDraft('')
      setTagErr('')
    } catch (e) {
      setTagErr(e instanceof Error ? e.message : 'Не удалось создать тег')
    }
  }

  function togglePin() {
    save({ pinned: !note.pinned })
    toast(note.pinned ? 'Заметка откреплена' : 'Заметка закреплена в начале списка')
  }

  function move(status: 'archived' | 'trashed') {
    const undo = () => {
      updateEntry.mutate({ type: 'note', id: note.id, patch: { status: 'active' } }, { onSuccess: () => navigate(`/notes/${note.id}`) })
    }
    updateEntry.mutate({ type: 'note', id: note.id, patch: { status } })
    navigate('/notes')
    if (status === 'archived') toast('Заметка перенесена в архив', { undo })
    else toast('Заметка перемещена в корзину — удалится навсегда через 30 дней', { undo, link: { to: '/trash', label: 'Открыть корзину' } })
  }

  function exportAs(kind: 'txt' | 'md' | 'pdf') {
    if (!editor) return
    if (kind === 'pdf') return window.print()
    if (kind === 'txt') downloadFile(`${fileName}.txt`, `${fileName}\n\n${editor.getText({ blockSeparator: '\n\n' })}\n`, 'text/plain')
    else downloadFile(`${fileName}.md`, htmlToMarkdown(fileName, editor.getHTML()), 'text/markdown')
    toast(`Файл «${fileName}.${kind}» сформирован`)
  }

  function applyTemplate(e: Editor, html: string) {
    if (html) e.chain().setContent(html, { emitUpdate: true }).focus('end').run()
    else e.commands.focus()
  }

  return (
    <div className="relative flex h-full min-w-0 flex-col">
      <TopBar left={canEdit ? <SaveBadge state={state} /> : <><Icon name="eye" size={14} />Только просмотр</>}>
        {owner && <>
        <Button variant="ghost" size="icon" active={note.pinned} onClick={togglePin} aria-pressed={note.pinned}
          aria-label={note.pinned ? 'Закреплено' : 'Закрепить'} title={note.pinned ? 'Закреплено' : 'Закрепить'}><Icon name="pin" /></Button>
        <Button variant="ghost" size="icon" onClick={() => move('archived')} aria-label="В архив" title="В архив"><Icon name="archive" /></Button>
        <Button variant="ghost" size="icon" onClick={() => move('trashed')} aria-label="Удалить" title="Удалить"><Icon name="trash" /></Button>
        </>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="data-[state=open]:bg-active data-[state=open]:text-tx" aria-label="Экспорт" title="Экспорт"><Icon name="download" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[250px]" aria-label="Экспорт заметки">
            <DropdownMenuLabel>Экспортировать как</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => exportAs('txt')}><Icon name="note" />Текст (.txt)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAs('md')}><Icon name="markdown" />Markdown (.md)</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAs('pdf')}><Icon name="pdf" />PDF, формат A4</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => toast('История версий пока не поддерживается')}><Icon name="restore" />История версий</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {owner && <Button variant="ghost" size="icon" active={shareOpen} onClick={() => setShareOpen(!shareOpen)} aria-expanded={shareOpen} aria-label="Поделиться" title="Поделиться"><Icon name="people" /></Button>}
      </TopBar>

      <div className={cn('flex min-h-0 grow flex-col', shareOpen && 'xl:pr-[400px]')}>
        {editor && canEdit && <div className="print:hidden"><Toolbar editor={editor} /></div>}
        <div className="grow overflow-y-auto print:overflow-visible">
          <div className="mx-auto w-full max-w-[756px] px-6 pt-10 pb-40">
            <label className="sr-only" htmlFor="ttl">Заголовок заметки</label>
            <input id="ttl" className="ttl" placeholder="Untitled" maxLength={200} readOnly={!canEdit} value={title}
              onChange={(e) => { setTitle(e.target.value); save({ title: e.target.value }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); editor?.commands.focus('start') } }} />

            {!owner && (
              <div className="mt-3 flex items-center gap-1.5 text-[13px] text-tx2 print:hidden">
                <Icon name="people" size={13} />Чужая заметка · {canEdit ? 'можно редактировать' : 'только просмотр'} · изменена {fmtDate(note.updatedAt)}
              </div>
            )}
            <div className={cn('mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-tx2 print:hidden', !owner && 'hidden')}>
              <span className="flex items-center gap-1.5"><Icon name="folder" size={13} />{categoryName(note.categoryId) || 'Без категории'}</span>
              {tags.length > 0 && <span className="flex gap-1">{tags.map((t) => <TagPill key={t.id} tag={t} />)}</span>}
              <span>Изменена {fmtDate(note.updatedAt)}</span>
              <button className="hov -mx-1.5 flex h-6 items-center gap-1.5 rounded-[5px] px-1.5 text-tx2" onClick={() => setShareOpen(!shareOpen)}>
                <Icon name="people" size={13} />{accessLabel}
              </button>
              {!propsOpen && (
                <button className="hov -mx-1.5 h-6 rounded-[5px] px-1.5 text-tx2" onClick={() => setPropsOpen(true)} aria-expanded={false}>Все свойства</button>
              )}
            </div>

            {propsOpen && (
              <div className="print:hidden">
                <div className="mt-2.5 flex flex-col gap-px">
                  <PropRow icon="folder" label="Категория">
                    <label className="sr-only" htmlFor="cat">Категория</label>
                    <Select plain id="cat" value={note.categoryId ?? ''} onChange={(e) => save({ categoryId: e.target.value || null })}>
                      <option value="">Без категории</option>
                      {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </PropRow>
                  <PropRow icon="tag" label="Теги" top>
                    <div className="flex flex-col gap-1 px-2 pt-1.5 pb-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tags.map((t) => (
                          <TagPill key={t.id} tag={t} className="pr-[3px]">
                            <button className="tagx" aria-label={`Удалить тег ${t.name}`} onClick={() => save({ tagIds: note.tagIds.filter((x) => x !== t.id) })}>
                              <Icon name="close" size={10} style={{ strokeWidth: 2.2 }} />
                            </button>
                          </TagPill>
                        ))}
                        {tags.length === 0 && !tagOpen && <span className="text-sm text-tx3">Пусто</span>}
                        {tagOpen && (
                          <>
                            <label className="sr-only" htmlFor="newtag">Новый тег</label>
                            <Input id="newtag" autoFocus className="h-6 w-[150px] px-2 text-[13px]" placeholder="Тег и Enter" maxLength={30} list="tag-options"
                              value={tagDraft} onChange={(e) => { setTagDraft(e.target.value); setTagErr('') }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') { e.preventDefault(); void addTag() }
                                else if (e.key === 'Escape') { setTagOpen(false); setTagDraft(''); setTagErr('') }
                              }} />
                            <datalist id="tag-options">
                              {allTags.filter((t) => !note.tagIds.includes(t.id)).map((t) => <option key={t.id} value={t.name} />)}
                            </datalist>
                          </>
                        )}
                        <button className="hov flex h-[22px] items-center gap-1 rounded px-1.5 text-[13px] text-tx2"
                          onClick={() => (tagOpen ? void addTag() : (setTagOpen(true), setTagErr('')))}>
                          <Icon name="plus" size={12} />Добавить
                        </button>
                      </div>
                      {tagErr && <div className="text-xs text-danger" role="alert">{tagErr}</div>}
                    </div>
                  </PropRow>
                  <PropRow icon="clock" label="Создана"><div className="px-2 text-sm">{fmtDate(note.createdAt)}</div></PropRow>
                  <PropRow icon="clock" label="Изменена"><div className="px-2 text-sm">{fmtDate(note.updatedAt)}</div></PropRow>
                  <PropRow icon="people" label="Доступ">
                    <button className="hov flex h-[30px] items-center gap-2 rounded-[5px] px-2 text-sm" onClick={() => setShareOpen(!shareOpen)}>
                      <span className="flex">
                        <Avatar small initials={me.data?.initials ?? 'А'} color="gray" />
                        {note.shares.map((u) => <span key={u.email} className="-ml-1.5 flex"><Avatar small initials={u.initials} color={u.color} /></span>)}
                      </span>
                      <span>{accessLabel}</span>
                    </button>
                  </PropRow>
                  <PropRow icon="link" label="Связано" top>
                    <div className="flex min-w-0 flex-col py-px">
                      <LinksEditor note={note} />
                    </div>
                  </PropRow>
                </div>
                <button className="hov mt-1 -ml-1.5 h-[26px] rounded-[5px] px-1.5 text-[13px] text-tx2" onClick={() => setPropsOpen(false)}>Скрыть свойства</button>
              </div>
            )}

            <div className="h-5" />
            {editor && canEdit && isEmpty && !title.trim() && (
              <div className="-mt-1 mb-3.5 flex flex-col gap-px print:hidden">
                <div className="pb-2 text-sm text-tx2">Начните печатать на пустой странице или выберите шаблон</div>
                {TEMPLATES.map((t) => (
                  <button key={t.label} className="hov -ml-2 flex h-8 items-center gap-2.5 self-start rounded-[5px] px-2 text-[15px] text-sbt" onClick={() => applyTemplate(editor, t.html)}>
                    <Icon name={t.icon} />{t.label}
                  </button>
                ))}
              </div>
            )}
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {shareOpen && <SharePanel entry={note} top={44} onClose={() => setShareOpen(false)} />}
    </div>
  )
}
