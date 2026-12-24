import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ICON_BUTTON, IconButton } from '@/components/trak/standard'

/* TRAK-455 (11 Nov walk-through): a rule for the whole app. Edit is a pencil, never the word; removing a part of a
   training is a bin, not an × (an × reads as "close"). Each says its full name to a screen reader and as a tooltip
   ("Edit warm-up", "Remove warm-up"), and its tap area is 44 px. */

type Props = { label: string; className?: string; disabled?: boolean; haspopup?: boolean }

/** A pencil. `to` makes it a link (a page), else `onClick` (a sheet, a step). TRAK-565: as a button it takes a ref and
 *  further props, so a menu can open from it (Radix's trigger, asChild, sets its own handlers and state on it). */
export const EditIcon = forwardRef<HTMLButtonElement, Props & { to?: string; onClick?: () => void } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'className' | 'disabled'>>(
  function EditIcon({ label, to, onClick, className, disabled, haspopup, ...rest }, ref) {
    const look = cn('inline-grid text-brand hover:text-brand', className)
    const icon = <Pencil aria-hidden size={18} strokeWidth={1.75} />
    return to
      ? <Link to={to} aria-label={label} title={label} className={cn(ICON_BUTTON, look)}>{icon}</Link>
      : <IconButton ref={ref} label={label} title={label} onClick={onClick} disabled={disabled} aria-haspopup={haspopup ? 'dialog' : undefined} {...rest} className={look}>{icon}</IconButton>
  })

/** A bin that removes something at once (an Undo, where there is one, puts it back). */
export function RemoveIcon({ label, onClick, className, disabled }: Props & { onClick: () => void }) {
  return <IconButton label={label} title={label} onClick={onClick} disabled={disabled}
    className={cn('inline-grid hover:text-danger', className)}>
    <Trash2 aria-hidden size={18} strokeWidth={1.75} />
  </IconButton>
}

/** An arrow that moves something one place earlier or later in a list. */
export function MoveIcon({ label, direction, onClick, className, disabled }: Props & { direction: 'earlier' | 'later'; onClick: () => void }) {
  const Arrow = direction === 'earlier' ? ChevronLeft : ChevronRight
  return <IconButton label={label} title={label} onClick={onClick} disabled={disabled}
    className={cn('inline-grid', className)}>
    <Arrow aria-hidden size={18} strokeWidth={1.75} />
  </IconButton>
}
