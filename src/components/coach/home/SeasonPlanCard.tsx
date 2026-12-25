import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useFeatureState } from '@/components/trak/parked'
import { planLabel, seasonLeft, seasonProgress, shortDate, useSeasonPlan, weeksLeft, type SeasonPlan } from '@/lib/season-plan'
import { useTranslation } from '@/lib/i18n'
import { PlanDropdown } from './PlanDropdown'
import { IconButton, RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-361 (Season plan 13/18, spec TRAK-348): the season plan's card under Needs you, where the academy's switch is
   on. Folded, one line: the state and what comes next ("Shared 3 Nov, 34 weeks left"). Open: the season objectives,
   each "No match yet" until TRAK-363 measures them; the player objectives in one folded row that lists every player,
   worst first; and View plan. Open or folded is kept on this device, per coach and per squad (Tarek, 3 Nov: the whole
   card folds). Under All, one folded row per squad, each opening that squad's card. Not started: TRAK-350's Start.
   TRAK-362: inside the open card, the squad's published match results this season, newest first, from the reads
   Matches home's Previous matches makes, so the two never disagree. Each row starts folded and opens to how each
   instruction went; the latest three show, and Show all lists the rest. TRAK-363: each season objective is measured
   from those matches only (the share that Worked: Good, Watch, At risk), with Arc's donut; a result's instruction
   names the season objective it carried. */

const card = 'arc grid gap-3 rounded-2xl border border-line bg-surface p-4'
const storeKey = (coachId: string, squad: string) => `trak.season-plan-card.${coachId}.${squad}`
function remembered(coachId: string, squad: string) {
  try { return localStorage.getItem(storeKey(coachId, squad)) === 'open' } catch { return false }
}
function remember(coachId: string, squad: string, open: boolean) {
  try { localStorage.setItem(storeKey(coachId, squad), open ? 'open' : 'folded') } catch { /* storage unavailable: kept for this visit */ }
}

export function SeasonPlanCard({ coachId, squads, squadsReady, squadsFailed, onRetry, squad, everySquad, onPick, className }: {
  coachId: string
  /** The coach's squads, and the one in view: none under All. */
  squads: string[]
  /** TRAK-416: false until the squads are known, so no squads yet is not mistaken for still loading. */
  squadsReady: boolean
  squadsFailed: boolean
  onRetry: () => void
  squad: string | null
  everySquad: boolean
  /** Under All, opening a squad's plan picks that squad first. */
  onPick: (squad: string) => void
  className?: string
}) {
  const { t } = useTranslation()
  const { on, known } = useFeatureState('season_plan')
  if (!known) return <PlanCardOutline label={t('seasonPlan:loadingPlan')} className={className} />
  if (!on) return null
  // TRAK-922 (Imad, 19 Dec): under a "Season plans" heading, one row per squad, with the gaps live has between them.
  if (everySquad && squads.length >= 2) {
    return <section aria-labelledby="season-plans-title" className={`grid gap-3 ${className ?? ''}`}>
      <h2 id="season-plans-title" className={SECTION_LABEL}>{t('seasonPlan:seasonPlans')}</h2>
      {squads.map(s => <SquadPlanCard key={s} coachId={coachId} squad={s} onOpen={() => onPick(s)} />)}
    </section>
  }
  const only = squad ?? squads[0] ?? null
  if (!only) {
    // A coach with no players has no squad to plan yet: nothing to show, not a skeleton that never ends.
    if (squadsFailed) return <section aria-label={t('seasonPlan:seasonPlan')} className={`${card} ${className ?? ''}`}><LoadError what={t('seasonPlan:yourPlanWhat')} onRetry={onRetry} /></section>
    return squadsReady ? null : <PlanCardOutline label={t('seasonPlan:loadingPlan')} className={className} />
  }
  return <section aria-labelledby="season-plans-title" className={`grid gap-3 ${className ?? ''}`}>
    <h2 id="season-plans-title" className={SECTION_LABEL}>{t('seasonPlan:seasonPlan')}</h2>
    <SquadPlanCard coachId={coachId} squad={only} onOpen={() => undefined} />
  </section>
}

function SquadPlanCard({ coachId, squad, onOpen, className }: { coachId: string; squad: string; onOpen: () => void; className?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const season = useSeasonPlan(coachId, squad)
  const [open, setOpen] = useState(() => remembered(coachId, squad))
  // TRAK-923: a face in the open card opens the season plan with that player.
  const toPlan = (player?: string) => { onOpen(); navigate(player ? `/coach/season-plan?player=${player}` : '/coach/season-plan') }
  // TRAK-335: a skeleton while it loads, never "Loading…", and nothing shifts once it has.
  if (season.isPending) return <PlanCardOutline label={t('seasonPlan:loadingSquadPlan', { squad })} className={className} />
  if (season.error) {
    return <section aria-label={t('seasonPlan:squadPlan', { squad })} className={`${card} ${className ?? ''}`}>
      <LoadError what={t('seasonPlan:squadPlanWhat', { squad })} onRetry={season.retry} />
    </section>
  }
  const plan = season.plan
  const years = plan?.starts_on && plan.ends_on ? `${plan.starts_on.slice(0, 4)}–${plan.ends_on.slice(2, 4)}` : null
  // TRAK-549 (Season plan card 1/5, Kostas's 21 Nov mockup): before it's shared, the card is one line with its next step
  // on it, Start or Continue, and nothing to fold. TRAK-433 (Tarek, 15 Nov): Start stays compact, never full width.
  if (!plan || !plan.shared_at) {
    return <section aria-label={t('seasonPlan:squadPlan', { squad })} className={`${ROW_CARD} ${className ?? ''}`}>
      <PitchLines />
      <div className={ROW}>
        <SquadMark squad={squad} />
        {/* TRAK-573 (Kostas, 23 Nov): no calendar icon; "Not started" or "Not shared yet" says it. */}
        <div className="grid min-w-0 flex-1 justify-items-start gap-1">
          <Title squad={squad} years={plan ? years : null} />
          <StatusPill tone={plan ? 'needs' : 'fact'}>{plan ? t('seasonPlan:notSharedYet') : t('seasonPlan:notStarted')}</StatusPill>
        </div>
        <Button size="sm" className="relative" onClick={() => toPlan()}>{plan ? t('seasonPlan:continue') : t('seasonPlan:start')}</Button>
      </div>
    </section>
  }
  const toggle = () => { remember(coachId, squad, !open); setOpen(!open) }
  const label = planLabel(plan)
  const weeks = weeksLeft(plan)
  const left = seasonLeft(plan)
  return (
    <section aria-label={t('seasonPlan:squadPlan', { squad })} className={`${ROW_CARD} ${open ? '' : 'transition-colors hover:bg-raised/60'} ${className ?? ''}`}>
      {/* TRAK-922 (Imad, 19 Dec): one row: the squad's number, its name and state, the season's line with today on it,
          faint pitch lines, and the weeks left. A tap anywhere on it opens and folds it; open, the line gives way to
          View plan. On a phone the line runs under the rest. */}
      {!open && <PitchLines />}
      <div className={`${ROW} cursor-pointer`}
        onClick={event => { if (!(event.target as HTMLElement).closest('button, a')) toggle() }}>
        <SquadMark squad={squad} />
        <RowButton aria-expanded={open} aria-controls={`season-plan-body-${squad}`} onClick={toggle}
          className="grid min-h-11 min-w-min flex-1 justify-items-start gap-1 rounded-lg text-left  laptop:w-[240px] laptop:flex-none">
          <Title squad={squad} years={years} />
          {/* TRAK-969: the pill never wraps; on a phone where it can't sit beside the weeks left, they drop to their own line. */}
          <StatusPill tone={label.tone === 'success' ? 'done' : 'needs'} className="whitespace-nowrap">{label.text}</StatusPill>
        </RowButton>
        {!open && <SeasonBar plan={plan} left={left} />}
        {/* TRAK-923: open, the weeks left, View plan and the arrow; on a phone on their own line, View plan at its right.
            Where the words are long (Greek on a phone) the weeks-left words wrap; View plan and the arrow never shrink. */}
        <div className={`relative flex flex-none items-center gap-3 laptop:ml-auto laptop:w-auto laptop:gap-4 ${open ? 'w-full' : 'ml-auto'}`}>
          {weeks != null
            ? <span className="flex min-w-0 items-baseline gap-1.5 text-caption text-ink-2 laptop:whitespace-nowrap"><b className="shrink-0 font-kit kit-row font-normal leading-none text-ink">{weeks}</b>{' '}<span className="min-w-0">{t('seasonPlan:weeksLeftWord', { count: weeks })}</span></span>
            : left && <span className="text-caption text-ink-2">{left}</span>}
          {open && <Button variant="secondary" size="sm" className="ml-auto shrink-0 laptop:ml-0" onClick={() => toPlan()}>{t('seasonPlan:viewPlan')}</Button>}
          <IconButton aria-expanded={open} aria-controls={`season-plan-body-${squad}`} onClick={toggle}
            label={t(open ? 'seasonPlan:foldPlan' : 'seasonPlan:openPlan', { squad })} className="size-10">
            {open ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
          </IconButton>
        </div>
      </div>
      {open && <div id={`season-plan-body-${squad}`} className="px-4 pb-4 laptop:px-5 laptop:pb-5">
        <PlanDropdown coachId={coachId} squad={squad} plan={plan} onOpenPlayer={toPlan} />
      </div>}
    </section>
  )
}

/** A row's card, and the row inside it. */
const ROW_CARD = 'arc relative overflow-hidden rounded-2xl border border-line bg-surface'
const ROW = 'relative flex flex-wrap items-center gap-x-3.5 gap-y-3 p-4 laptop:flex-nowrap laptop:gap-x-5 laptop:px-5 laptop:py-[18px]'

/** TRAK-922: the squad's number in a pine square ("18" for U18); a squad with no number, its first letters. */
function SquadMark({ squad }: { squad: string }) {
  return <span aria-hidden="true" className="grid size-[38px] flex-none place-items-center rounded-[10px] bg-brand font-kit kit-row leading-none text-on-brand">
    {squad.match(/\d+/)?.[0] ?? squad.trim().slice(0, 2).toUpperCase()}
  </span>
}

function Title({ squad, years }: { squad: string; years: string | null }) {
  const { t } = useTranslation()
  return <span className="flex flex-wrap items-baseline gap-x-2">
    <span className="text-heading font-medium text-ink">{t('seasonPlan:squadPlan', { squad })}</span>
    {years && <span className="text-body text-ink-3">{years}</span>}
  </span>
}

/** TRAK-549 (Kostas, 22 Nov: keep it): the season from its first day to its last, filled to today, with a dot for
 *  today (TRAK-922: a thin line). The words say it for a screen reader; no line without both dates. */
function SeasonBar({ plan, left }: { plan: SeasonPlan; left: string | null }) {
  const { t } = useTranslation()
  const progress = seasonProgress(plan)
  if (progress == null || !plan.starts_on || !plan.ends_on) return null
  const [from, to] = [shortDate(`${plan.starts_on}T00:00:00`), shortDate(`${plan.ends_on}T00:00:00`)]
  const at = `${Math.round(progress * 1000) / 10}%`
  return <div role="img" aria-label={`${t('seasonPlan:seasonFromTo', { from, to })}${left ? `, ${left}` : ''}`}
    className="order-last grid basis-full gap-1.5 laptop:order-none laptop:flex-1 laptop:basis-auto laptop:pr-24">
    <div className="relative h-[3px] rounded-full bg-line/70">
      <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: at }} />
      <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-brand bg-surface" style={{ left: at }} />
    </div>
    <div aria-hidden="true" className="flex justify-between text-note tabular-nums text-ink-3"><span>{from}</span><span>{to}</span></div>
  </div>
}

/** TRAK-549 (Kostas's 21 Nov mockup): faint pitch lines at a row's right: the goal line, both boxes, halfway, the centre
 *  circle and its spot. Imad, 21 Dec: every row draws this pitch, at its own shape (TRAK-922 had stretched a redrawn one
 *  to the row's height). The two long lines run past the drawing, so they meet the card's edges at any height. On a
 *  phone the row has no room beside its words, so no pitch there (as TRAK-549 had it). */
function PitchLines() {
  return <svg aria-hidden="true" viewBox="0 0 260 160" fill="none" stroke="currentColor" strokeWidth="2"
    className="pointer-events-none absolute -right-8 top-1/2 hidden h-40 w-[260px] -translate-y-1/2 overflow-visible text-line tablet:block">
    <path d="M2-400V560M130-400V560" /><circle cx="130" cy="80" r="34" /><circle cx="130" cy="80" r="3" fill="currentColor" />
    <rect x="2" y="40" width="40" height="80" /><rect x="2" y="60" width="14" height="40" />
  </svg>
}

/** TRAK-884: Home's season plan row as an outline: the squad's square, its name and state, the season's line. */
function PlanCardOutline({ label, className }: { label: string; className?: string }) {
  return <Outline label={label} className={className}><PlanCardBones /></Outline>
}

/** Its blocks alone, for Home's outline. On a phone the weeks left are under the name, the season's line under them. */
export const PlanCardBones = () => <div className={ROW_CARD}>
  <div className={ROW}>
    <Bone className="size-[38px] flex-none rounded-[10px]" />
    <span className="grid min-w-[200px] flex-1 gap-1 laptop:w-[240px] laptop:flex-none"><BoneText className="w-48 text-heading" /><Bone className="h-[26px] w-32 rounded-full" /></span>
    <span className="order-last grid basis-full gap-1.5 laptop:order-none laptop:flex-1 laptop:basis-auto laptop:pr-24"><Bone className="h-[3px] w-full rounded-full" />
      <span className="flex justify-between"><BoneText className="w-9 text-note" /><BoneText className="w-7 text-note" /></span></span>
    <span className="ml-auto flex h-10 flex-none items-center gap-3"><BoneText className="w-24 text-caption" /><Bone className="size-10 rounded-full" /></span>
  </div>
</div>
