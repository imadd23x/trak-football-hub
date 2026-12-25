import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from '@/lib/i18n'
import { Countdown } from '@/components/arc/countdown/countdown'

/* TRAK-864 (Pen, Imad 16 Dec): the next match's and the next training's card on a photo, as the player's next event
   (TRAK-729). Trak's own photo for the kind (public/events), darkened from the look's ground and kept dark in the day
   look (data-event-photo in index.css), so the words on it are white. Its heading ("Next match") is for screen readers
   only (TRAK-955, avoid list: no chip with a dot on the photo); then the day over the start in kit lettering, the name,
   a line of details; the action and the status last.
   The photo sits behind the card and its height comes from the words, so nothing moves while it loads.
   TRAK-874 (Imad, 17 Dec): a click anywhere on the card opens the match or the training: the name is the one link,
   stretched over the card, and the buttons sit above it, so nothing nests. The card's three parts are lifted over the
   photo's gradient (its ::after) with z-index alone: as flex items they need no position, so the link's stretch still
   reaches the card's edges. The status shows once, beside the action.
   Until it starts, Arc's large countdown sits bottom right in white; where the row is too narrow it goes under the
   buttons, still on the right.
   TRAK-933 (Imad, 19 Dec): that made a phone's card taller (about 350 to 420 px), so the photo, filling it, was blown up.
   The photo is now at most a square at the top (the card's old shape on a phone), fading into the card's ground under the
   countdown; a card wider than it is tall (a laptop) is filled as before.
   Imad, 22 Dec, twice: "way too zoomed in"; then, 23 Dec, the whole photo on the right left the card's left side empty.
   His rule: on every screen the photo fills the card, zoomed no more than that needs (object-fit: cover), nothing empty.
   Cover trims the sides of a card taller than the photo (a phone) and the top and bottom of a wider one (a laptop):
   object-position keeps the stand's seats and the training's mannequins and cones in view. The shade (index.css)
   darkens the left behind the words and the bottom under the countdown. */
const PHOTO = { match: 'stadium', training: 'training-ground' } as const
// Which band of the photo a wide card keeps: the stadium's seats over the pitch, the training's mannequins and cones.
const BAND = { match: 'object-[center_55%]', training: 'object-[center_30%]' } as const

export function PhotoCard({ id, kind, href, heading, day, time, title, details, academy, status, startsAt, countdownLabel, onStart, children }: {
  id: string; kind: 'match' | 'training'; href: string; heading: string; day: string; time: string | null; title: string
  details?: string; academy?: string | null; status: ReactNode; startsAt: string; countdownLabel: string; onStart: () => void; children: ReactNode
}) {
  const { i18n } = useTranslation()
  return (
    <section aria-labelledby={id} data-event-photo data-press=""
      className="arc relative isolate flex min-h-[340px] bg-ground min-w-0 flex-col gap-8 overflow-hidden rounded-2xl p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_40px_rgb(15_46_36/0.25)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6">
      <img src={`/events/${PHOTO[kind]}.jpg`} srcSet={`/events/${PHOTO[kind]}-phone.jpg 720w, /events/${PHOTO[kind]}.jpg 1280w`}
        sizes="(min-width: 1024px) 75vw, 100vw" alt="" aria-hidden="true" decoding="async"
        className={`absolute inset-0 -z-10 size-full object-cover ${BAND[kind]}`} />
      <h2 id={id} className="sr-only">{heading}</h2>
      <div className="z-10 grid min-w-0 justify-items-start gap-1">
        <p className="text-caption text-ink">{day}</p>
        <p className="font-kit kit-hero leading-[0.9] text-ink">{time ?? '–'}</p>
        <Link to={href} data-cover="" className="mt-1 break-words text-card font-medium leading-tight text-ink after:absolute after:inset-0 after:content-['']">{title}</Link>
        {details && <p className="text-caption text-ink">{details}</p>}
        {academy && <p className="text-note text-ink">{academy}</p>}
      </div>
      <div className="pointer-events-none z-10 mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">{children}<span className="pointer-events-none">{status}</span></div>
        {Date.parse(startsAt) > Date.now() && <div className="ml-auto grid w-[min(100%,360px)] justify-items-end gap-2">
          <p aria-hidden="true" className="text-meta font-medium text-ink-2">{countdownLabel}</p>
          <Countdown className="w-full !justify-end" target={startsAt} label={countdownLabel} completeLabel={null}
            locale={i18n.language} onComplete={onStart} />
        </div>}
      </div>
    </section>
  )
}
