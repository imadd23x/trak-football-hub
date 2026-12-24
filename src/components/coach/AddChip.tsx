import type { ComponentProps } from 'react'
import { Plus } from 'lucide-react'
import { Chip } from '@/components/trak/standard'

/** A "+ words" chip that adds what it names: a season objective to the plan, or to a game's instructions. Its words
 *  wrap, so a long objective stays inside its card (TRAK-852: Arc's button keeps to one line, and "Την ξανακερδίζουμε
 *  μέσα σε 5 δευτερόλεπτα" ran off a phone). It wears the small secondary button's look. */
export function AddChip({ children, ...props }: Omit<ComponentProps<typeof Chip>, 'on' | 'className'>) {
  return <Chip {...props} className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-[22px] py-2 text-left font-semibold">
    <Plus size={16} aria-hidden="true" className="shrink-0" />{children}
  </Chip>
}
