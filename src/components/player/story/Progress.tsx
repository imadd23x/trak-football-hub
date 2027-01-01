import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react'
import { chartDays } from '@/components/coach/squad/ReportBands'
import { useFit } from '@/components/player/use-fit'
import type { ChapterProps } from '@/components/player/story/chapters'
import { RowButton } from '@/components/trak/standard'
import { bandWord } from '@/lib/band-words'
import { bandOfScore, inStages, progressChange, ratingsOn, reportDate, reportSummary, type PlayerReport, type ProgressChange } from '@/lib/player-report'
import { STAGES, STAGE_COUNT, areasOf, isStage, stageColours, type AreaKey } from '@/lib/rating-areas'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { BANDS, PINE_BANDS } from '@/lib/types'
import { i18n, useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ChapterKicker, ChapterSticker } from './ReportArt'

/* TRAK-1078 (Player reports 5/12, index TRAK-1073): "What's changing in my game?", one area at a time: what its
   recorded word did since the last report day (progressChange: the words as recorded, never a reading of the score),
   the season's chart and the tiles that select the area. Selecting a tile changes all three together; the tiles' arrow
   keys only move between areas, and a tap or a swipe on the card never turns the chapter (data-no-swipe).
   TRAK-1112 (Report look 5/11): the report mockup's Progress on the mint slide: the kicker "How you're growing", a
   capital headline and one line for the skill showing, set phrases from its move and band ("Up to Good.", "Your
   technical game moved up a band since 25 Oct."), never a coach's observation the report doesn't hold; "Overall Steady
   → Good"; then a paper card with the skill's chart (its band on each report day, the word over each point, the dots
   in the band colours, the dates under them) and a tile per skill (its band and arrow; the one showing pine). Under
   740 px of story one under the other; from 740 px the words and the next step on the left, the card on the right. */

/** A report's scale (the five bands, or U12's three stages): a value's lane from the top, word and dot colour. */
function scaleOf(stages: boolean) {
  return {
    lanes: stages ? STAGE_COUNT : BANDS.length,
    lane: (v: number) => (stages ? STAGE_COUNT - 1 - v : BANDS.findIndex(b => b.word === bandOfScore(v).word)),
    word: (v: number) => (stages ? i18n.t(STAGES[v]!.word) : bandWord(bandOfScore(v).word)),
    colour: (v: number) => PINE_BANDS[(stages ? stageColours(v) : bandOfScore(v)).word as keyof typeof PINE_BANDS].color,
  }
}
type Scale = ReturnType<typeof scaleOf>

const valueOf = (report: PlayerReport, day: string | null, key: AreaKey, stages: boolean) => {
  const a = day ? ratingsOn(report, day) : null
  const v = a && inStages(a) === stages ? a[key] : null
  return typeof v === 'number' && Number.isFinite(v) && (!stages || isStage(v)) ? v : null
}

type Skill = { key: AreaKey; change: ProgressChange; now: number; steps: number }

/** The headline and the line: set phrases from the skill's move and its band, in the language showing. */
function words(skill: Skill, stages: boolean) {
  const { change: c } = skill
  const head = i18n.t(`common:progressHead_${c.way}`, { band: c.now })
  if (!('since' in c)) return { head, line: i18n.t(`common:progressLine_${c.way}`) }
  const base = stages ? 'common:progressLineStage' : 'common:progressLine'
  return { head, line: i18n.t(`${base}_${c.way}`, { subject: i18n.t(`common:skillYour_${skill.key}`), day: reportDate(c.since), count: skill.steps }) }
}

function Headline({ text }: { text: string }) {
  // TRAK-1089's fit: a long Greek word shrinks to the line instead of widening the slide.
  const ref = useFit<HTMLHeadingElement>(undefined, text)
  return <h2 ref={ref} id="story-progress" className="m-0 mt-3 min-w-0 font-kit kit-headline [@container(min-width:740px)]:mt-5">{text}</h2>
}

/** "Overall Steady → Good", the band now in a pine pill; only the band when it held or there's none before. Stages have
 *  no overall, so none. */
function Overall({ report }: { report: PlayerReport }) {
  const { t } = useTranslation()
  const { overall, overallBefore } = reportSummary(report)
  if (!overall) return null
  const now = bandWord(overall.word)
  const was = overallBefore && overallBefore.word !== overall.word ? bandWord(overallBefore.word) : null
  return <p className="m-0 mt-3 flex flex-wrap items-center gap-[7px] text-caption font-semibold [@container(min-width:740px)]:mt-5 [@container(min-width:740px)]:gap-2.5 [@container(min-width:740px)]:text-body">
    <span className="sr-only">{was ? t('common:overallFromTo', { was, now }) : t('common:overallNow', { now })}</span>
    <span aria-hidden="true">{t('coachSquad:reportOverall')}</span>
    {was && <span aria-hidden="true" className="ml-1.5 font-normal">{was}</span>}
    {was && <ArrowRight size={17} aria-hidden="true" />}
    <strong aria-hidden="true" className="rounded-full bg-report-pine px-3 py-1 text-meta font-semibold text-report-paper [@container(min-width:740px)]:text-caption">{now}</strong>
  </p>
}

