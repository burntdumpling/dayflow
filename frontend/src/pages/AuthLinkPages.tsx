import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { authApi } from '@/api'
import { AuthLayout, AuthTitle, MailBadge } from '@/components/layout/AuthLayout'
import { PasswordRules, passwordValid } from '@/components/shared/PasswordRules'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'

/** Страница из письма: подтверждение адреса почты. */
export function ConfirmEmailPage() {
  const token = useSearchParams()[0].get('token') ?? ''
  const confirm = useQuery({
    queryKey: ['confirm-email', token],
    queryFn: () => authApi.confirmEmail(token),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  })

  return (
    <AuthLayout top={120}>
      <MailBadge />
      {confirm.isSuccess ? (
        <>
          <h1 className="mt-5 mb-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">Почта подтверждена</h1>
          <p className="mt-2 mb-0 text-sm leading-[1.6] text-tx2">
            Адрес <strong className="font-semibold text-tx">{confirm.data.email}</strong> подтверждён.
          </p>
        </>
      ) : confirm.isError || !token ? (
        <>
          <h1 className="mt-5 mb-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">Ссылка не сработала</h1>
          <p className="mt-2 mb-0 text-sm leading-[1.6] text-tx2">
            {confirm.error?.message ?? 'В ссылке нет кода подтверждения'}. Запросите письмо ещё раз на странице регистрации.
          </p>
        </>
      ) : (
        <h1 className="mt-5 mb-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">Проверяем ссылку…</h1>
      )}
      <Button asChild variant="primary" size="lg" className="mt-6"><Link to="/login">Перейти ко входу</Link></Button>
    </AuthLayout>
  )
}

/** Страница из письма: задать новый пароль. */
export function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token') ?? ''
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [tried, setTried] = useState(false)
  const reset = useMutation({ mutationFn: () => authApi.resetPassword(token, pw) })

  const mismatch = (pw2.length > 0 && pw !== pw2) || (tried && pw !== pw2)
  const valid = passwordValid(pw) && pw === pw2

  function submit(e: FormEvent) {
    e.preventDefault()
    if (valid) reset.mutate()
    else setTried(true)
  }

  if (reset.isSuccess) {
    return (
      <AuthLayout top={120}>
        <AuthTitle>Пароль изменён</AuthTitle>
        <p className="mt-1.5 mb-0 text-sm leading-[1.6] text-tx2">Теперь можно войти с новым паролем. На других устройствах вход выполнен заново не будет.</p>
        <Button asChild variant="primary" size="lg" className="mt-6"><Link to="/login">Перейти ко входу</Link></Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout top={120}>
      <AuthTitle>Новый пароль</AuthTitle>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
        <div>
          <Label htmlFor="n-pw">Пароль</Label>
          <Input id="n-pw" type="password" placeholder="Не менее 8 символов" maxLength={64} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <PasswordRules password={pw} />
        </div>
        <div>
          <Label htmlFor="n-pw2">Повторите пароль</Label>
          <Input id="n-pw2" type="password" placeholder="Ещё раз тот же пароль" maxLength={64} autoComplete="new-password" invalid={mismatch}
            value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {mismatch && <FieldError>Пароли не совпадают</FieldError>}
        </div>
        {(reset.isError || !token) && <FieldError className="mt-0">{reset.error?.message ?? 'В ссылке нет кода для сброса пароля'}</FieldError>}
        <Button type="submit" variant="primary" size="lg" dim={!valid} disabled={reset.isPending || !token}>Сохранить пароль</Button>
      </form>
      <Link className="ilink mt-[18px] inline-block text-sm text-tx2" to="/login">← Вернуться ко входу</Link>
    </AuthLayout>
  )
}
