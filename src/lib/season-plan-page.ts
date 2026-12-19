/* The season plan's page (Tarek, 24 Nov): the rules behind its Player objectives list and its week ruler (TRAK-924), and
   the squad's default formation, which a match's evaluation starts from. TRAK-845: the plan shows no formation. */

/** The squad's default formation: the biggest format's when it has defaults for more than one. Null when none. */
export function defaultFormation<F extends { isDefault: boolean; format: number }>(formations: F[]): F | null {
  return formations.filter(f => f.isDefault).sort((a, b) => b.format - a.format)[0] ?? null
}

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000

/** Players without an objective first, otherwise in the order given (sort is stable). */
export const missingFirst = <P>(players: P[], count: (p: P) => number) => [...players].sort((a, b) => Math.min(count(a), 1) - Math.min(count(b), 1))

/* TRAK-924 (Coach reimagined 3/6, Imad 19 Dec): the season as one pillar per week, Monday to Sunday, from the week the
   season starts to the week it ends. A week with a report day is sent (on or before the last report sent), due (passed
   and waiting since the plan was shared), past (passed before the plan was shared, so never due) or coming. Any other
   week is this week, past or plain. The month is named under the first week that starts in it. */
export type RulerKind = 'sent' | 'due' | 'coming' | 'today' | 'past' | 'plain'
export type RulerWeek = {
  /** The week's Monday, YYYY-MM-DD. */
  monday: string
  kind: RulerKind
  /** The report's number in the season (1 = the first) and its day; null in a week with no report. */
  report: { n: number; day: string } | null
  /** The day whose month is named under this week, or null when the month is the one before's. */
  month: string | null
}

const isoOfDay = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10)

export function rulerWeeks({ startsOn, endsOn, days, lastSent, sharedOn, today }: {
  startsOn: string; endsOn: string
  /** The season's report days, oldest first (evaluationDates). */
  days: string[]
  /** The latest report day a published report closed; null before the first. */
  lastSent: string | null
  sharedOn: string
  today: string
}): RulerWeek[] {
  const start = dayNumber(startsOn), end = dayNumber(endsOn), now = dayNumber(today)
  const weeks: RulerWeek[] = []
  let lastMonth = ''
  // 1 Jan 1970 was a Thursday: (n + 3) % 7 is 0 on a Monday.
  for (let monday = start - ((start + 3) % 7); monday <= end; monday += 7) {
    const index = days.findIndex(d => dayNumber(d) >= monday && dayNumber(d) < monday + 7)
    const shown = isoOfDay(Math.max(monday, start))
    const month = shown.slice(0, 7) === lastMonth ? null : shown
    lastMonth = shown.slice(0, 7)
    const day = days[index]
    const kind: RulerKind = day
      ? lastSent && day <= lastSent ? 'sent' : day > today ? 'coming' : day >= sharedOn ? 'due' : 'past'
      : now >= monday && now < monday + 7 ? 'today' : monday + 7 <= now ? 'past' : 'plain'
    weeks.push({ monday: isoOfDay(monday), kind, report: day ? { n: index + 1, day } : null, month })
  }
  return weeks
}
