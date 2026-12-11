import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authApi, session } from '@/api'
import { AuthLayout, AuthTitle, MailBadge } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { qk } from '@/hooks/queries'
import { EMAIL_RE } from '@/lib/text'

type Mode = 'login' | 'forgot' | 'sent'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [tried, setTried] = useState(false)

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: ({ token, user }) => {
      session.setToken(token, remember)
      qc.setQueryData(qk.me, user)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from !== '/login' ? from : '/today', { replace: true })
    },
  })
  const reset = useMutation({ mutationFn: authApi.requestPasswordReset, onSuccess: () => setMode('sent') })

  const emailBad = tried && !EMAIL_RE.test(email.trim())

  function submitLogin(e: FormEvent) {
    e.preventDefault()
    login.mutate({ email: email.trim(), password, remember })
  }

  function submitReset(e: FormEvent) {
    e.preventDefault()
    if (EMAIL_RE.test(email.trim())) reset.mutate(email.trim())
    else setTried(true)
  }

  const go = (m: Mode) => {
    setMode(m)
    setTried(false)
    login.reset()
  }

  return (
    <AuthLayout top={120}>
      {mode === 'login' && (
        <>
          <AuthTitle>Вход</AuthTitle>
          {login.isError && (
            <div role="alert" className="mt-5 rounded-md bg-danger-bg px-3 py-2.5 text-[13px] leading-normal text-danger">
              {login.error.message}
              {'status' in login.error && login.error.status === 401 && '. После 5 неудачных попыток вход будет временно заблокирован.'}
            </div>
          )}
          <form onSubmit={submitLogin} className="mt-6 flex flex-col gap-4" noValidate>
            <div>
              <Label htmlFor="l-email">Электронная почта</Label>
              <Input id="l-email" type="text" inputMode="email" placeholder="name@example.com" autoComplete="email" maxLength={254}
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <Label htmlFor="l-pw">Пароль</Label>
                <button type="button" className="ilink mb-1.5 text-xs text-tx2" onClick={() => go('forgot')}>Забыли пароль?</button>
              </div>
              <Input id="l-pw" type="password" placeholder="Ваш пароль" autoComplete="current-password" maxLength={64}
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-sbt">
              <input type="checkbox" className="chk sm" checked={remember} onChange={() => setRemember(!remember)} />
              Запомнить меня на этом устройстве
            </label>
            <Button type="submit" variant="primary" size="lg" className="mt-1" disabled={login.isPending}>
              {login.isPending ? 'Входим…' : 'Войти'}
            </Button>
          </form>
          <div className="mt-7 mb-4 h-px bg-line" />
          <p className="m-0 text-sm text-tx2">
            Нет аккаунта? <Link to="/register" className="ilink font-medium text-tx">Зарегистрироваться</Link>
          </p>
        </>
      )}

      {mode === 'forgot' && (
        <>
          <AuthTitle>Восстановление пароля</AuthTitle>
          <p className="mt-1.5 mb-0 text-sm leading-[1.6] text-tx2">
            Укажите почту, с которой вы регистрировались, — мы пришлём ссылку для создания нового пароля.
          </p>
          <form onSubmit={submitReset} className="mt-6 flex flex-col gap-4" noValidate>
            <div>
              <Label htmlFor="f-email">Электронная почта</Label>
              <Input id="f-email" type="text" inputMode="email" placeholder="name@example.com" autoComplete="email" maxLength={254}
                invalid={emailBad} value={email} onChange={(e) => { setEmail(e.target.value); setTried(false) }} />
              {emailBad && <FieldError>Введите адрес в формате name@example.com</FieldError>}
              {reset.isError && <FieldError>{reset.error.message}</FieldError>}
            </div>
            <Button type="submit" variant="primary" size="lg" disabled={reset.isPending}>Отправить ссылку</Button>
          </form>
          <button className="ilink mt-[18px] text-sm text-tx2" onClick={() => go('login')}>← Вернуться ко входу</button>
        </>
      )}

      {mode === 'sent' && (
        <>
          <MailBadge />
          <h1 className="mt-5 mb-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">Проверьте почту</h1>
          <p className="mt-2 mb-0 text-sm leading-[1.6] text-tx2">
            Если аккаунт с адресом <strong className="font-semibold text-tx">{email}</strong> существует, мы отправили на него
            ссылку для сброса пароля. Ссылка действует 1 час.
          </p>
          <Button size="lg" className="mt-6" onClick={() => go('login')}>Вернуться ко входу</Button>
        </>
      )}
    </AuthLayout>
  )
}
