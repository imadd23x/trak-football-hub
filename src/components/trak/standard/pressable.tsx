import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/* TRAK-985: the four buttons a screen may use beside Arc's Button (main, outlined, plain, delete). Each is a real
   button that never submits a form by accident and shows keyboard focus. It fades a little under the finger by the rule
   every link and choice has (src/index.css, TRAK-991). `className` places it, and draws what a row or tile holds. */
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'>

const BASE = 'motion-safe:transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
const OFF = 'disabled:cursor-not-allowed disabled:opacity-50'

const ICON = {
  plain: 'text-ink-2 hover:bg-raised hover:text-ink',
  outlined: 'border border-line bg-surface text-ink-2 hover:bg-raised hover:text-ink',
  /** On a pine bar. */
  onBrand: 'text-on-brand hover:bg-on-brand/10 focus-visible:ring-on-brand',
  onBrandFilled: 'bg-on-brand/[.12] text-on-brand hover:bg-on-brand/20 focus-visible:ring-on-brand',
}

/** The plain icon button's look, for an icon that is a link. */
export const ICON_BUTTON = cn('grid size-11 flex-none place-items-center rounded-full', BASE, ICON.plain)

/** A round button with only an icon. `label` is its name for a screen reader. */
export const IconButton = forwardRef<HTMLButtonElement, Props & { label: string; kind?: keyof typeof ICON }>(
  function IconButton({ label, kind = 'plain', className, ...props }, ref) {
    return <button ref={ref} type="button" aria-label={label} {...props}
      className={cn('grid size-11 flex-none place-items-center rounded-full', BASE, OFF, ICON[kind], className)} />
  })

/** A whole row, tile, face or swatch that opens a page or is chosen. It draws nothing itself. `label` names it when its
 *  own words don't. A tile that is off draws that itself: a chosen answer is off but stays bright. */
export const RowButton = forwardRef<HTMLButtonElement, Props & { label?: string }>(
  function RowButton({ label, className, ...props }, ref) {
    return <button ref={ref} type="button" aria-label={label} {...props} className={cn(BASE, className)} />
  })

/** A small pill that filters, switches something on, or adds it. Leave `on` out when it doesn't switch. */
export const Chip = forwardRef<HTMLButtonElement, Props & { on?: boolean; label?: string }>(
  function Chip({ on, label, className, ...props }, ref) {
    return <button ref={ref} type="button" aria-pressed={on} aria-label={label} {...props}
      className={cn('min-h-10 rounded-full border px-3.5 text-caption', BASE, OFF,
        on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:border-line-strong', className)} />
  })

/** Words that act: "Show all", "Try again" in a sentence. */
export const TextButton = forwardRef<HTMLButtonElement, Props & { label?: string }>(
  function TextButton({ label, className, ...props }, ref) {
    return <button ref={ref} type="button" aria-label={label} {...props}
      className={cn('rounded font-medium text-brand underline-offset-4 hover:underline', BASE, OFF, className)} />
  })
