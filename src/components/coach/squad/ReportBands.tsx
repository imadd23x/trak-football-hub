import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { STAGES, STAGE_COUNT, areasOf, isStage, stageColours, type AreaKey } from '@/lib/rating-areas'
import { BANDS, PINE_BANDS } from '@/lib/types'
import { bandWord } from '@/lib/band-words'
import { bandOfScore, inStages, overallOf, ratingsOn, reportDate, type PlayerReport, type ReportAssessment } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'
import { CARD_EDGE, RowButton } from '@/components/trak/standard'

/* TRAK-843 (Coach fixes 4/6, Imad 15 Dec): the report's ratings the way Arc's Metrics dashboard shows its KPIs. A tile
   per rating band (four, or six on an older report) and the overall: the band's word in its colour, and up, down or
   level against the last report. Under them one chart, the season so far: a point per report day in the selected
   tile's band. Words, never a score. */

export type BandKey = AreaKey | 'overall'
type Key = BandKey
type Way = 'up' | 'down' | 'same'

/** The days the chart plots, up to this report: the season's report days as the report kept them; on a report sent
 *  before TRAK-823, which kept none, the days of its assessments. */
export function chartDays(report: PlayerReport): string[] {
  const kept = report.report_days?.length ? report.report_days : report.assessments.map(a => a.day)
  return [...new Set([...kept, report.report_day])].filter(d => d <= report.report_day).sort()
}

const valueIn = (a: ReportAssessment | null, key: Key): number | null => {
  const v = !a ? null : key === 'overall' ? overallOf(a) : a[key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/** `overall` false where the page shows the overall already (the player's story and Full report, the report's tiles);
 *  `pine` for the player look's band colours; `title` names the chart where the page has its own Season so far;
 *  `head` is a title over the bands (TRAK-883: each of the report's cards has one); `phone` keeps a phone's layout on any
 *  screen, for the phone drawn on the welcome (TRAK-1051). TRAK-1078: `selected` and `onSelect` let the story's
 *  Progress lead with the tile showing (its name and what changed), and `title(area)` names the chart for it. */
export function ReportBands({ report, overall = true, pine = false, title, head, phone = false, selected, onSelect }: {
  report: PlayerReport; overall?: boolean; pine?: boolean; title?: string | ((area: string) => string); head?: ReactNode; phone?: boolean
  selected?: Key; onSelect?: (key: Key) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [own, setOwn] = useState<Key | null>(null)
  const picked = selected ?? own
  const pick = (k: Key) => { setOwn(k); onSelect?.(k) }
  const now = ratingsOn(report, report.report_day)
  if (!now) return null
  // TRAK-814: stages (U12 and under) have three steps and no overall.
  const stages = inStages(now)
  const was = report.last_report_day ? ratingsOn(report, report.last_report_day) : null
  const before = was && inStages(was) === stages ? was : null
  const keys = [...(stages || !overall ? [] : ['overall' as const]), ...areasOf(now)].filter(k => valueIn(now, k) != null)
  if (!keys.length) return null
  const key = picked && keys.includes(picked) ? picked : keys[0]

  // Lanes from the top: Exceptional to Difficult, or Consistent to Exploring.
  const lanes = stages ? [...STAGES].reverse().map(s => t(s.word)) : BANDS.map(b => bandWord(b.word))
  const lane = (v: number) => (stages ? STAGE_COUNT - 1 - v : BANDS.findIndex(b => b.word === bandOfScore(v).word))
  const word = (v: number) => (stages ? (isStage(v) ? t(STAGES[v].word) : '') : bandWord(bandOfScore(v).word))
  const band = (v: number) => {
    const b = stages ? stageColours(v) : bandOfScore(v)
    return pine ? PINE_BANDS[b.word as keyof typeof PINE_BANDS] : b
  }
  const label = (k: Key) => (k === 'overall' ? t('coachSquad:reportOverall') : t(ATTRIBUTE_WORD[k]))
  const wayOf = (k: Key): { way: Way; from: string } | null => {
    const a = valueIn(now, k), b = valueIn(before, k)
    if (a == null || b == null) return null
    return { way: lane(a) < lane(b) ? 'up' : lane(a) > lane(b) ? 'down' : 'same', from: word(b) }
  }

  const days = chartDays(report)
  const points = days.flatMap((d, i) => {
    const a = ratingsOn(report, d)
    const v = a && inStages(a) === stages ? valueIn(a, key) : null
    return v == null ? [] : [{ d, i, v }]
  })
  // Evenly spaced by report day, inset so the end dots aren't cut.
  const x = (i: number) => (days.length < 2 ? 50 : 4 + i / (days.length - 1) * 92)
  const y = (v: number) => (lane(v) + 0.5) / lanes.length * 100

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = keys.indexOf(key)
    const next = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: keys.length - 1 } as Record<string, number>)[e.key]
    if (next === undefined) return
    e.preventDefault()
    const k = keys[(next + keys.length) % keys.length]
    pick(k)
    e.currentTarget.querySelector<HTMLElement>(`[data-key="${k}"]`)?.focus()
  }

  // Two columns, the overall across the top when the count is odd; wider, the layout ACROSS gives this count.
  const across = phone ? null : ACROSS[keys.length]
  return <section aria-label={t('coachSquad:reportRatings')} className={`overflow-hidden ${CARD_EDGE} [container-type:inline-size]`}>
    {head && <div className="border-b border-line p-5 laptop:px-6">{head}</div>}
    <div role="tablist" aria-label={t('coachSquad:reportBands')} onKeyDown={onKeys}
      className={`grid grid-cols-2 gap-px border-b border-line bg-line ${across?.grid ?? ''}`}>
      {keys.map((k, i) => {
        const v = valueIn(now, k)!
        const change = wayOf(k)
        const span = i === 0 && keys.length % 2 ? `col-span-2 ${across?.first ?? ''}` : ''
        return <RowButton key={k} role="tab" id={`${id}-${k}`} data-key={k} aria-selected={k === key} aria-controls={`${id}-chart`}
          tabIndex={k === key ? 0 : -1} onClick={() => pick(k)}
          className={`grid min-w-0 content-start gap-1 bg-surface px-3 py-3 text-left hover:bg-raised aria-selected:shadow-[inset_0_-2px_0_rgb(var(--t-ink))] [@container_(min-width:19rem)]:px-4 ${span}`}>
          {/* TRAK-1097: a long name wraps at its space (Φυσική κατάσταση), its arrow in the tile. TRAK-1100: the whole name,
              never "…": the tiles are laid out so the longest word fits (a phone's card narrower than 19rem gives them
              12 px sides, not 16); on a screen narrower still, a word breaks with a hyphen. */}
          <span className="flex min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 hyphens-auto break-words text-meta font-semibold text-ink-3">{label(k)}</span>
            {change && <WayMark {...change} />}
          </span>
          <span className="truncate text-heading font-semibold text-ink">{word(v)}</span>
        </RowButton>
      })}
    </div>
    <div role="tabpanel" id={`${id}-chart`} aria-labelledby={`${id}-${key}`} className="grid gap-3 p-5 laptop:p-6">
      <h3 className="text-body font-semibold text-ink">{typeof title === 'function' ? title(label(key)) : title ?? t('coachSquad:seasonSoFar')}</h3>
      <div role="img" aria-label={t('coachSquad:reportChart', { area: label(key), points: points.map(p => `${reportDate(p.d)} ${word(p.v)}`).join(', ') })}
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div aria-hidden="true">
          {lanes.map(w => <span key={w} className="block whitespace-nowrap text-right text-meta leading-8 text-ink-3" style={{ height: '2rem' }}>{w}</span>)}
        </div>
        <div aria-hidden="true" className="relative">
          {lanes.map((w, i) => <span key={w} className="absolute inset-x-0 border-t border-line" style={{ top: `${(i + 0.5) / lanes.length * 100}%` }} />)}
          {points.length > 1 && <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <polyline points={points.map(p => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" vectorEffect="non-scaling-stroke"
              style={{ stroke: 'rgb(var(--t-ink-3))', strokeWidth: 2, strokeLinejoin: 'round' }} />
          </svg>}
          {points.map(p => <span key={p.d} className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: `${x(p.i)}%`, top: `${y(p.v)}%`, background: band(p.v).color,
              boxShadow: p.d === report.report_day ? '0 0 0 2px rgb(var(--t-surface)), 0 0 0 5px rgb(var(--t-ink) / 0.2)' : '0 0 0 2px rgb(var(--t-surface))' }} />)}
        </div>
        <span />
        {/* Every day's date from a tablet up; a phone keeps the first and the last. */}
        <div aria-hidden="true" className="relative h-6">
          {days.map((d, i) => <span key={d} style={{ left: `${x(i)}%` }}
            className={`absolute top-1.5 -translate-x-1/2 whitespace-nowrap text-note ${d === report.report_day ? 'font-semibold text-ink' : 'text-ink-3'} ${i === 0 || i === days.length - 1 ? '' : phone ? 'hidden' : 'hidden tablet:block'}`}>
            {reportDate(d)}
          </span>)}
        </div>
      </div>
    </div>
  </section>
}