/** The skill on each report day: a point in its band's lane, the word over it and the day under it, joined by a line
 *  with a soft fill under it. One report, one point. */
function Chart({ report, skill, scale, name, stages }: { report: PlayerReport; skill: AreaKey; scale: Scale; name: string; stages: boolean }) {
  const { t } = useTranslation()
  const fade = `${useId().replace(/[^\w-]/g, '')}-fade`
  const days = chartDays(report)
  const points = days.flatMap((d, i) => { const v = valueOf(report, d, skill, stages); return v == null ? [] : [{ d, i, v }] })
  const x = (i: number) => (days.length < 2 ? 191 : 53 + i * 276 / (days.length - 1))
  const y = (v: number) => 32 + scale.lane(v) * 66 / (scale.lanes - 1)
  // shortcut: past four points only the ends and each change of word are written, so words don't overlap; a season
  // of many reports could still crowd its dates, upgrade to a scrolling chart if one ever does.
  const shown = (n: number) => points.length <= 4 || n === 0 || n === points.length - 1 || scale.word(points[n]!.v) !== scale.word(points[n - 1]!.v)
  const line = points.map(p => `${x(p.i)},${y(p.v)}`).join(' ')
  return <svg viewBox="0 0 382 148" role="img" overflow="visible"
    aria-label={t('coachSquad:reportChart', { area: name, points: points.map(p => `${reportDate(p.d)} ${scale.word(p.v)}`).join(', ') })}
    className="mx-auto mb-3.5 mt-1 block max-h-[140px] w-full text-body [@container(min-width:740px)]:mb-6 [@container(min-width:740px)]:mt-[5px] [@container(min-width:740px)]:max-h-[200px] [@container(min-width:740px)]:text-meta">
    <defs>
      <linearGradient id={fade} x1="0" x2="0" y1="0" y2="1">
        <stop style={{ stopColor: 'rgb(var(--t-report-mint))', stopOpacity: 0.75 }} />
        <stop offset="1" style={{ stopColor: 'rgb(var(--t-report-mint))', stopOpacity: 0.05 }} />
      </linearGradient>
    </defs>
    {Array.from({ length: scale.lanes }, (_, lane) => 32 + lane * 66 / (scale.lanes - 1)).map(ly =>
      <path key={ly} d={`M15 ${ly}h352`} className="stroke-report-pine" opacity=".14" strokeDasharray="3 5" />)}
    {points.length > 1 && <>
      <polygon points={`${x(points[0]!.i)},121 ${line} ${x(points.at(-1)!.i)},121`} fill={`url(#${fade})`} />
      <polyline points={line} className="stroke-report-pine" strokeWidth="3" strokeLinejoin="round" fill="none" />
    </>}
    {points.map((p, n) => <g key={p.d} transform={`translate(${x(p.i)},${y(p.v)})`} className="fill-report-ink" textAnchor="middle">
      {shown(n) && <text y="-16" fontWeight="600">{scale.word(p.v)}</text>}
      <circle r="7" style={{ fill: scale.colour(p.v) }} className="stroke-report-paper" strokeWidth="3" />
      {shown(n) && <text y={140 - y(p.v)}>{reportDate(p.d)}</text>}
    </g>)}
  </svg>
}

const TREND = { up: ArrowUpRight, down: ArrowDownRight, same: ArrowRight } as const

/** A skill's tile: its name and arrow (up, down or level against the last report, said for a screen reader), then its
 *  band with the band's dot. The one showing is pine. */
function Tile({ skill, name, scale, on, onSelect }: {
  skill: Skill; name: string; scale: Scale; on: boolean; onSelect: () => void
}) {
  const { t } = useTranslation()
  const c = skill.change
  const Trend = 'since' in c ? TREND[c.way] : null
  const said = !('since' in c) ? null
    : c.way === 'same' ? t('coachSquad:reportSame') : t(c.way === 'up' ? 'coachSquad:reportUp' : 'coachSquad:reportDown', { band: c.was })
  return <RowButton data-key={skill.key} aria-pressed={on} onClick={onSelect}
    className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)_auto] content-start items-start gap-x-1.5 gap-y-1 rounded-xl border p-3 text-left [@container(min-width:740px)]:p-3.5 [@media(max-width:379px)]:px-1.5 [@media(max-width:379px)]:py-2',
      on ? 'border-report-pine bg-report-pine text-report-paper' : 'border-report-ink/20 hover:shadow-[0_0_0_1.5px_rgb(var(--t-report-pine))]')}>
    {/* TRAK-1100: the whole name, never "…": it wraps at its space (Φυσική κατάσταση), a long word with a hyphen. Under
        380 px the arrow moves down beside the band, so Εργατικότητα keeps its line. */}
    <span className="min-w-0 hyphens-auto break-words text-caption font-medium leading-tight [@media(max-width:379px)]:col-span-2 [@media(max-width:379px)]:text-meta">{name}</span>
    {Trend && <Trend size={17} aria-hidden="true" className="col-start-2 row-start-1 shrink-0 [@media(max-width:379px)]:row-start-2 [@media(max-width:379px)]:self-center" />}
    {said && <span className="sr-only">{said}</span>}
    <span className="col-span-2 col-start-1 row-start-2 flex min-w-0 items-center gap-2 text-body font-semibold tracking-[-.025em] [@container(min-width:740px)]:text-heading [@media(max-width:379px)]:col-span-1 [@media(max-width:379px)]:text-caption">
      <i aria-hidden="true" className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1.4px_rgb(var(--t-report-paper))]" style={{ background: scale.colour(skill.now) }} />
      <span className="min-w-0 break-words">{c.now}</span>
    </span>
  </RowButton>
}

