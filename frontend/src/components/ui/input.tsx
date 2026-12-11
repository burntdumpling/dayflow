import type { InputHTMLAttributes, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface Invalid {
  invalid?: boolean
}

export function Input({ className, invalid, ref, ...props }: InputHTMLAttributes<HTMLInputElement> & Invalid & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={cn('field', invalid && 'bad', className)} aria-invalid={invalid || undefined} {...props} />
}

export function Textarea({ className, invalid, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Invalid) {
  return <textarea className={cn('field', invalid && 'bad', className)} {...props} />
}

/** Нативный select в двух видах прототипа: `field` (рамка) и `plain` (текстовый). */
export function Select({
  className, plain, ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { plain?: boolean }) {
  return <select className={cn(plain ? 'psel' : 'field', className)} {...props} />
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('lbl', className)} {...props} />
}

export function FieldError({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div role="alert" className={cn('mt-1.5 text-xs text-danger', className)}>{children}</div>
}
