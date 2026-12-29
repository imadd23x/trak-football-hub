import { i18n } from '@/lib/i18n'
import { areasOf } from '@/lib/rating-areas'
import { inStages, movedDown, movedUp, ratingsOn, type FamilyReport } from '@/lib/player-report'

/* TRAK-1074 (Player reports 1/12, index TRAK-1073): one sent report as the chapters its reader can open, in order:
   Overview, Progress, Matchdays, Training, Coach's note, Up next. Overview and Up next always show, so the story has
   a start and a finish; the others only with something in them. Read only: no fetch, nothing stored, never marks the
   report opened (useReportShown does that once it shows). A count is null where the copy doesn't hold it (the
   parents' copy has no jobs or homework, a report sent before TRAK-822 no next period), 0 where it holds none. */

export type ChapterKey = 'overview' | 'progress' | 'matchdays' | 'training' | 'coach' | 'next'
export type Count = { done: number; of: number }
type ChapterData =
  /** `final` the season's last report; null for a report sent before TRAK-822, which doesn't say. */
  | { key: 'overview'; from: string; to: string; first: boolean; final: boolean | null }
  /** `up` and `down` the areas that moved since the last report; null at the first report or across scales. */
  | { key: 'progress'; scale: 'bands' | 'stages'; areas: number; up: number | null; down: number | null }
  | { key: 'matchdays'; played: Count; jobs: Count | null }
  /** `practice` the last report day's homework done (TRAK-824), never the homework given with this report. */
  | { key: 'training'; trainings: Count | null; practice: Count | null; objectives: Count | null }
  | { key: 'coach' }
  /** `homework` given with this report; `objectives` carried into the next period. */
  | { key: 'next'; period: { from: string; to: string } | null; objectives: number | null; homework: number | null }
export type ReportChapter = ChapterData & { label: string }

const LABEL = {
  overview: 'common:chapterOverview', progress: 'common:chapterProgress', matchdays: 'common:chapterMatchdays',
  training: 'common:chapterTraining', coach: 'common:chapterCoach', next: 'common:chapterNext',
} as const satisfies Record<ChapterKey, string>
const count = (done: number, of: number): Count | null => (of ? { done, of } : null)
const sum = (rows: { done: number; total: number }[]) => count(rows.reduce((n, r) => n + r.done, 0), rows.reduce((n, r) => n + r.total, 0))

/** None while the report waits for the self-reflection or the idp switch hasn't answered (TRAK-823's live check). */
export function reportChapters(one: FamilyReport, idp: { on: boolean; known: boolean }): ReportChapter[] {
  if (one.locked || !idp.known) return []
  const r = one.report
  const now = ratingsOn(r, r.report_day)
  const before = r.last_report_day ? ratingsOn(r, r.last_report_day) : null
  const compared = !!before && inStages(now) === inStages(before)
  const played = r.matches.filter(m => m.played)
  const chapters: (ChapterData | false)[] = [
    { key: 'overview', from: r.period_from, to: r.report_day, first: !r.last_report_day, final: r.next_period === undefined ? null : r.next_period === null },
    !!now && { key: 'progress', scale: inStages(now) ? 'stages' : 'bands', areas: areasOf(now).length,
      up: compared ? movedUp(now, before).length : null, down: compared ? movedDown(now, before).length : null },
    r.matches.length > 0 && { key: 'matchdays', played: { done: played.length, of: r.matches.length },
      // The parents' copy has no "Did the job?" (TRAK-531): no count, rather than none done.
      jobs: r.matches.some(m => 'did_job' in m) ? { done: played.filter(m => m.did_job === 'yes').length, of: played.length } : null },
    { key: 'training', trainings: count(r.trainings.attended, r.trainings.total),
      practice: idp.on && r.last_homework ? sum(r.last_homework) : null,
      objectives: count(r.objectives.filter(o => o.now === 'on_track' || o.now === 'met').length, r.objectives.length) },
    !!one.note.trim() && { key: 'coach' },
    { key: 'next', period: r.next_period ?? null,
      objectives: idp.on && r.next_period && r.next_objectives ? r.next_objectives.length : null,
      homework: idp.on && r.homework ? r.homework.length : null },
  ]
  return chapters
    .filter((c): c is ChapterData => !!c && (c.key !== 'training' || !!(c.trainings || c.practice || c.objectives)))
    .map(c => ({ ...c, label: i18n.t(LABEL[c.key]) }))
}
