import { useRef, useState, type ReactNode } from 'react'
import { useEditorState, type Editor } from '@tiptap/react'
import { Icon } from '@/components/shared/Icon'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

const MAX_IMAGE_BYTES = 1_500_000

function Tb({ label, title, on, onClick, style, children }: {
  label: string; title?: string; on?: boolean; onClick: () => void; style?: React.CSSProperties; children: ReactNode
}) {
  return (
    <button type="button" className={cn('tbb', on && 'is-on')} aria-label={label} aria-pressed={on} title={title ?? label} style={style}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {children}
    </button>
  )
}

/** Панель форматирования редактора заметки. */
export function Toolbar({ editor }: { editor: Editor }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [href, setHref] = useState('')

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      ul: e.isActive('bulletList'),
      ol: e.isActive('orderedList'),
      todo: e.isActive('taskList'),
      link: e.isActive('link'),
      code: e.isActive('codeBlock'),
      quote: e.isActive('blockquote'),
    }),
  })
  const chain = () => editor.chain().focus()

  function openLink() {
    setHref((editor.getAttributes('link').href as string | undefined) ?? '')
    setLinkOpen(!linkOpen)
  }

  function applyLink() {
    const url = href.trim()
    if (!url) chain().extendMarkRange('link').unsetLink().run()
    else chain().extendMarkRange('link').setLink({ href: /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}` }).run()
    setLinkOpen(false)
  }

  function pickImage(file: File | undefined) {
    if (!file) return
    if (file.size > MAX_IMAGE_BYTES) return toast('Изображение больше 1,5 МБ — выберите файл поменьше')
    const reader = new FileReader()
    reader.onload = () => chain().setImage({ src: String(reader.result), alt: file.name }).run()
    reader.readAsDataURL(file)
  }

  return (
    <div role="toolbar" aria-label="Форматирование текста" className="relative mx-auto flex h-9 w-full max-w-[756px] shrink-0 items-center gap-0.5 px-[18px]">
      <Tb label="Заголовок 1" on={s.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>H1</Tb>
      <Tb label="Заголовок 2" on={s.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>H2</Tb>
      <Tb label="Заголовок 3" on={s.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>H3</Tb>
      <span className="tsep" />
      <Tb label="Полужирный" on={s.bold} style={{ fontWeight: 700 }} onClick={() => chain().toggleBold().run()}>B</Tb>
      <Tb label="Курсив" on={s.italic} style={{ fontStyle: 'italic' }} onClick={() => chain().toggleItalic().run()}>I</Tb>
      <Tb label="Зачёркнутый" on={s.strike} style={{ textDecoration: 'line-through' }} onClick={() => chain().toggleStrike().run()}>S</Tb>
      <span className="tsep" />
      <Tb label="Маркированный список" on={s.ul} onClick={() => chain().toggleBulletList().run()}><Icon name="ul" /></Tb>
      <Tb label="Нумерованный список" on={s.ol} onClick={() => chain().toggleOrderedList().run()}><Icon name="ol" /></Tb>
      <Tb label="Чек-лист" on={s.todo} onClick={() => chain().toggleTaskList().run()}><Icon name="checklist" /></Tb>
      <span className="tsep" />
      <Tb label="Ссылка" on={s.link || linkOpen} onClick={openLink}><Icon name="link" /></Tb>
      <Tb label="Блок кода" on={s.code} onClick={() => chain().toggleCodeBlock().run()}><Icon name="code" /></Tb>
      <Tb label="Цитата" on={s.quote} onClick={() => chain().toggleBlockquote().run()}><Icon name="quote" /></Tb>
      <Tb label="Изображение" title="Вставить изображение" onClick={() => fileRef.current?.click()}><Icon name="image" /></Tb>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = '' }} />

      {linkOpen && (
        <div className="pop absolute top-9 left-[300px] z-20 flex w-[340px] max-w-[calc(100%-36px)] gap-1.5 p-2 max-md:left-[18px]">
          <label className="sr-only" htmlFor="link-href">Адрес ссылки</label>
          <Input id="link-href" autoFocus className="h-8" placeholder="https://…" value={href} onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); applyLink() } else if (e.key === 'Escape') setLinkOpen(false)
            }} />
          <Button variant="primary" onClick={applyLink}>{href.trim() ? 'Готово' : 'Убрать'}</Button>
        </div>
      )}
    </div>
  )
}
