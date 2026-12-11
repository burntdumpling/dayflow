import type { ReactNode } from 'react'
import { Icon } from '@/components/shared/Icon'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/useTheme'

export function AuthLayout({ children, top = 120, wide }: { children: ReactNode; top?: number; wide?: boolean }) {
  const { dark, toggle } = useTheme()
  return (
    <div className="flex min-h-full flex-col bg-bg text-tx">
      <header className="flex h-14 shrink-0 items-center justify-between px-6">
        <div className="flex items-center gap-2 text-[15px] font-semibold"><Icon name="logo" size={22} />Онлайн-блокнот</div>
        <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </Button>
      </header>
      <div className="flex grow justify-center px-4 pb-10" style={{ paddingTop: `min(${top}px, 12vh)` }}>
        <div className={wide ? 'w-full max-w-[708px]' : 'w-full max-w-[340px]'}>{children}</div>
      </div>
    </div>
  )
}

export function AuthTitle({ children }: { children: ReactNode }) {
  return <h1 className="m-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">{children}</h1>
}

export function MailBadge() {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-line text-tx2">
      <Icon name="mail" size={20} />
    </span>
  )
}
