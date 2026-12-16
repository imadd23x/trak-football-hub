import type { ReactNode } from 'react'
import { PINE_EVENT_COLOR } from '@/lib/coach-events'

/* TRAK-864 (Pen, Imad 16 Dec): the next match's and the next training's card on a photo, as the player's next event
   (TRAK-729). Trak's own photo for the kind (public/events), darkened from the look's ground and kept dark in the day
   look (data-event-photo in index.css), so the words on it are white. Its heading is a chip with the kind's dot; then
   the day over the start in kit lettering, the name, a line of details; the status, the countdown and the action last.
   The photo sits behind the card and its height comes from the words, so nothing moves while it loads. */
const PHOTO = { match: 'stadium', training: 'training-ground' } as const
/** A word on the photo in a small dark pill: the heading and the status. */
export const PHOTO_CHIP = 'inline-flex min-h-8 items-center gap-1.5 rounded-full bg-ground/70 px-3 text-[13px] font-medium text-ink'

export function PhotoCard({ id, kind, heading, day, time, title, details, academy, status, children }: {
  id: string; kind: 'match' | 'training'; heading: string; day: string; time: string | null; title: string
  details?: string; academy?: string | null; status: ReactNode; children: ReactNode
}) {
  return (
    <section aria-labelledby={id} data-event-photo
      className="arc relative isolate flex min-h-[340px] min-w-0 flex-col justify-between gap-8 overflow-hidden rounded-2xl p-5 sm:p-6">
      <img src={`/events/${PHOTO[kind]}.jpg`} srcSet={`/events/${PHOTO[kind]}-phone.jpg 720w, /events/${PHOTO[kind]}.jpg 1280w`}
        sizes="(min-width: 1024px) 45rem, 100vw" alt="" aria-hidden="true" decoding="async"
        className="absolute inset-0 -z-10 size-full object-cover" />
      <h2 id={id} className={`${PHOTO_CHIP} relative z-10 w-fit`}>
        <span aria-hidden="true" className="size-2 rounded-full" style={{ background: PINE_EVENT_COLOR[kind] }} />{heading}
      </h2>
      <div className="relative z-10 grid min-w-0 justify-items-start gap-1">
        <p className="text-sm text-ink">{day}</p>
        <p className="font-kit text-[62px] leading-[0.9] text-ink">{time ?? '–'}</p>
        <p className="mt-1 break-words text-[22px] font-medium leading-tight text-ink">{title}</p>
        {details && <p className="text-sm text-ink">{details}</p>}
        {academy && <p className="text-xs text-ink">{academy}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">{status}</div>
        <div className="mt-3 flex flex-wrap items-center gap-3">{children}</div>
      </div>
    </section>
  )
}
