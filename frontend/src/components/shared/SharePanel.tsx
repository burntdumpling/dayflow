import { useState } from 'react'
import type { Entry, Permission } from '@/api'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, Select } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useMe, useShareMutations, useUpdateEntry } from '@/hooks/queries'
import { EMAIL_RE } from '@/lib/text'
import { toast } from '@/lib/toast'
import { Icon } from './Icon'
import { Avatar, Seg } from './bits'

const TABS = [['invite', 'Пригласить'], ['publish', 'Ссылка']] as const
const PERM_NAME: Record<Permission, string> = { view: 'просмотр', edit: 'редактирование' }

/** Боковая панель «Совместный доступ» для заметки, задачи или события. */
export function SharePanel({ entry, top = 0, onClose }: { entry: Entry; top?: number; onClose: () => void }) {
  const me = useMe()
  const { add, update, remove } = useShareMutations(entry.id)
  const updateEntry = useUpdateEntry()
  const [tab, setTab] = useState<'invite' | 'publish'>('invite')
  const [email, setEmail] = useState('')
  const [permission, setPermission] = useState<Permission>('view')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/p/${entry.id}`

  function invite() {
    const value = email.trim().toLowerCase()
    if (!EMAIL_RE.test(value)) return setError('Введите корректный адрес электронной почты')
    add.mutate({ email: value, permission }, {
      onSuccess: () => {
        setEmail('')
        setError('')
        toast(`Доступ открыт: ${value}`)
      },
      onError: (e) => setError(e.message),
    })
  }

  function changePermission(shareEmail: string, value: string) {
    if (value === 'remove') remove.mutate(shareEmail, { onSuccess: () => toast(`Доступ для ${shareEmail} закрыт`) })
    else update.mutate({ email: shareEmail, permission: value as Permission }, {
      onSuccess: () => toast(`Права изменены: ${PERM_NAME[value as Permission]}`),
    })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      /* буфер обмена недоступен */
    }
    setCopied(true)
  }

  return (
    <aside className="sharep" role="dialog" aria-label="Совместный доступ" style={{ top }}>
      <div className="flex h-[52px] shrink-0 items-center justify-between pr-3 pl-5">
        <span className="text-[15px] font-semibold">Совместный доступ</span>
        <Button variant="ghost" size="icon" aria-label="Закрыть" title="Закрыть" onClick={onClose}><Icon name="close" /></Button>
      </div>
      <div className="px-5">
        <Seg value={tab} onChange={setTab} options={TABS} label="Способ доступа" className="flex w-full" />
      </div>

      {tab === 'invite' ? (
        <>
          <div className="flex flex-col gap-2.5 px-5 pt-5">
            <div>
              <Label htmlFor="share-email">Электронная почта</Label>
              <Input
                id="share-email" type="email" placeholder="name@example.com" maxLength={254} invalid={!!error}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError('') }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); invite() } }}
              />
              {error && <FieldError>{error}</FieldError>}
            </div>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="share-perm">Уровень прав</label>
              <Select id="share-perm" className="grow" value={permission} onChange={(e) => setPermission(e.target.value as Permission)}>
                <option value="view">Может просматривать</option>
                <option value="edit">Может редактировать</option>
              </Select>
              <Button variant="primary" size="md" onClick={invite} disabled={add.isPending}>Пригласить</Button>
            </div>
            <div className="meta whitespace-normal">Пригласить можно только зарегистрированного пользователя. Он получит письмо со ссылкой.</div>
          </div>
          <div className="hsec mt-[22px] px-5">Есть доступ</div>
          <div className="flex flex-col px-2.5">
            <div className="row m-0">
              <Avatar initials={me.data?.initials ?? 'А'} color="gray" />
              <span className="flex min-w-0 grow flex-col leading-[18px]">
                <span className="font-medium">Вы</span>
                <span className="meta truncate">{me.data?.email ?? ''}</span>
              </span>
              <span className="meta pr-2">Владелец</span>
            </div>
            {entry.shares.map((u, i) => (
              <div key={u.email} className="row hov m-0">
                <Avatar initials={u.initials} color={u.color} />
                <span className="flex min-w-0 grow flex-col leading-[18px]">
                  <span className="font-medium">{u.name}</span>
                  <span className="meta truncate">{u.email}</span>
                </span>
                <label className="sr-only" htmlFor={`perm-${i}`}>Права пользователя {u.email}</label>
                <Select plain id={`perm-${i}`} className="text-[13px] text-sbt" value={u.permission} onChange={(e) => changePermission(u.email, e.target.value)}>
                  <option value="view">Просмотр</option>
                  <option value="edit">Редактирование</option>
                  <option value="remove">Закрыть доступ</option>
                </Select>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3.5 p-5">
          <div className="flex items-start gap-3">
            <div className="grow">
              <div className="font-medium">Доступ по ссылке</div>
              <div className="meta mt-0.5 whitespace-normal">Любой, у кого есть ссылка, сможет только просматривать запись, без входа в систему.</div>
            </div>
            <Switch
              aria-label="Доступ по ссылке"
              checked={entry.publicLink}
              onCheckedChange={(checked) => {
                setCopied(false)
                updateEntry.mutate({ type: entry.type, id: entry.id, patch: { publicLink: checked } })
              }}
            />
          </div>
          {entry.publicLink && (
            <>
              <label className="sr-only" htmlFor="pub-link">Ссылка</label>
              <Input id="pub-link" className="font-mono text-[12.5px] text-tx2" readOnly value={link} />
              <Button onClick={copy}><Icon name="link" size={14} />{copied ? 'Скопировано' : 'Копировать ссылку'}</Button>
            </>
          )}
        </div>
      )}
    </aside>
  )
}
