import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Link } from 'react-router-dom'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { LoadError } from '@/components/trak/LoadError'
import { wasOpened } from '@/lib/games/news'
import { useTranslation } from '@/lib/i18n'
import { bandOfScore, ratingsOn, reportDate, reportMonth, useFamilyReports } from '@/lib/player-report'
import { FamilyRows, familyH2 } from '@/components/trak/FamilyPage'
import type { ParentAssessment } from '@/lib/parent-assessments'
import { useSeenMarks } from '@/lib/seen-marks'
import { FOUR_BANDS, SIX_AREAS, schemeOf } from '@/lib/rating-areas'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/** The six parts in the bars' order, with their words (TRAK-733's Moved up and Moved down follow it too). */
export const CATEGORIES = [['coachAssess:sliderWorkRate', 'work_rate'], ['coachHome:attributeTactical', 'tactical'], ['coachHome:attributeAttitude', 'attitude'],
  ['coachHome:attributeTechnical', 'technical'], ['coachHome:attributePhysical', 'physical'], ['coachAssess:sliderCoachability', 'coachability']] as const

/** The six bands as the coach's bars: the bar in the band's colour and the band's word, no number (Imad, 12 Nov). A
 *  category the coach left out has no bar. Home's Latest report, the evaluation page and Profile's My card. */
type Bands = { [K in typeof CATEGORIES[number][1]]?: ParentAssessment[K] | null } & { scale?: string | null }
/** TRAK-727 (player look): `steps` draws each as five steps, with an arrow where its band moved since `before`.
 *  TRAK-815: a four-area assessment shows its four as the coach rates them; stages (U12 and under) as three steps. */
export function BandBars({ assessment, steps, before }: { assessment: Bands; steps?: boolean; before?: Bands | null }) {
  const { t } = useTranslation()
  const scheme = schemeOf(assessment)
  const shown = scheme === SIX_AREAS ? CATEGORIES : FOUR_BANDS.keys.map(key => CATEGORIES.find(([, k]) => k === key)!)
  return <div className={steps ? 'space-y-4' : 'space-y-2.5'}>
    {shown.map(([label, key]) => {
      const score = assessment[key], then = (before?.scale ?? 'bands') === (assessment.scale ?? 'bands') ? before?.[key] : null
      if (score == null || !Number.isFinite(score)) return null
      if (scheme.scale === 'stages') return <CategoryBar key={key} label={t(label)} stage={score} />
      const move = then == null ? 0 : Math.sign(bandOfScore(score).minScore - bandOfScore(then).minScore) as -1 | 0 | 1
      return <CategoryBar key={key} label={t(label)} score={score} steps={steps} move={move} />
    })}
  </div>
}

/**
 * TRAK-441 slice 2.5 (mockup, 12 Nov), then TRAK-529 (Reports 6/10): Home's latest report, the player's and the
 * parent's, read from the copy each may read. His bands on its report day as the coach's bars (words, no numbers);
 * "New" until the report's page has shown on this device. No report yet, no card.
 */
export function LatestReport({ childId, readerId, as }: { childId: string; readerId: string; as: 'player' | 'parent' }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, as === 'player')
  // A failed read says so, rather than look like "no report yet".
  if (reports.isError) return <LoadError what={t('common:latestReport')} onRetry={() => { void reports.refetch() }} />
  const latest = reports.data?.[0]
  if (!latest) return null
  const now = ratingsOn(latest.report, latest.report.report_day)
  const fresh = !wasOpened(readerId, childId, 'report', latest.evaluation_id, latest.sent_at)
  return <section aria-labelledby="latest-report" className={`arc grid gap-4 ${CARD}`}>
    <div className="flex items-center justify-between gap-3">
      <h2 id="latest-report" className={SECTION_LABEL}>{t('common:latestReport')}</h2>
      <span className="flex items-center gap-2 text-caption text-ink-3">
        {reportMonth(latest.report.report_day)}{fresh && <StatusPill tone="needs" size="sm">{t('common:new')}</StatusPill>}
      </span>
    </div>
    {now && <BandBars assessment={now} />}
    <Link to={`/${as}/report/${encodeURIComponent(latest.evaluation_id)}`}
      className="inline-flex min-h-11 items-center justify-self-start text-caption font-medium text-brand underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-primary rounded-md">
      {t('common:openReport')}
    </Link>
  </section>
}

/** TRAK-530 (Reports 7/10): the child's sent reports, newest first, each opening its report: the player's and the
 *  parent's Profile, and the parent's All reports. Nothing before the first report. */
export function ReportsList({ childId, as, title }: { childId: string; as: 'player' | 'parent'; title?: string }) {
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, as === 'player')
  if (reports.isError) return <LoadError what={title ?? t('coachSquad:sentReports')} onRetry={() => { void reports.refetch() }} />
  if (!reports.data?.length) return null
  const rows = <FamilyRows rows={reports.data.map(r => ({ key: r.evaluation_id, to: `/${as}/report/${encodeURIComponent(r.evaluation_id)}`,
    label: t('coachSquad:sentReportName', { month: reportMonth(r.report.report_day) }), value: reportDate(r.report.report_day) }))} />
  return title ? <section aria-label={title} className="grid gap-2"><h2 className={familyH2}>{title}</h2>{rows}</section> : rows
}
