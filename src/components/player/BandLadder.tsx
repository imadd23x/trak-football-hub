import { format, parseISO } from 'date-fns'
import { BANDS } from '@/lib/types'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { bandOfScore, overallOf, ratingsOn, reportMonth, type SentReport } from '@/lib/player-report'

/* TRAK-700 (Player frame 7/14, index TRAK-690): the overall band at each sent report on the five-band ladder, from
   development.js's bandLadder(): a row per band, a dot per report, oldest first, its month under it. Words only, never a
   number. Slices 10 (Stats) and 11 (My card) reuse it with the same read (useFamilyReports). */

// Narrow enough that the words stay readable on a phone, as the coach's report's ladder (SeasonLadder).
const W = 380, LEFT = 96, RIGHT = 16, TOP = 14, ROW = 32, H = TOP + ROW * (BANDS.length - 1) + 34

export function BandLadder({ reports }: { reports: SentReport[] }) {
  const { t } = useTranslation()
  // A report sent without ratings has no band, so no dot.
  const levels = reports.flatMap(r => {
    const now = ratingsOn(r.report, r.report.report_day)
    // TRAK-815: stages have no band either.
    const overall = now ? overallOf(now) : null
    return overall != null ? [{ day: r.report.report_day, band: bandOfScore(overall) }] : []
  }).sort((a, b) => a.day.localeCompare(b.day))
  const first = LEFT + 8, span = W - RIGHT - 8 - first
  const x = (i: number) => levels.length === 1 ? first : first + i * span / (levels.length - 1)
  const y = (word: string) => TOP + BANDS.findIndex(b => b.word === word) * ROW
  const label = t('common:overallLevel', { levels: levels.map(l => t('common:levelIn', { band: l.band.word, month: reportMonth(l.day) })).join(', ') })
  return <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label} className="block">
    {BANDS.map(b => <g key={b.word}>
      <line x1={LEFT - 8} x2={W - 4} y1={y(b.word)} y2={y(b.word)} style={{ stroke: 'rgb(var(--t-line))' }} />
      <text x={0} y={y(b.word) + 4} style={{ fill: 'rgb(var(--t-ink-3))', font: '13px var(--t-font)' }}>{b.word}</text>
    </g>)}
    {levels.length > 1 && <polyline points={levels.map((l, i) => `${x(i).toFixed(1)},${y(l.band.word)}`).join(' ')}
      style={{ fill: 'none', stroke: 'rgb(var(--t-brand))', strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round' }} />}
    {levels.map((l, i) => <g key={l.day}>
      <circle cx={x(i)} cy={y(l.band.word)} r={6} fill={l.band.color} style={{ stroke: 'rgb(var(--t-surface))', strokeWidth: 2 }} />
      <text x={x(i)} y={H - 8} textAnchor="middle" style={{ fill: 'rgb(var(--t-ink-3))', font: '12px var(--t-font)' }}>
        {format(parseISO(l.day), 'LLL', { locale: dateLocale() })}
      </text>
    </g>)}
  </svg>
}
