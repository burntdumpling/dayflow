import type { ButtonHTMLAttributes, Ref } from 'react'
import { Slot } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border text-sm font-medium transition-colors duration-100 disabled:pointer-events-none disabled:opacity-55',
  {
    variants: {
      variant: {
        default: 'border-line bg-bg text-tx hover:bg-hover',
        ghost: 'border-transparent bg-transparent text-sbt hover:bg-hover hover:text-tx',
        primary: 'border-accent bg-accent text-white hover:border-accent-h hover:bg-accent-h',
        danger: 'border-transparent bg-transparent text-danger hover:bg-danger-bg',
        solidDanger: 'border-danger bg-danger text-white hover:opacity-90',
      },
      size: {
        default: 'h-8 px-3',
        md: 'h-9 px-3',
        sm: 'h-7 px-2.5 text-[13px]',
        xs: 'h-[26px] px-2 text-[13px]',
        lg: 'h-[38px] w-full px-3',
        icon: 'h-8 w-8 p-0',
        iconSm: 'h-7 w-7 p-0',
      },
      active: { true: 'bg-active text-tx', false: '' },
      dim: { true: 'opacity-55', false: '' },
    },
    defaultVariants: { variant: 'default', size: 'default', active: false, dim: false },
  },
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean
  ref?: Ref<HTMLButtonElement>
}

function Button({ className, variant, size, active, dim, asChild = false, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      className={cn(buttonVariants({ variant, size, active, dim }), className)}
      {...(asChild ? {} : { type: type ?? 'button' })}
      {...props}
    />
  )
}

export { Button, buttonVariants }
