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
   Imad, 22 Dec: still "way too zoomed in": a 1104 × 340 laptop card showed a third of the stadium, and a phone's square
   half the training ground. Now the photo is never cut to the card's shape. On a phone it sits across the top in its
   own shape and fades into the ground. From 640 px it fills the right 62% of the card (at most 640 px wide), fading in
   from the left behind the words, so a 16:9 photo shows almost whole and the stadium about half its height.
   Imad, 22 Dec, again: still too zoomed in, and too dark to make out (a 1440 × 340 card showed a dim band of the stand's
   roof). From 640 px the photo is now whole: the card's height, its own width, on the right, fading in from the left.
   Only a card too narrow for it (a small tablet) trims its sides, as it never takes more than 60% of the card. The shade
   over it is light there (index.css), deep only at the bottom under the countdown. */
const PHOTO = { match: 'stadium', training: 'training-ground' } as const

export function PhotoCard({ id, kind, href, heading, day, time, title, details, academy, status, startsAt, countdownLabel, onStart, children }: {
  id: string; kind: 'match' | 'training'; href: string; heading: string; day: string; time: string | null; title: string
  details?: string; academy?: string | null; status: ReactNode; startsAt: string; countdownLabel: string; onStart: () => void; children: ReactNode
}) {
  const { i18n } = useTranslation()
  return (
    <section aria-labelledby={id} data-event-photo
      className="arc relative isolate flex min-h-[340px] bg-ground min-w-0 flex-col gap-8 overflow-hidden rounded-2xl p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_40px_rgb(15_46_36/0.25)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-6">
      <img src={`/events/${PHOTO[kind]}.jpg`} srcSet={`/events/${PHOTO[kind]}-phone.jpg 720w, /events/${PHOTO[kind]}.jpg 1280w`}
        sizes="(min-width: 1024px) 75vw, 100vw" alt="" aria-hidden="true" decoding="async"
        className="absolute inset-x-0 top-0 -z-10 w-full object-cover [mask-image:linear-gradient(to_bottom,#000_70%,transparent)] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-full sm:w-auto sm:max-w-[60%] sm:[mask-image:linear-gradient(to_right,transparent,#000_35%)]" />
      <h2 id={id} className="sr-only">{heading}</h2>
      <div className="z-10 grid min-w-0 justify-items-start gap-1">
        <p className="text-sm text-ink">{day}</p>
        <p className="font-kit text-[62px] leading-[0.9] text-ink">{time ?? '–'}</p>
        <Link to={href} className="mt-1 break-words text-[22px] font-medium leading-tight text-ink after:absolute after:inset-0 after:content-['']">{title}</Link>
        {details && <p className="text-sm text-ink">{details}</p>}
        {academy && <p className="text-xs text-ink">{academy}</p>}
      </div>
      <div className="pointer-events-none z-10 mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">{children}<span className="pointer-events-none">{status}</span></div>
        {Date.parse(startsAt) > Date.now() && <div className="ml-auto grid w-[min(100%,360px)] justify-items-end gap-2">
          <p aria-hidden="true" className="text-[13px] font-medium text-ink-2">{countdownLabel}</p>
          <Countdown className="w-full !justify-end" target={startsAt} label={countdownLabel} completeLabel={null}
            locale={i18n.language} onComplete={onStart} />
        </div>}
      </div>
    </section>
  )
}
