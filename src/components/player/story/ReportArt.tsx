import { useId, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { ChapterKey } from '@/lib/report-chapters'
import { Jersey, useSqueeze } from '@/components/player/Jersey'
import { useFit } from '@/components/player/use-fit'
import board from '@/components/player/art/clipboard.webp'

/* TRAK-1109 (Report look 2/11, index TRAK-1107): the report mockup's drawn pieces
   (docs/design-system/mockups/player-report/art.tsx), coloured only with the report tokens (TRAK-1108), so they are
   the same in every player look. The mockup's few colours outside the palette take the nearest report colour: the
   stickers their chapter's canvas or report-orange, an opponent's crest report-iris-mark. All decoration, hidden from
   screen readers: the words beside each piece say what it shows. The chapters place them (TRAK-1110 on). */

const STICKERS: Record<ChapterKey, ReactNode> = {
  overview: <g transform="rotate(-16 32 32)">
    <circle cx="32" cy="32" r="24" className="fill-report-paper" />
    <path className="fill-report-ink" d="m32 20 12 9-5 13H25l-5-13zM24 10l8 4 8-4m14 12-4 9 5 5M45 51l-1-6-8 10M19 51l1-6 8 10M10 22l4 9-5 5" />
    <path d="M32 21v-7m11 15 7 2m-11 9 5 5m-18-5-6 5m1-16-7 2" />
    <path strokeWidth="3.4" className="stroke-report-orange" d="M20 7c-5 1-11 7-13 11m50 26-5 7" />
  </g>,
  progress: <g>
    <path className="fill-report-mint" d="M8 53V40h11v13zm18 0V29h11v24zm18 0V18h11v35z" />
    <path className="fill-report-orange" d="M4 29 24 9l6 6L48 4l-2 12-5-3-12 10-6-6L9 34Z" />
    <path d="M5 54h54" />
  </g>,
  matchdays: <g transform="rotate(-19 32 32)">
    <path className="fill-report-sky" d="M5 14h54v13c-7 0-7 10 0 10v13H5V37c7 0 7-10 0-10z" />
    <path d="M41 16v32" strokeDasharray="3 5" />
    <path className="fill-report-paper" d="m25 21 3 7 8 1-6 6 1 8-6-4-7 4 2-8-6-6 8-1z" />
    <path d="M48 21v4m0 14v4" />
  </g>,
  training: <g transform="rotate(9 32 32)">
    <path className="fill-report-orange" d="m7 46 14-6h23l13 6v7l-25 5-25-5z" />
    <path className="fill-report-orange" d="M17 45 28 9q4-3 8 0l11 36q-14 6-30 0z" />
    <path className="fill-report-paper" d="M25 19q7 3 14 0l3 9q-10 4-20 0zM20 36q12 4 24 0l2 5q-14 5-28 0z" />
    <path d="M8 46q21 11 48 1M11 21v-8m-4 4h8M48 10l4-5m-2 12 7-1" />
  </g>,
  coach: <g transform="rotate(-12 32 32)">
    <path className="fill-report-iris" d="M33 8C14 8 7 17 7 30q0 12 12 17l-3 10 14-7c16 1 27-7 27-21S47 8 33 8z" />
    <path className="fill-report-ink" d="M19 22h9v9l-6 6-2-2 3-5h-4zm15 0h9v9l-6 6-2-2 3-5h-4z" />
  </g>,
  next: <g>
    <path strokeWidth="3.5" d="M4 56q22-8 43 1M22 53 15 8" />
    <path className="fill-report-lime" d="M16 12C27 2 43 22 55 10l-2 22C38 43 31 24 19 33z" />
    <path strokeWidth="1" className="fill-report-ink" d="m20 12 9-1 1 10-9 1zm10 10 10 2v9l-9-3zm10-7 10 1v9l-10-1z" />
    <circle cx="15" cy="7" r="3" className="fill-report-orange" />
  </g>,
}

/** A chapter's sticker, as in the chapter strip: a ball, a chart, a ticket, a cone, a speech bubble, a flag. */
export function ChapterSticker({ chapter, className }: { chapter: ChapterKey; className?: string }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-sticker={chapter} fill="none" strokeWidth="2.6"
    strokeLinecap="round" strokeLinejoin="round" className={cn('h-auto w-10 shrink-0 stroke-report-ink', className)}>
    {STICKERS[chapter]}
  </svg>
}

type PosterProps = ({ coach?: false; name: string; shirt?: number | null } | { coach: true }) & { className?: string }

/** The player's jersey on a lime circle, with pitch lines, halftone dots, stars, crosses and a dashed arrow (Overview,
 *  the Full report's head); with `coach`, the clipboard on a cream circle (the Coach's note). It fills its parent. The
 *  print behind is larger on a phone and settles from a 740 px story, the story's container (as kit-headline). */
export function ReportPoster(props: PosterProps) {
  const dots = `${useId().replace(/[^\w-]/g, '')}-dots`
  const coach = props.coach === true
  return <div aria-hidden="true" data-poster={coach ? 'coach' : 'jersey'}
    className={cn('pointer-events-none relative grid select-none place-items-center', props.className)}>
    <svg viewBox="0 0 600 600" overflow="visible" className={cn('absolute inset-0 h-full w-full', coach
      ? 'scale-110 text-report-ink [@container(min-width:740px)]:rotate-[8deg] [@container(min-width:740px)]:scale-100'
      : '-rotate-[5deg] scale-[1.29] text-report-paper [@container(min-width:740px)]:rotate-0 [@container(min-width:740px)]:scale-110')}>
      <defs>
        <pattern id={dots} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
          <circle cx="3" cy="3" r="2.1" fill="currentColor" />
        </pattern>
      </defs>
      <g stroke="currentColor" strokeWidth="2.4" opacity=".18" fill="none" transform="rotate(-25 300 300)">
        <path d="M-72 300h1012M315-150v970M-55 150v300h135V150zM-55 240v120H5V240z" />
        <circle cx="315" cy="300" r="118" /><circle cx="315" cy="300" r="5" fill="currentColor" />
      </g>
      <path d="m80 635 510-750h65L170 653zm125-12 471-714h60L250 621Z" opacity=".15" className={coach ? 'fill-report-iris-mark' : 'fill-report-mint'} />
      <circle cx="304" cy="301" r="219" className={coach ? 'fill-report-paper' : 'fill-report-lime'} />
      <path d="M32 368a254 250 0 0 1 364-275L269 234zm272 244a254 250 0 0 0 272-280z" fill={`url(#${dots})`} opacity=".43" />
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M43 472Q11 340 76 278T292 178Q474 96 522 154T485 346" strokeDasharray="10 14" />
        <path d="m25 456 19 21 9-32M93 101l31 32m-1-34-30 37M513 426l24 27m3-28-32 28" />
        <path d="M425 104q-10-23 10-26t14 16q-4 15-22 10M20 317q244-79 365-268" strokeWidth="3" opacity=".65" />
      </g>
      <path fill="currentColor" d="m152 41 4 14 14 5-14 3-4 15-4-15-14-4 14-4zM551 237l5 18 18 4-18 5-5 20-5-20-20-5 20-4z" />
    </svg>
    {props.coach
      ? <img src={board} alt="" draggable={false} className="absolute left-[12%] top-[7%] h-[88%] w-[79%] rotate-6 object-contain drop-shadow-[5px_9px_0_rgb(var(--t-report-iris-mark)/0.25)] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 motion-safe:duration-700" />
      : <Jersey name={props.name} shirt={props.shirt} className="absolute left-[6%] top-[6%] h-[88%] w-[88%] drop-shadow-[0_8px_0_rgb(var(--t-report-deep)/0.35)]" />}
  </div>
}

/** TRAK-1110: Trak's mark at the start of the reader's masthead, the mockup's: three orange bars and TRAK, slanted. */
export function ReportMark({ label }: { label: string }) {
  return <span role="img" aria-label={label} data-report-mark=""
    className="flex flex-none -skew-x-[9deg] select-none items-center gap-1 text-card font-extrabold leading-none tracking-[-.065em] text-report-ink laptop:text-title">
    <svg viewBox="0 0 36 30" aria-hidden="true" focusable="false" className="w-[21px] [@media(max-width:379px)]:w-[18px] laptop:w-[30px]">
      <path className="fill-report-orange" d="M0 2h35l-4 7H0zm8 10h20l-4 7H8zm8 10h6l-4 7h-2z" />
    </svg>
    <span aria-hidden="true">TRAK</span>
  </span>
}

/** The orange stroke under the player's first name on Overview. Put it inside the name's `relative` span. */
export function Scribble({ className }: { className?: string }) {
  return <svg viewBox="0 0 315 26" preserveAspectRatio="none" aria-hidden="true" focusable="false" data-scribble=""
    className={cn('pointer-events-none absolute -bottom-[15%] -left-[3%] h-[19%] w-[114%] -rotate-2 text-report-orange', className)}>
    <path fill="currentColor" d="M3 18Q142-5 306 5L267 8l46 2Q155 9 13 26l20-6-31 3 8-4zM87 21Q174 8 255 13Z" />
  </svg>
}

/** Each chapter's accent: its kicker mark's colour. */
export const KICKER_ACCENT: Record<ChapterKey, string> = {
  overview: 'text-report-orange', progress: 'text-report-ink', matchdays: 'text-report-ink',
  training: 'text-report-peach-mark', coach: 'text-report-iris-mark', next: 'text-report-ink',
}

/** The three slanted bars before a chapter's kicker (its date line), in the chapter's accent. */
export function KickerMark({ chapter, className }: { chapter: ChapterKey; className?: string }) {
  return <svg viewBox="0 0 27 16" aria-hidden="true" focusable="false" data-kicker-mark=""
    className={cn('h-4 w-auto shrink-0', KICKER_ACCENT[chapter], className)}>
    <path fill="currentColor" d="M5.8 0h5L5 16H0zm8 0h5L13 16H8zm8 0h5L21 16h-5z" />
  </svg>
}

/** A chapter's kicker, as the mockup sets it: the mark, then small bold capitals (TRAK-1112: Overview's period,
 *  Progress's "How you're growing"), a little larger from 740 px of story. */
export function ChapterKicker({ chapter, id, children }: { chapter: ChapterKey; id?: string; children: ReactNode }) {
  return <p id={id} className="m-0 flex items-center gap-2.5 text-note font-semibold uppercase leading-tight tracking-[.085em] [@container(min-width:740px)]:gap-[13px] [@container(min-width:740px)]:text-meta [@container(min-width:740px)]:tracking-[.115em]">
    <KickerMark chapter={chapter} className="h-[13px] [@container(min-width:740px)]:h-4" />
    {children}
  </p>
}

/** A chapter's capital headline (TRAK-1112 Progress, TRAK-1113 Matchdays): TRAK-1089's fit shrinks a long Greek word
 *  to the line instead of widening the slide. */
export function ChapterHeadline({ text, id, className }: { text: string; id?: string; className?: string }) {
  const ref = useFit<HTMLHeadingElement>(undefined, text)
  return <h2 ref={ref} id={id} className={cn('m-0 mt-3 min-w-0 font-kit kit-headline [@container(min-width:740px)]:mt-5', className)}>{text}</h2>
}

const CLUB_WORD = /^(?:FC|AC|AFC|CF|SC|FK|CD|SV|ΠΑΕ|ΑΟ|ΑΕ|ΓΣ|ΠΣ)$/u

/** A crest's letters from a club's name: its own short capitals (AEK, ΠΑΟΚ) when it has them, otherwise the first
 *  letters of up to three capitalised words, leaving out FC and the like and anything with a digit (U16). Greek
 *  capitals carry no accents. */
export function crestInitials(name: string) {
  const words = name.split(/\s+/).filter(w => !/\d/.test(w)).map(w => w.replace(/[^\p{L}]/gu, '')).filter(Boolean)
  const kept = words.filter(w => !CLUB_WORD.test(w))
  const use = kept.length ? kept : words
  const capitalised = use.filter(w => /^\p{Lu}/u.test(w))
  const letters = use.find(w => /^\p{Lu}{2,4}$/u.test(w)) ?? (capitalised.length ? capitalised : use).slice(0, 3).map(w => w[0]).join('')
  return letters.toLocaleUpperCase('el')
}

/** A club's crest. The academy (`home`) shows its logo when it has one (family_academy.logo_url), and a drawn crest
 *  with its initials when it has none or the logo fails to load. An opponent always gets the drawn crest: Trak holds
 *  no opponent logos. */
export function ReportCrest({ name, logo, home = false, className }: {
  name: string; logo?: string | null; home?: boolean; className?: string
}) {
  const [broken, setBroken] = useState<string | null>(null)
  const box = cn('aspect-[80/90] h-auto w-11 shrink-0', className)
  if (home && logo && broken !== logo)
    return <img src={logo} alt="" draggable={false} data-crest="logo" onError={() => setBroken(logo)} className={cn(box, 'object-contain')} />
  return <DrawnCrest name={name} home={home} className={box} />
}

function DrawnCrest({ name, home, className }: { name: string; home: boolean; className: string }) {
  const letters = crestInitials(name)
  // Kit lettering at 34 of the crest's 80 units, smaller for three or four letters, and squeezed into the crest's 52
  // when still wider: Greek letters fall back to the wider text font.
  const scale = (letters.length <= 2 ? 34 : letters.length === 3 ? 28 : 22) / 44
  const lettersRef = useSqueeze(52 / scale, letters)
  return <svg viewBox="0 0 80 90" aria-hidden="true" focusable="false" data-crest={home ? 'home' : 'away'} className={className}>
    <path d="M5 8 40 2l35 6v38Q73 73 40 87 7 73 5 46Z" strokeWidth="4" className={cn('stroke-report-paper', home ? 'fill-report-pine' : 'fill-report-iris-mark')} />
    <path d="M11 14 40 9l29 5v31Q68 67 40 80 12 67 11 45Z" fill="none" strokeWidth="2" className={home ? 'stroke-report-orange' : 'stroke-report-paper'} />
    <g className="fill-report-paper">
      <path d="m40 15 2 5 6 1-5 4 1 5-4-3-5 3 2-5-5-4 6-1z" />
      {letters && <text ref={lettersRef} transform={`translate(40 61) scale(${scale})`} textAnchor="middle" lengthAdjust="spacingAndGlyphs"
        className="font-kit kit-card">{letters}</text>}
    </g>
  </svg>
}
