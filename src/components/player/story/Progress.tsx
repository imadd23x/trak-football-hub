import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus, Sparkles } from 'lucide-react'
import { ReportBands, type BandKey } from '@/components/coach/squad/ReportBands'
import { useFit } from '@/components/player/use-fit'
import type { ChapterProps } from '@/components/player/story/chapters'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { progressChange, ratingsOn, reportDate, type ProgressChange } from '@/lib/player-report'
import { areasOf, type AreaKey } from '@/lib/rating-areas'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1078 (Player reports 5/12, index TRAK-1073): "What's changing in my game?", one area at a time. The area's name
   leads, then what its recorded word did since the last report day (progressChange: the words as recorded, never a
   reading of the score), then the season's chart and the tiles that select the area (ReportBands, the coach's report's
   own). Selecting a tile changes all three together. The tiles' arrow keys only move between areas, and a tap or a
   swipe on the chart or the tiles never turns the chapter (data-no-swipe). With `actions` (a tablet or a laptop) the
   area is the chapter's big headline, as Overview's title is; `columns` puts the chart beside it. */

const MARK = { first: Sparkles, rescaled: Sparkles, up: ArrowUp, same: Minus, down: ArrowDown } as const

/** What changed, in words: the way (with its arrow), the recorded words, and for a stage what it means. */
function Change({ c }: { c: ProgressChange }) {
  const { t } = useTranslation()
  const Icon = MARK[c.way]
  const said = !('since' in c) ? t(c.way === 'first' ? 'common:progressFirst' : 'common:progressRescaled', { now: c.now })
    : c.way === 'same' ? t('common:progressSame', { now: c.now, day: reportDate(c.since) })
    : t('common:progressMoved', { now: c.now, was: c.was, day: reportDate(c.since) })
  return <div aria-live="polite" className="grid gap-2">
    <p className="m-0 flex items-center gap-1.5 text-heading font-medium text-ink"><Icon size={18} aria-hidden="true" />{t(`common:progressWay_${c.way}`)}</p>
    <p className="m-0 text-body text-ink-2">{said}</p>
    {c.hint && <p className="m-0 text-caption text-ink-3">{c.hint}</p>}
    {c.way === 'down' && <p className="m-0 text-body text-ink-2">{t('common:progressDownNext')}</p>}
  </div>
}

function AreaName({ name, big }: { name: string; big: boolean }) {
  // TRAK-1089's fit: a long Greek area ("Φυσική κατάσταση") shrinks to the line instead of widening the screen.
  const ref = useFit<HTMLHeadingElement>(undefined, name)
  return <h2 ref={ref} id={big ? 'story-lead' : 'story-progress'}
    className={`m-0 w-full min-w-0 font-kit text-ink ${big ? 'kit-hero leading-[0.9] [&:lang(el)]:leading-[1.1]' : 'kit-card leading-none'}`}>{name}</h2>
}

export function Progress({ one, actions, columns = false }: ChapterProps<'progress'> & { actions?: ReactNode; columns?: boolean }) {
  const { t } = useTranslation()
  const now = ratingsOn(one.report, one.report.report_day)
  const areas = now ? areasOf(now).filter(k => progressChange(one.report, k)) : []
  const [picked, pick] = useState<AreaKey>()
  const key = picked && areas.includes(picked) ? picked : areas[0]
  if (!key) return null
  const change = progressChange(one.report, key)!
  const name = t(ATTRIBUTE_WORD[key])
  const lead = <div className="grid min-w-0 content-start gap-4">
    <p className={`m-0 ${SECTION_LABEL}`}>{t('common:yourProgress')}</p>
    <AreaName name={name} big={!!actions} />
    <Change c={change} />
  </div>
  const bands = <div data-no-swipe="" className="min-w-0">
    {/* TRAK-1097: the tiles keep a phone's two across; the box is a phone's width on every screen (520–584 px). */}
    <ReportBands report={one.report} overall={false} pine phone selected={key} title={area => t('common:areaProgress', { area })}
      onSelect={(k: BandKey) => { if (k !== 'overall') pick(k) }} />
  </div>
  return <section aria-labelledby={actions ? 'story-lead' : 'story-progress'} data-story="progress" className={columns
    ? 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-8' : 'grid content-start gap-6'}>
    {columns ? <div className="grid min-w-0 content-start gap-6">{lead}{actions}</div> : lead}
    {bands}
    {!columns && actions}
  </section>
}
