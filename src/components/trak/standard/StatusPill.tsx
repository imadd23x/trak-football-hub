import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

/** TRAK-965, Mist (Pen page wuASz, set O3mUDA): one look for every status. The words are always pine, colour is only the
 *  mark. needs: waits on the coach (or, on a player's screen, the reader), the one bold tone; watch, risk, good: a 3 px
 *  bar in yellow, red or green; done: a green tick; fact: no mark, quieter words; band: the bar in the band's colour. */
export type Tone = 'needs' | 'watch' | 'risk' | 'done' | 'good' | 'fact' | 'band'

/** TRAK-968: a match or training state's Arc tone as its pill's. Shared, ready and published are done; what waits on the
 *  coach needs; anything else is a plain fact. */
export const mistTone = (tone: string): 'done' | 'needs' | 'fact' =>
  tone === 'success' ? 'done' : tone === 'attention' || tone === 'warning' ? 'needs' : 'fact'

const BAR: Partial<Record<Tone, string>> = { needs: 'bg-attention', watch: 'bg-attention', risk: 'bg-danger', good: 'bg-success' }

export function StatusPill({ tone, size = 'md', on = 'card', mark = true, color, className, children }: {
  tone: Tone
  /** md: 26 px, 14 px words (Pen's standard). sm: 22 px, 13 px (compact). */
  size?: 'sm' | 'md'
  /** What it sits on: a white card (mist fill) or the mist page (white fill). Over an event photo it turns to glass. */
  on?: 'card' | 'page'
  /** false drops the mark: No plan has none (Imad, 22 Dec). */
  mark?: boolean
  /** tone "band": the band's colour, from BANDS. */
  color?: string
  /** Where it sits in a layout, such as a list row's max-w-[40%]; never its look. */
  className?: string
  children: ReactNode
}) {
  const sm = size === 'sm'
  const tick = mark && tone === 'done'
  const bar = mark && (tone === 'band' ? !!color : !!BAR[tone])
  return <span data-status={tone} className={cn('inline-flex w-fit max-w-full shrink-0 items-center rounded-full border tracking-[-0.1px]',
    sm ? 'min-h-[22px] gap-[5px] py-0.5 pr-[9px] text-meta' : 'min-h-[26px] gap-1.5 py-[3px] pr-2.5 text-caption',
    bar || tick ? (sm ? 'pl-[7px]' : 'pl-2') : (sm ? 'pl-[9px]' : 'pl-2.5'),
    on === 'page' ? 'border-line bg-surface' : 'border-line/60 bg-ground',
    // TRAK-968: on a photo a dark glass, not Pen's 12% white: a long label (Greek "Χωρίς πλάνο") reached a bright part of
    // the photo at 3:1; the words need 4.5:1 there (coach-photo-cards-trak864).
    '[[data-event-photo]_&]:border-ink/20 [[data-event-photo]_&]:bg-ground/60',
    tone === 'fact' ? 'text-ink-2' : 'text-ink', tone === 'needs' ? 'font-semibold' : 'font-medium',
    'leading-[1.2]' /* after the size: cn drops a line height that comes before text-caption's own */, className)}>
    {bar && <span aria-hidden="true" data-mark="bar" className={cn('w-[3px] shrink-0 rounded-sm', sm ? 'h-[11px]' : 'h-3', BAR[tone])}
      style={tone === 'band' ? { background: color } : undefined} />}
    {tick && <Check aria-hidden="true" data-mark="tick" size={sm ? 12 : 13} strokeWidth={3} className="shrink-0 text-success" />}
    <span className="min-w-0">{children}</span>
  </span>
}
