import type { ComponentProps } from 'react'
import { Check, type LucideIcon } from 'lucide-react'

const CHOICE = 'relative cursor-pointer border border-line bg-surface font-semibold text-ink hover:border-line-strong motion-safe:transition '
  + 'has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-inset has-[:checked]:ring-brand '
  + 'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:disabled]:hover:border-line '
  + 'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary'

/** One of the choices on joining, a real tick box or radio button: a tile with its picture, or without one a pill. */
export function Choice({ icon: Icon, children, ...input }: Omit<ComponentProps<'input'>, 'className' | 'children'> & { icon?: LucideIcon; children: string }) {
  return <label className={Icon ? `${CHOICE} grid min-h-[84px] content-between gap-3 rounded-2xl p-3 text-body leading-tight`
    : `${CHOICE} inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-caption`}>
    <input {...input} className="sr-only" />
    {Icon && <Icon size={22} strokeWidth={1.8} aria-hidden="true" />}
    <span className="text-balance">{children}</span>
    {input.checked && <Check size={16} strokeWidth={3} aria-hidden="true" className={Icon ? 'absolute right-3 top-3' : undefined} />}
  </label>
}
