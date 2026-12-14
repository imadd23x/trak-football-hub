import { format, parseISO } from 'date-fns'
import { scoreToBand } from '@/lib/rating-engine'
import { BANDS, type BandConfig } from '@/lib/types'
import { SIX_AREAS, isStage, startValue, type Scheme } from '@/lib/rating-areas'
import { currentLanguage, dateLocale, i18n, SOURCE_LANGUAGE } from '@/lib/i18n'

/* TRAK-364 (Season plan 16/18, spec TRAK-348): the evaluation. Where the season plan is on, the coach evaluates every
   consented player of a squad on the plan's rhythm (since TRAK-525: every month, 3 months, 6 months or Custom weeks, on a day) instead of
   being reminded one player at a time. The dates come from the season's dates, as the mockup's evalDates(): every 2 or
   6 weeks, the first one on the day after a full gap from the start; every month, the last such day of each month at
   least 20 days into the season. They count from the day the plan was first shared, after the last evaluation, in the
   academy's time zone. A missed date stays due; when several have passed, one evaluation closes them all. Each player
   starts from their latest six ratings, however they were given, which give the band (BANDS, scoreToBand). */

/* TRAK-525 (Reports 2/10, Imad 21 Nov): the rhythm is every month, every 3 months, every 6 months, or Custom: a number
   of weeks, 2 to 26, stored in the same column as '2w' to '26w'. So a plan saved as every 2 or 6 weeks ('2w', '6w')
   is Custom with its dates unchanged, and the shared copy carries the weeks with no column of its own. */
export type EvalEvery = 'month' | '3m' | '6m' | `${number}w`
/** The month choices, in their order; Custom follows them. */
export const EVAL_MONTHS = ['month', '3m', '6m'] as const satisfies readonly EvalEvery[]
export const CUSTOM_WEEKS = { min: 2, max: 26, start: 6 } as const
/** Custom's number of weeks, or null for a month choice. */
export function weeksOf(every: string): number | null {
  const weeks = /^\d+w$/.test(every) ? Number(every.slice(0, -1)) : NaN
  return weeks >= CUSTOM_WEEKS.min && weeks <= CUSTOM_WEEKS.max ? weeks : null
}
const monthsOf = (every: EvalEvery) => every === 'month' ? 1 : every === '3m' ? 3 : every === '6m' ? 6 : null
/** Days of the week as JavaScript counts them, 0 Sunday. */
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
/** TRAK-407: WEEKDAYS[index] in the language showing, whole ("Sunday") or short ("Sun"). */
export function weekdayName(index: number, short = false): string {
  if (currentLanguage() === SOURCE_LANGUAGE) return short ? WEEKDAYS[index].slice(0, 3) : WEEKDAYS[index]
  return dateLocale()!.localize.day(index as 0, { width: short ? 'abbreviated' : 'wide' })
}
/** The mockup's default, and the database's: every month, on the last Sunday. */
export const DEFAULT_EVAL_EVERY: EvalEvery = 'month'
export const DEFAULT_EVAL_DAY = 0

export const isEvalEvery = (value: unknown): value is EvalEvery =>
  typeof value === 'string' && ((EVAL_MONTHS as readonly string[]).includes(value) || weeksOf(value) !== null)
/** A plan's rhythm, with the defaults where a row (or an older reply) has none. */
export function rhythmOf(plan: { eval_every?: string | null; eval_day?: number | null }): { every: EvalEvery; day: number } {
  const day = plan.eval_day
  return {
    every: isEvalEvery(plan.eval_every) ? plan.eval_every : DEFAULT_EVAL_EVERY,
    day: typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6 ? day : DEFAULT_EVAL_DAY,
  }
}

/** "every month, on the last Sunday", "every 3 months, on the last Sunday", "every 2 weeks, on Saturday" */
export function rhythmText(every: EvalEvery, day: number): string {
  const index = WEEKDAYS[day] ? day : DEFAULT_EVAL_DAY
  const months = monthsOf(every)
  return months ? i18n.t('seasonPlan:rhythmMonths', { count: months, day: i18n.t(`seasonPlan:lastDay_${index}` as 'seasonPlan:lastDay_0') })
    : i18n.t('seasonPlan:rhythmWeeks', { count: weeksOf(every) ?? 0, day: i18n.t(`seasonPlan:onDay_${index}` as 'seasonPlan:onDay_0') })
}

const DAY = 86_400_000
const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY
const isoOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const weekdayOf = (n: number) => new Date(n * DAY).getUTCDay()