export function Progress({ one, actions }: ChapterProps<'progress'> & { actions?: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  const [picked, pick] = useState<AreaKey>()
  const r = one.report
  const now = ratingsOn(r, r.report_day)
  const stages = !!now && inStages(now)
  const scale = scaleOf(stages)
  const skills: Skill[] = (now ? areasOf(now) : []).flatMap(key => {
    const change = progressChange(r, key), v = valueOf(r, r.report_day, key, stages)
    if (!change || v == null) return []
    const b = valueOf(r, r.last_report_day, key, stages)
    return [{ key, change, now: v, steps: b == null ? 0 : Math.abs(scale.lane(v) - scale.lane(b)) }]
  })
  const skill = skills.find(s => s.key === picked) ?? skills[0]
  if (!skill) return null
  const name = (key: AreaKey) => t(ATTRIBUTE_WORD[key])
  const said = words(skill, stages)

  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = skills.indexOf(skill)
    const next = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: skills.length - 1 } as Record<string, number>)[e.key]
    if (next === undefined) return
    e.preventDefault()
    const k = skills[(next + skills.length) % skills.length]!.key
    pick(k)
    e.currentTarget.querySelector<HTMLElement>(`[data-key="${k}"]`)?.focus()
  }

  return <section aria-labelledby={`${id}-kicker`} data-story="progress"
    className="grid min-w-0 gap-3.5 [@container(min-width:740px)]:grid-cols-[48%_48%] [@container(min-width:740px)]:grid-rows-[1fr_auto_auto_1fr] [@container(min-width:740px)]:justify-between [@container(min-width:740px)]:gap-0">
    <div className="grid min-w-0 content-start [@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-2">
      <ChapterKicker chapter="progress" id={`${id}-kicker`}>{t('common:howYoureGrowing')}</ChapterKicker>
      <div aria-live="polite">
        <div key={skill.key} className="grid min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
          <Headline text={said.head} />
          <p className="m-0 mt-2.5 max-w-[44ch] text-body leading-[1.4] [text-wrap:pretty] [@container(min-width:740px)]:mt-[22px] [@container(min-width:740px)]:max-w-[39ch] [@container(min-width:740px)]:text-heading [@container(min-width:740px)]:leading-[1.45]">{said.line}</p>
          {skill.change.hint && <p className="m-0 mt-1.5 text-caption opacity-80">{skill.change.hint}</p>}
        </div>
      </div>
      <Overall report={r} />
    </div>
    <div data-no-swipe="" className="min-w-0 rounded-2xl bg-report-paper p-4 shadow-[0_6px_0_rgb(var(--t-report-ink)/0.12)] [@container(min-width:740px)]:col-start-2 [@container(min-width:740px)]:row-span-full [@container(min-width:740px)]:self-center [@container(min-width:740px)]:p-[clamp(20px,2.3cqw,36px)]">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h3 className="m-0 min-w-0 text-card font-semibold tracking-[-.04em] text-report-ink">{t('common:areaProgress', { area: name(skill.key) })}</h3>
          <ChapterSticker chapter="progress" className="w-[34px] [@container(min-width:740px)]:w-[46px]" />
        </div>
        <Chart key={skill.key} report={r} skill={skill.key} scale={scale} name={name(skill.key)} stages={stages} />
      </div>
      {/* The mockup's toggles, one pressed: TRAK-983 keeps tab rows to the coach's report. The arrow keys move between them. */}
      <div role="group" aria-label={t('coachSquad:reportBands')} onKeyDown={onKeys} className="grid grid-cols-2 gap-2">
        {skills.map(s => <Tile key={s.key} skill={s} name={name(s.key)} scale={scale} on={s === skill} onSelect={() => pick(s.key)} />)}
      </div>
    </div>
    {actions && <div className="[@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-3 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}
