import type { CSSProperties, ReactNode } from 'react'
import { PREVIEW_PHONE } from '@/lib/fixed-colours'

/** A phone's corner, not a card's. */
const PHONE = { borderColor: PREVIEW_PHONE.case, '--phone-corner': '38px' } as CSSProperties

/** TRAK-1050: the welcome to a squad takes the whole screen. On a phone, the top of a phone on pine, over the panel with the
 *  words and the buttons; on a laptop the whole phone, with them beside it. `phone`: what is on that phone's screen. It has
 *  its size before anything is on it, so nothing moves when that arrives. `top`: a row above it all, for the language at
 *  sign-up (TRAK-1052); on a short phone the drawn one gives up the room for it. */
export function WelcomeShell({ top, phone, children }: { top?: ReactNode; phone?: ReactNode; children: ReactNode }) {
  return <div className="absolute inset-0 flex flex-col overflow-y-auto bg-pitch pt-[env(safe-area-inset-top,0px)] laptop:flex-row laptop:items-center laptop:justify-center laptop:gap-16 laptop:bg-ground laptop:px-8">
    {top && <div className="flex flex-none justify-end px-5 pt-2 laptop:absolute laptop:right-8 laptop:top-6 laptop:p-0">{top}</div>}
    <div className={`relative flex-1 ${top ? 'min-h-[172px]' : 'min-h-[200px]'} overflow-hidden laptop:min-h-0 laptop:flex-none`}>
      <div className="absolute bottom-3.5 left-1/2 top-4 w-[min(calc(100vw-56px),356px)] -translate-x-1/2 overflow-hidden rounded-t-[var(--phone-corner)] border-[6px] border-b-0 bg-ground laptop:static laptop:aspect-[9/18.5] laptop:w-[clamp(240px,38dvh,356px)] laptop:translate-x-0 laptop:rounded-[var(--phone-corner)] laptop:border-b-[6px]"
        style={PHONE}>
        <div className="relative size-full">{phone}</div>
      </div>
    </div>
    <div className="relative -mt-4 flex-none rounded-t-2xl bg-surface pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-6 laptop:mt-0 laptop:w-[400px] laptop:bg-transparent laptop:p-0">
      <div className="mx-auto w-full max-w-[680px] px-5 laptop:px-0">{children}</div>
    </div>
  </div>
}
