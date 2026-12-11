import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authApi, session } from '@/api'
import { Icon } from '@/components/shared/Icon'
import { passwordValid } from '@/components/shared/PasswordRules'
import { Button } from '@/components/ui/button'
import { FieldError, Input } from '@/components/ui/input'
import { qk, useMe } from '@/hooks/queries'
import { EMAIL_RE } from '@/lib/text'
import { toast } from '@/lib/toast'

type Panel = 'email' | 'password' | 'delete' | null

function InlineForm({ onSubmit, error, children }: { onSubmit: () => void; error?: string; children: ReactNode }) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }
  return (
    <form onSubmit={submit} noValidate className="mb-2 flex flex-col gap-2 pb-1">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {error && <FieldError className="mt-0">{error}</FieldError>}
    </form>
  )
}

/** Раздел «Аккаунт» в настройках: почта, пароль, экспорт и удаление. */
export function AccountSection() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const me = useMe()
  const [panel, setPanel] = useState<Panel>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')

  const open = (p: Panel) => {
    setPanel(panel === p ? null : p)
    setEmail('')
    setPassword('')
    setNewPassword('')
    setError('')
  }
  const onError = (e: Error) => setError(e.message)

  const changeEmail = useMutation({
    mutationFn: () => authApi.changeEmail(email.trim(), password),
    onSuccess: (user) => {
      qc.setQueryData(qk.me, user)
      open(null)
      toast(`Адрес изменён. Письмо для подтверждения отправлено на ${user.email}`)
    },
    onError,
  })
  const changePassword = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword: password, newPassword }),
    onSuccess: ({ token }) => {
      session.replaceToken(token)
      open(null)
      toast('Пароль изменён. На других устройствах потребуется войти заново')
    },
    onError,
  })
  const deleteAccount = useMutation({
    mutationFn: () => authApi.deleteAccount(password),
    onSuccess: () => {
      session.clear()
      qc.clear()
      navigate('/register')
      toast('Аккаунт и все записи удалены')
    },
    onError,
  })
  const exportData = useMutation({
    mutationFn: authApi.exportData,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'organizer-export.zip'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast('Архив с данными сформирован')
    },
    onError: (e) => toast(e.message),
  })

  const passwordField = (
    <Input type="password" className="h-8 w-[220px]" placeholder="Текущий пароль" aria-label="Текущий пароль" autoComplete="current-password"
      value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} />
  )

  return (
    <>
      <div className="hsec mt-6">Аккаунт</div>
      <div className="row justify-between">
        <span className="flex flex-col leading-5">
          <span>Электронная почта</span>
          <span className="meta">{me.data ? `${me.data.email}${me.data.emailVerified ? '' : ' · не подтверждена'}` : '…'}</span>
        </span>
        <Button active={panel === 'email'} onClick={() => open('email')}>Изменить</Button>
      </div>
      {panel === 'email' && (
        <InlineForm error={error} onSubmit={() => (EMAIL_RE.test(email.trim()) ? changeEmail.mutate() : setError('Введите адрес в формате name@example.com'))}>
          <Input type="email" autoFocus className="h-8 w-[240px]" placeholder="Новый адрес" aria-label="Новый адрес" maxLength={254}
            value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} />
          {passwordField}
          <Button type="submit" variant="primary" disabled={changeEmail.isPending}>Сохранить</Button>
          <Button variant="ghost" onClick={() => open(null)}>Отмена</Button>
        </InlineForm>
      )}

      <div className="row justify-between">
        <span>Пароль</span>
        <Button active={panel === 'password'} onClick={() => open('password')}>Сменить пароль</Button>
      </div>
      {panel === 'password' && (
        <InlineForm error={error}
          onSubmit={() => (passwordValid(newPassword) ? changePassword.mutate() : setError('Новый пароль: от 8 до 64 символов, хотя бы одна буква и одна цифра'))}>
          {passwordField}
          <Input type="password" className="h-8 w-[220px]" placeholder="Новый пароль" aria-label="Новый пароль" autoComplete="new-password" maxLength={64}
            value={newPassword} onChange={(e) => { setNewPassword(e.target.value); setError('') }} />
          <Button type="submit" variant="primary" disabled={changePassword.isPending}>Сохранить</Button>
          <Button variant="ghost" onClick={() => open(null)}>Отмена</Button>
        </InlineForm>
      )}

      <div className="row justify-between">
        <span className="flex flex-col leading-5"><span>Экспорт данных</span><span className="meta">Все заметки, задачи и события одним архивом</span></span>
        <Button onClick={() => exportData.mutate()} disabled={exportData.isPending}><Icon name="download" size={14} />Скачать ZIP</Button>
      </div>

      <div className="row justify-between">
        <span className="flex flex-col leading-5">
          <span>Удаление аккаунта</span>
          <span className="meta whitespace-normal">Вместе со всеми записями, без возможности восстановления</span>
        </span>
        <Button variant="danger" onClick={() => open('delete')}>Удалить аккаунт</Button>
      </div>
      {panel === 'delete' && (
        <InlineForm error={error} onSubmit={() => (password ? deleteAccount.mutate() : setError('Введите пароль для подтверждения'))}>
          <span className="meta text-[13px]">Удалить аккаунт без возможности восстановления?</span>
          {passwordField}
          <Button type="submit" variant="solidDanger" disabled={deleteAccount.isPending}>Удалить навсегда</Button>
          <Button variant="ghost" onClick={() => open(null)}>Отмена</Button>
        </InlineForm>
      )}
    </>
  )
}
