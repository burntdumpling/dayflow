import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { authApi, session } from '@/api'
import { qk } from '@/hooks/queries'
import { AuthLayout, AuthTitle, MailBadge } from '@/components/layout/AuthLayout'
import { Icon } from '@/components/shared/Icon'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { EMAIL_RE } from '@/lib/text'
import { cn } from '@/lib/utils'

export function RegisterPage() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [eye, setEye] = useState(false)
  const [tried, setTried] = useState(false)
  const [emailBlur, setEmailBlur] = useState(false)
  const [sent, setSent] = useState(false)

  const navigate = useNavigate()
  const qc = useQueryClient()
  const register = useMutation({
    mutationFn: authApi.register,
    onSuccess: ({token, user}) => {
      if (!token || !user) return setSent(true)
      session.setToken(token, false)
      qc.clear()
      qc.setQueryData(qk.me, user)
      navigate('/today', {replace: true})
    },
  })
  const resend = useMutation({ mutationFn: authApi.resendConfirmation })

  const emailOk = EMAIL_RE.test(email.trim())
  const rules: [boolean, string][] = [
    [pw.length >= 8 && pw.length <= 64, 'От 8 до 64 символов'],
    [/[A-Za-zА-Яа-яЁё]/.test(pw), 'Хотя бы одна буква'],
    [/\d/.test(pw), 'Хотя бы одна цифра'],
  ]
  const match = pw2.length > 0 && pw === pw2
  const valid = emailOk && rules.every(([ok]) => ok) && match
  const emailBad = !emailOk && (tried || (emailBlur && email.length > 0))
  const mismatch = (pw2.length > 0 && pw !== pw2) || (tried && !match)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (valid) register.mutate({ email: email.trim(), password: pw })
    else setTried(true)
  }

  return (
    <AuthLayout top={96}>
      {!sent ? (
        <>
          <AuthTitle>Создайте аккаунт</AuthTitle>
          <form onSubmit={submit} className="mt-7 flex flex-col gap-4" noValidate>
            <div>
              <Label htmlFor="r-email">Электронная почта</Label>
              <Input id="r-email" type="email" placeholder="name@example.com" maxLength={254} autoComplete="email" invalid={emailBad}
                value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setEmailBlur(true)} />
              {emailBad && <FieldError>Введите адрес в формате name@example.com</FieldError>}
            </div>
            <div>
              <Label htmlFor="r-pw">Пароль</Label>
              <div className="relative">
                <Input id="r-pw" type={eye ? 'text' : 'password'} className="pr-10" placeholder="Не менее 8 символов" maxLength={64}
                  autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
                <button type="button" className="hbtn absolute top-1.5 right-1.5 w-6" aria-label={eye ? 'Скрыть пароль' : 'Показать пароль'} onClick={() => setEye(!eye)}>
                  <Icon name="eye" size={15} />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-[3px]">
                {rules.map(([ok, text]) => (
                  <div key={text} className={cn('flex items-center gap-1.5 text-xs', ok ? 'rule-ok' : 'rule')}>
                    {ok ? <Icon name="check" size={12} style={{ strokeWidth: 2.2 }} /> : <Icon name="bullet" size={12} />}
                    {text}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="r-pw2">Повторите пароль</Label>
              <Input id="r-pw2" type={eye ? 'text' : 'password'} placeholder="Ещё раз тот же пароль" maxLength={64} autoComplete="new-password"
                invalid={mismatch} value={pw2} onChange={(e) => setPw2(e.target.value)} />
              {mismatch && <FieldError>Пароли не совпадают</FieldError>}
            </div>
            {register.isError && <FieldError className="mt-0">{register.error.message}</FieldError>}
            <Button type="submit" variant="primary" size="lg" className="mt-1" dim={!valid} disabled={!valid || register.isPending}>
              Зарегистрироваться
            </Button>
          </form>
          <p className="mt-4 mb-0 text-xs leading-normal text-tx2">
            Нажимая «Зарегистрироваться», вы принимаете <a className="ilink" href="#r-email">условия использования</a> и{' '}
            <a className="ilink" href="#r-email">политику конфиденциальности</a>.
          </p>
          <div className="mt-6 mb-4 h-px bg-line" />
          <p className="m-0 text-sm text-tx2">
            Уже есть аккаунт? <Link to="/login" className="ilink font-medium text-tx">Войти</Link>
          </p>
        </>
      ) : (
        <>
          <MailBadge />
          <h1 className="mt-5 mb-0 text-2xl leading-[1.3] font-bold tracking-[-0.01em]">Подтвердите почту</h1>
          <p className="mt-2 mb-0 text-sm leading-[1.6] text-tx2">
            Мы отправили письмо со ссылкой для подтверждения на <strong className="font-semibold text-tx">{email}</strong>. Ссылка
            действует 24 часа.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button asChild variant="primary" size="lg"><Link to="/login">Перейти ко входу</Link></Button>
            <Button size="lg" onClick={() => resend.mutate(email.trim())} disabled={resend.isPending}>
              {resend.isSuccess ? 'Письмо отправлено повторно' : 'Отправить письмо ещё раз'}
            </Button>
          </div>
          <button className="ilink mt-4 text-[13px] text-tx2" onClick={() => { setSent(false); resend.reset() }}>Изменить адрес</button>
        </>
      )}
    </AuthLayout>
  )
}