/** Every evaluation date of the season, as YYYY-MM-DD, oldest first. None without both dates. */
export function evaluationDates({ startsOn, endsOn, every, day }: {
  startsOn: string | null; endsOn: string | null; every: EvalEvery; day: number
}): string[] {
  if (!startsOn || !endsOn || endsOn <= startsOn) return []
  const start = dayNumber(startsOn), end = dayNumber(endsOn), out: string[] = []
  const months = monthsOf(every)
  if (months) {
    // TRAK-525: every 3 or 6 months is every third or sixth month of the season, the season's first month counted as 1.
    const year = Number(startsOn.slice(0, 4)), month = Number(startsOn.slice(5, 7)) - 1
    for (let m = month + months - 1; out.length < 24 && m < month + 36; m += months) {
      // The month's last day (Date.UTC rolls the month over), then back to the day of the week.
      let d = Date.UTC(year, m + 1, 0) / DAY
      while (weekdayOf(d) !== day) d -= 1
      if (d > end) break
      if (d - start >= 20) out.push(isoOf(d))
    }
  } else {
    // Custom, as every 2 and 6 weeks were: the first on the day after a full gap from the start.
    const gap = (weeksOf(every) ?? CUSTOM_WEEKS.start) * 7
    let d = start + gap - 1
    while (weekdayOf(d) !== day) d += 1
    for (; d <= end && out.length < 40; d += gap) out.push(isoOf(d))
  }
  // TRAK-525: the season ends with a report. When the rhythm leaves its last four weeks without one, the last chosen
  // day of the week on or before the season's end is added.
  let last = end
  while (weekdayOf(last) !== day) last -= 1
  const latest = out.length ? dayNumber(out[out.length - 1]) : null
  if (last > start && (latest === null || latest < end - 28)) out.push(isoOf(last))
  return out
}

export type EvaluationDue = {
  /** The date a publish closes: the latest scheduled date that has passed. Null when nothing is due. */
  dueOn: string | null
  /** The first date still waiting, the day it became due. Null when nothing is due. */
  since: string | null
  /** The next scheduled date after today, or null when the season has none left. */
  next: string | null
}

/** Where a shared plan's evaluation stands on `today`, every day the academy's: the dates from the day the plan was
 *  first shared, after the last evaluation's. */
export function evaluationDue({ dates, sharedOn, lastDueOn, today }: {
  dates: string[]; sharedOn: string; lastDueOn: string | null; today: string
}): EvaluationDue {
  const counted = dates.filter(d => d >= sharedOn && (!lastDueOn || d > lastDueOn))
  const passed = counted.filter(d => d <= today)
  return { dueOn: passed.at(-1) ?? null, since: passed[0] ?? null, next: counted.find(d => d > today) ?? null }
}

/** "Sun 29 Nov", and "Sun 29 Nov 2026" with the year. */
export const evalDay = (iso: string, year = false) => format(parseISO(iso), year ? 'EEE d MMM yyyy' : 'EEE d MMM', { locale: dateLocale() })

// ── The ratings ──────────────────────────────────────────────────────────────
/** The six areas, as the assessment's sliders had them. TRAK-813: what a squad rates now is a Scheme (rating-areas):
 *  the six, or the four rating bands in bands or stages. Each helper below takes one; six is the default. */
export const RATINGS = [
  { key: 'work_rate', label: 'Work Rate' }, { key: 'tactical', label: 'Tactical' }, { key: 'attitude', label: 'Attitude' },
  { key: 'technical', label: 'Technical' }, { key: 'physical', label: 'Physical' }, { key: 'coachability', label: 'Coachability' },
] as const
export type RatingKey = (typeof RATINGS)[number]['key']
export type Ratings = Record<RatingKey, number>
/** Where a player with no ratings yet starts: the assessment's own start, 5 each. */
export const START_RATING = 5
/** TRAK-531: the note to the player and parents, as report_for_player's check. */
export const NOTE_MAX = 600

export const startRatings = (scheme: Scheme = SIX_AREAS): Ratings =>
  Object.fromEntries(RATINGS.map(r => [r.key, scheme === SIX_AREAS ? START_RATING : startValue(scheme)])) as Ratings
export const ratingsAverage = (r: Ratings, scheme: Scheme = SIX_AREAS) => scheme.keys.reduce((sum, key) => sum + r[key], 0) / scheme.keys.length
export const sameRatings = (a: Ratings, b: Ratings, scheme: Scheme = SIX_AREAS) => scheme.keys.every(key => a[key] === b[key])
/** Every area the scheme rates has a value (a stage starts unset). */
export const allSet = (r: Ratings, scheme: Scheme) => scheme.scale === 'bands' || scheme.keys.every(key => isStage(r[key]))
/** The band the ratings give, as BANDS has it. Stages have none: call it for bands only. */
export function bandOf(r: Ratings, scheme: Scheme = SIX_AREAS): BandConfig {
  const band = scoreToBand(ratingsAverage(r, scheme))
  return BANDS.find(b => b.word.toLowerCase() === band) ?? BANDS[BANDS.length - 1]
}
/** Up (1), down (-1) or the same band (0) as `before`; always 0 in stages, which have no band. */
export function bandMove(now: Ratings, before: Ratings | null, scheme: Scheme = SIX_AREAS): number {
  if (!before || scheme.scale === 'stages') return 0
  return Math.sign(bandOf(now, scheme).minScore - bandOf(before, scheme).minScore)
}

