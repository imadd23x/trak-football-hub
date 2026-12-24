import type { ReactNode } from 'react'
import { canShareSheet } from '@/lib/share-event'
import { Button } from '@/components/arc/button/button'
import { NEXT_STEP_SIZE, NEXT_STEP_SMALL, NEXT_STEP_WIDTH } from '@/components/coach/next-step'

/** Imad's share icon (TRAK-168, 18 Oct): a box with an arrow out, drawn in the text colour. */
/** `tight` crops the drawing's margin, so it is as big as a lucide icon beside it (TRAK-275's button group). */
export function ShareIcon({ size = 16, tight = false }: { size?: number; tight?: boolean }) {
  return (
    <svg width={size} height={tight ? size : (size * 134) / 142} viewBox={tight ? '32 17 78 80' : '0 0 142 134'} fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M71 69V21m-12 12 12-12 12 12" />
        <path d="M56 47h-3a14 14 0 0 0-13.7 11.1l-4 19A14 14 0 0 0 49 94h44a14 14 0 0 0 13.7-16.9l-4-19A14 14 0 0 0 89 47h-3" />
      </g>
    </svg>
  )
}

/**
 * TRAK-168 (Imad, 18 Oct): Share opens the phone's share sheet with the message, so the
 * coach picks Viber or WhatsApp. Without one (a desktop browser) it's WhatsApp's link, as
 * before. Either way nothing is sent until the coach picks a chat. The message carries its
 * own event link, so only `text` is shared.
 */
export function ShareEventButton({ text, children, as = 'secondary', small = false, 'aria-label': label }: {
  text: string
  children?: ReactNode
  /** 'main': the pop-up's one main button (a cancelled event's). 'next-step' (TRAK-497): Home's week, sized as every next
   *  step. Otherwise one of the pop-up's other actions (TRAK-427). Without a share sheet it opens WhatsApp's link in a
   *  new tab on click, so it is a button, not a link. */
  as?: 'main' | 'secondary' | 'next-step'
  /** TRAK-561: a next step at Details' size (Home's week). */
  small?: boolean
  'aria-label'?: string
}) {
  const step = as === 'next-step'
  return (
    <Button variant={as === 'secondary' ? 'secondary' : 'primary'} size={step ? (small ? NEXT_STEP_SMALL : NEXT_STEP_SIZE) : undefined}
      className={step ? (small ? undefined : NEXT_STEP_WIDTH) : as === 'main' ? 'arc w-full' : undefined} aria-label={label}
      onClick={() => {
        // Closing the sheet without a chat rejects with AbortError; that's the coach's choice.
        if (canShareSheet()) navigator.share({ text }).catch(() => {})
        else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
      }}>
      {children}
    </Button>
  )
}
