import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { EditorContent, useEditor } from '@tiptap/react'
import { entriesApi } from '@/api'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { ENTRY_ICON, Icon } from '@/components/shared/Icon'
import { EmptyState } from '@/components/shared/States'
import { PRIORITY } from '@/components/shared/bits'
import { Skeleton } from '@/components/ui/skeleton'
import { noteExtensions } from '@/features/editor/extensions'
import { fmtDate, fmtWeekdayDate } from '@/lib/dates'
import { displayTitle, TYPE_LABEL } from '@/lib/entries'

/** Содержимое заметки только для чтения. Разметку разбирает схема Tiptap, поэтому чужой HTML безопасен. */
function NoteContent({ html }: { html: string }) {
  const editor = useEditor({ extensions: noteExtensions(), content: html, editable: false, editorProps: { attributes: { class: 'note-body' } } })
  return <EditorContent editor={editor} />
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-h-8 items-center"><div className="w-[150px] shrink-0 text-tx2">{label}</div><div>{children}</div></div>
}

/** Запись по публичной ссылке /p/:id — доступна без входа, только чтение. */
export function PublicPage() {
  const { id = '' } = useParams()
  const entry = useQuery({ queryKey: ['public', id], queryFn: ({ signal }) => entriesApi.getPublic(id, signal), retry: false })
  const e = entry.data

  return (
    <AuthLayout top={48} wide>
      {entry.isPending ? (
        <div className="flex flex-col gap-4"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-3/4" /></div>
      ) : !e ? (
        <EmptyState icon="link" title="Запись недоступна" text={entry.error?.message ?? 'Ссылка устарела или доступ закрыт'} />
      ) : (
        <>
          <div className="meta flex items-center gap-1.5"><Icon name={ENTRY_ICON[e.type]} size={14} />{TYPE_LABEL[e.type]} · доступ по ссылке, только просмотр</div>
          <h1 className="mt-1 mb-5 text-[34px] leading-tight font-bold tracking-[-0.015em]">{displayTitle(e.title)}</h1>
          {e.type === 'note' && <NoteContent html={e.content} />}
          {e.type === 'task' && (
            <>
              <Line label="Статус">{e.done ? 'Выполнена' : 'В работе'}</Line>
              <Line label="Срок">{e.dueDate ? fmtDate(e.dueDate) : 'Без срока'}</Line>
              <Line label="Приоритет">{PRIORITY[e.priority].label}</Line>
              {e.description && <p className="mt-4 mb-0 text-base leading-[1.65] whitespace-pre-line">{e.description}</p>}
            </>
          )}
          {e.type === 'event' && (
            <>
              <Line label="Когда">{fmtWeekdayDate(e.date)} · {e.start}–{e.end}</Line>
              <Line label="Место">{e.place || 'Не указано'}</Line>
              {e.description && <p className="mt-4 mb-0 text-base leading-[1.65] whitespace-pre-line">{e.description}</p>}
            </>
          )}
        </>
      )}
    </AuthLayout>
  )
}