/** TRAK-1100: the tiles' layout by how many there are, from the card's own width, not the screen's (a parent's page
 *  on a tablet is a phone's column). One row only where each tile gets 10rem, room for the longest Greek name
 *  (Εργατικότητα), its arrow and its sides at a laptop's size; before that, six go three across. An older report's
 *  seven go four across, the overall two rows tall, so no row is left short. `first` is the odd count's first tile. */
const ACROSS: Record<number, { grid: string; first?: string }> = {
  3: { grid: '[@container_(min-width:30rem)]:grid-cols-3', first: '[@container_(min-width:30rem)]:col-span-1' },
  4: { grid: '[@container_(min-width:40rem)]:grid-cols-4' },
  5: { grid: '[@container_(min-width:50rem)]:grid-cols-5', first: '[@container_(min-width:50rem)]:col-span-1' },
  6: { grid: '[@container_(min-width:30rem)]:grid-cols-3 [@container_(min-width:60rem)]:grid-cols-6' },
  7: { grid: '[@container_(min-width:40rem)]:grid-cols-4', first: '[@container_(min-width:40rem)]:col-span-1 [@container_(min-width:40rem)]:row-span-2' },
}

const MARK = { up: ArrowUp, down: ArrowDown, same: Minus } as const

/** Up, down or level against the last report, with the band it was in words for a screen reader. */
function WayMark({ way, from }: { way: Way; from: string }) {
  const { t } = useTranslation()
  const Icon = MARK[way]
  const said = way === 'same' ? t('coachSquad:reportSame') : t(way === 'up' ? 'coachSquad:reportUp' : 'coachSquad:reportDown', { band: from })
  return <span title={said} className={`flex shrink-0 items-center ${way === 'up' ? 'text-success' : 'text-ink-3'}`}>
    <Icon size={16} strokeWidth={2} aria-hidden="true" />
    <span className="sr-only">{said}</span>
  </span>
}
