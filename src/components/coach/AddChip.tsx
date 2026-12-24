import type { ButtonHTMLAttributes } from 'react'
import { Plus } from 'lucide-react'

/** A "+ words" chip that adds what it names: a season objective to the plan, or to a game's instructions. Its words
 *  wrap, so a long objective stays inside its card (TRAK-852: Arc's button keeps to one line, and "Την ξανακερδίζουμε
 *  μέσα σε 5 δευτερόλεπτα" ran off a phone). It wears the small secondary button's look. */
export function AddChip({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props}
    className="inline-flex min-h-[var(--control-height-sm,2.75rem)] max-w-full items-center gap-2 rounded-[var(--radius-control,0.75rem)] border border-line bg-surface px-3 py-2 text-left text-caption font-semibold text-ink transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:bg-raised disabled:text-ink-3">
    <Plus size={16} aria-hidden="true" className="shrink-0" />{children}
  </button>
}
