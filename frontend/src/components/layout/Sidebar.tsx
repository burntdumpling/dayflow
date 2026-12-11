import { useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { authApi, session } from '@/api'
import { Icon, type IconName } from '@/components/shared/Icon'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCreateEntry, useTaxonomy } from '@/hooks/queries'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'

function Item({ to, icon, children, end }: { to: string; icon: IconName; children: ReactNode; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cn('sb hov', isActive && 'on')}>
      <Icon name={icon} />
      <span>{children}</span>
    </NavLink>
  )
}

function Section({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button className="sb hov" onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name={icon} />
        <span>{label}</span>
        <span className="ml-auto flex text-tx2"><Icon name={open ? 'chevDown' : 'chevRight'} size={12} /></span>
      </button>
      {open && children}
    </>
  )
}

export function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const { dark, toggle } = useTheme()
  const { categories, tags } = useTaxonomy()
  const createEntry = useCreateEntry()
  const activeTag = location.pathname === '/search' ? params.get('tag') : null

  function createNote() {
    createEntry.mutate({ type: 'note', input: {} }, { onSuccess: (note) => navigate(`/notes/${note.id}`) })
  }

  async function logout() {
    await authApi.logout().catch(() => undefined)
    session.clear()
    qc.clear()
    navigate('/login')
  }

  return (
    <aside className="flex h-full w-[232px] shrink-0 flex-col overflow-y-auto border-r border-line bg-side px-2 pt-3 pb-2.5">
      <div className="mb-2 flex h-8 shrink-0 items-center gap-2 px-2 text-sm font-semibold">
        <Icon name="logo" size={18} />
        Онлайн-блокнот
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="mb-2 w-full justify-start gap-2 px-2 data-[state=open]:bg-hover"><Icon name="plus" />Создать</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[216px]" aria-label="Создать запись">
          <DropdownMenuItem onSelect={createNote}><Icon name="note" />Заметку</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate('/tasks?new=1')}><Icon name="task" />Задачу</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate('/events/new')}><Icon name="event" />Событие</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <nav aria-label="Основная навигация" className="flex flex-col gap-px">
        <NavLink to="/search" className={({ isActive }) => cn('sb hov', isActive && !activeTag && 'on')}>
          <Icon name="search" /><span>Поиск</span>
        </NavLink>
        <Item to="/today" icon="today">Сегодня</Item>
        <NavLink to="/calendar" className={({ isActive }) => cn('sb hov', (isActive || location.pathname.startsWith('/events')) && 'on')}>
          <Icon name="event" /><span>Календарь</span>
        </NavLink>
        <Item to="/tasks" icon="task">Задачи</Item>
        <Item to="/notes" icon="note">Заметки</Item>
        <Item to="/inbox" icon="inbox">Быстрые заметки</Item>
        <Item to="/shared" icon="people">Доступные мне</Item>
        <div className="h-2 shrink-0" />
        <Section icon="folder" label="Категории">
          {categories.map((c) => (
            <NavLink key={c.id} to={`/categories/${c.id}`} className={({ isActive }) => cn('sb hov pl-8', isActive && 'on')}>
              <span>{c.name}</span>
            </NavLink>
          ))}
        </Section>
        <Section icon="tag" label="Теги">
          {tags.map((t) => (
            <NavLink key={t.id} to={`/search?tag=${t.id}`} className={cn('sb hov pl-8', activeTag === t.id && 'on')}>
              <span className={cn('dot', `c-${t.color}`)} />
              <span>{t.name}</span>
            </NavLink>
          ))}
        </Section>
        <div className="h-2 shrink-0" />
        <Item to="/archive" icon="archive">Архив</Item>
        <Item to="/trash" icon="trash">Корзина</Item>
      </nav>

      <div className="min-h-4 grow" />
      <div className="flex flex-col gap-px">
        <Item to="/settings" icon="settings">Настройки</Item>
        <button className="sb hov" onClick={toggle}>
          <Icon name={dark ? 'sun' : 'moon'} />
          <span>{dark ? 'Светлая тема' : 'Тёмная тема'}</span>
        </button>
        <button className="sb hov" onClick={logout}><Icon name="logout" /><span>Выйти</span></button>
      </div>
    </aside>
  )
}
