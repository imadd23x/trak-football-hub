import type { ReactNode } from 'react'
import { useSideMenuScreen } from '@/lib/side-menu-screen'

/* The season plan's pitch-ready look (Tarek, 24 Nov, season_plan_pitch_ready_mockup.html), kept in one place so the
   Squad page and a player's page read the same as /coach/season-plan: white cards with a firm border and chunky
   buttons (its headings, lists and statuses follow Pen since TRAK-852, below). TRAK-189: every colour is a role token
   (in the light theme `line` is the mockup's slate-300, `ink` and `brand` its slate-900, `raised` its slate-100), so
   the look follows the coach's theme. */
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
export const CARD = 'rounded-2xl border-2 border-line bg-surface shadow-sm'
export const BTN = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-line bg-surface px-4 py-2 text-sm font-bold text-ink transition-colors hover:border-ink disabled:opacity-50 print:hidden ${FOCUS}`
export const BTN_DARK = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-brand bg-brand px-4 py-2 text-sm font-bold text-on-brand shadow-sm transition-colors hover:bg-brand/90 disabled:opacity-50 print:hidden ${FOCUS}`
/* TRAK-852 (the Pen drawing, as coach Home already has it): a status is its words in the status's colour, a list is one
   panel with a thin line between its rows, and a heading is sentence case. They were outlined chips, a bordered card a
   row, and black capitals behind a bar. */
const STATUS = 'inline-flex items-center gap-1 text-sm font-medium'
/* TRAK-872 (Imad, 17 Dec, 4a-5): what waits on the coach is a solid yellow chip with dark words, what's done a green
   chip. Quiet and lost stay words. */
const CHIP = 'inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold'
export const GOOD = `${CHIP} bg-success/10 text-success`
export const WAIT = `${CHIP} bg-attention text-on-attention`
/* TRAK-916 (Kostas, 19 Dec): a done status that carries a tick (Events' "Published", "All published") needs no box: the
   tick says it. Green words. Statuses with no tick keep their chip, which is their only sign. */
export const DONE = 'inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-success'
export const QUIET = `${STATUS} text-ink-2`
export const LOST = `${STATUS} text-danger`
/** A status's style for an Arc tone: a green chip good, a yellow chip waiting, red lost, else quiet. */
export const toneBadge = (tone: string) => tone === 'success' ? GOOD : tone === 'attention' || tone === 'warning' ? WAIT : tone === 'danger' ? LOST : QUIET
/** A list's panel (the <ul>) and a row in it (the link). The row's kind, a match or a training, is ROW_BAR in its colour. */
export const LIST = 'grid divide-y divide-line/60 overflow-hidden rounded-2xl border border-line bg-surface'
export const LIST_ROW = 'relative flex items-center justify-between gap-3 p-4 pl-7 transition-colors hover:bg-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'
export const ROW_BAR = 'absolute inset-y-4 left-3.5 w-[3px] rounded-sm'
/** TRAK-863 (Pen): a match or training to come shows its day, small, over its time in kit lettering (a shirt number's
 *  lettering). Kit digits differ in width, so the column is fixed and the names beside it line up. No time yet: a dash.
 *  TRAK-865: the longest day in English or Greek ("Παρ 27 Μαρ", "Wed 27 May") is 74 px at a phone's 13 px and 86 px at a
 *  laptop's 15 px, so the column is 76 px, and 88 px on a laptop. */
export function RowWhen({ day, time }: { day: string; time: string | null }) {
  return <span className="grid w-[4.75rem] flex-none gap-1 laptop:w-[5.5rem]">
    <span className="truncate text-[13px] text-ink-2">{day}</span>
    <span className="font-kit text-[22px] leading-none text-ink">{time ?? '–'}</span>
  </span>
}
/** "Show all 7" at a list heading's right, and the row under a list that opens its past ("Past matches 12 ›"). */
export const MORE = `rounded text-sm font-medium text-ink hover:underline ${FOCUS}`
export const PAST_ROW = `flex min-h-14 w-full items-center gap-2 rounded-2xl border border-line bg-surface px-4 text-left text-base font-medium text-ink transition-colors hover:bg-raised/60 ${FOCUS}`
/** A section's heading, and the same for a block's title inside a page (an h3 or h4 in place). */
export const HEADING = 'text-lg font-medium text-ink'
export const PILL = (on: boolean) => `min-h-[38px] rounded-lg border-2 px-3 py-1.5 text-xs font-extrabold transition-colors ${FOCUS} ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:border-ink'}`
/** The squad badge beside a page's title ("U16 · 15 Players"). */
export const BADGE = 'inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-surface px-3 py-1.5 text-xs font-extrabold tracking-tight text-ink sm:text-sm'

/** TRAK-594–598 (Kostas, 25 Nov): the squad beside a coach page's title ("U18", "All squads", "U18 · 26 players") shows
 *  only where the side menu, and its squad picker, is off screen: a phone, a tablet held upright. On a laptop the
 *  picker already says it. A printed page keeps it, since paper has no side menu. */
export function SquadBadge({ children }: { children: ReactNode }) {
  const sideMenu = useSideMenuScreen()
  return <span data-squad-badge="" className={sideMenu ? `${BADGE.replace('inline-flex ', '')} hidden print:inline-flex` : BADGE}>{children}</span>
}
export const SECTION_TITLE = HEADING

/** `bar`: a thin bar in the group's colour before the words, for Squad's position groups. */
export function SectionHeading({ id, bar, children }: { id: string; bar?: string; children: ReactNode }) {
  return <div className="flex items-center gap-2">
    {bar && <span aria-hidden="true" className={`h-4 w-[3px] rounded-sm ${bar}`} />}
    <h2 id={id} className={HEADING}>{children}</h2>
  </div>
}