type AssessmentRow = { squad_player_id: string; created_at: string | null; scale?: string | null } & Partial<Record<RatingKey, number | null>>

/** Each player's latest ratings in the scheme's areas and scale, however they were given (a session's assessment or an
 *  evaluation). TRAK-813: the four rating bands start from a six-area assessment's four; stages only from stages. */
export function latestRatings(assessments: AssessmentRow[], scheme: Scheme = SIX_AREAS): Map<string, Ratings> {
  const latest = new Map<string, { at: string; ratings: Ratings }>()
  for (const row of assessments) {
    if (!row.created_at || (row.scale ?? 'bands') !== scheme.scale || scheme.keys.some(key => typeof row[key] !== 'number')) continue
    const seen = latest.get(row.squad_player_id)
    if (seen && seen.at >= row.created_at) continue
    const start = startRatings(scheme)
    latest.set(row.squad_player_id, { at: row.created_at, ratings: Object.fromEntries(RATINGS.map(({ key }) => [key, scheme.keys.includes(key) ? row[key] : start[key]])) as Ratings })
  }
  return new Map([...latest].map(([id, { ratings }]) => [id, ratings]))
}

/** TRAK-814: the ratings as the report will hold them once saved: four leave work rate and coachability empty. */
export const asSaved = (r: Ratings, scheme: Scheme = SIX_AREAS) =>
  scheme === SIX_AREAS ? r : { ...r, work_rate: null, coachability: null, scale: scheme.scale }

/** One player in the evaluation: the ratings on screen, the note, and whether the coach has rated them. A player with
 *  ratings from before is rated from the start; one without has to be rated first (no band is made up for them). */
export type EvaluationEntry = { ratings: Ratings; note: string; rated: boolean }

export function startEntry(before: Ratings | undefined, scheme: Scheme = SIX_AREAS): EvaluationEntry {
  return before ? { ratings: { ...before }, note: '', rated: true } : { ratings: startRatings(scheme), note: '', rated: false }
}

/** What publish_evaluation_with_objectives() is sent: each player once, the six ratings and the note to the player
 *  and parents, trimmed. `report_note`, not `note`: `note` is the old message to the player alone (TRAK-531). */
export function toPublish(players: string[], entries: Record<string, EvaluationEntry>, scheme: Scheme = SIX_AREAS) {
  return players.map(id => {
    const entry = entries[id]
    // TRAK-813: the four rating bands send the four and the scale; work_rate and coachability stay out (TRAK-812).
    const ratings = scheme === SIX_AREAS ? entry.ratings
      : { ...Object.fromEntries(scheme.keys.map(key => [key, entry.ratings[key]])), scale: scheme.scale }
    return { squad_player_id: id, ...ratings, report_note: entry.note.trim() }
  })
}

// ── What the season plan says about the rhythm ───────────────────────────────
/** Step 1 and Share, before the plan is shared: the first date the rhythm gives from `today` (the plan counts from the
 *  day it's shared, so no earlier date will be due). */
export function firstDateLine({ startsOn, endsOn, every, day, today }: {
  startsOn: string | null; endsOn: string | null; every: EvalEvery; day: number; today: string
}): string {
  if (!startsOn || !endsOn || endsOn <= startsOn) return i18n.t('seasonPlan:addDatesFirst')
  const first = evaluationDates({ startsOn, endsOn, every, day }).find(d => d >= today)
  return first ? i18n.t('seasonPlan:firstReport', { day: evalDay(first, true) }) : i18n.t('seasonPlan:noReportDayLeft')
}

/** Once shared: whether one is due, or the next date. */
export function nextDateLine(due: EvaluationDue, today: string): string {
  if (due.dueOn) return due.since && due.since < today ? i18n.t('seasonPlan:dueNowSince', { day: evalDay(due.since) }) : i18n.t('seasonPlan:dueNow')
  return due.next ? i18n.t('seasonPlan:nextReport', { day: evalDay(due.next, true) }) : i18n.t('seasonPlan:noReportLeft')
}

/** The academy's calendar day for an instant, as YYYY-MM-DD (watch-first's dayIn, kept here so this file stands alone). */
export const dayInZone = (timeZone: string, instant: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)

/** A shared plan's evaluation at `now`, every day counted in the academy's `zone`: from the day it was first shared,
 *  after its last evaluation (`lastDueOn`). */
export function squadEvaluation({ plan, lastDueOn, zone, now }: {
  plan: { starts_on: string | null; ends_on: string | null; shared_at: string; eval_every?: string | null; eval_day?: number | null }
  lastDueOn: string | null
  zone: string
  now: Date
}): { due: EvaluationDue; sharedOn: string; today: string } {
  const { every, day } = rhythmOf(plan)
  const today = dayInZone(zone, now), sharedOn = dayInZone(zone, new Date(plan.shared_at))
  return { today, sharedOn, due: evaluationDue({ dates: evaluationDates({ startsOn: plan.starts_on, endsOn: plan.ends_on, every, day }), sharedOn, lastDueOn, today }) }
}
