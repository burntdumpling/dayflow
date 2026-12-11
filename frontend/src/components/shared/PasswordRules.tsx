import { cn } from '@/lib/utils'
import { Icon } from './Icon'

export function passwordRules(pw: string): [ok: boolean, text: string][] {
  return [
    [pw.length >= 8 && pw.length <= 64, 'От 8 до 64 символов'],
    [/[A-Za-zА-Яа-яЁё]/.test(pw), 'Хотя бы одна буква'],
    [/\d/.test(pw), 'Хотя бы одна цифра'],
  ]
}

export const passwordValid = (pw: string) => passwordRules(pw).every(([ok]) => ok)

export function PasswordRules({ password }: { password: string }) {
  return (
    <div className="mt-2 flex flex-col gap-[3px]">
      {passwordRules(password).map(([ok, text]) => (
        <div key={text} className={cn('flex items-center gap-1.5 text-xs', ok ? 'rule-ok' : 'rule')}>
          {ok ? <Icon name="check" size={12} style={{ strokeWidth: 2.2 }} /> : <Icon name="bullet" size={12} />}
          {text}
        </div>
      ))}
    </div>
  )
}
