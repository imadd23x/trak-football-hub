import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { usePlayerObjectives } from '@/components/coach/season-plan/usePlayerObjectives'
import { useObjectiveProgress } from '@/components/coach/season-plan/useObjectiveProgress'
import { useSquadEvaluations } from '@/components/coach/season-plan/useEvaluation'
import { gameTitle, gameWhen } from '@/components/coach/games/useGames'
import { latestProgress, progressGroups, progressLabel, type PlayerProgress } from '@/lib/objective-progress'
import { matchOutcome, resultCounts } from '@/lib/games/results'
import { dateTag, loadSeasonObjectives, seasonObjectivesKey, type SeasonObjective, type SeasonPlan } from '@/lib/season-plan'
import { measureObjectives } from '@/lib/season-objective-measure'
import { evalDay, evaluationDates, rhythmOf, rhythmText } from '@/lib/evaluation'
import { rulerWeeks, type RulerWeek } from '@/lib/season-plan-page'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'
import { useMatchPlans, useSquadMatches } from './useSquadMatches'

/* TRAK-923 (Coach reimagined 2/6, mockup 19 Dec): what a shared season plan's row on Home opens to. The report line in
   pine (one point per report day: sent white, the due one yellow, coming ones outlined, today a small white dot); the
   season objectives, each with a block per match that measured it; Results, the season's count and the last four
   matches as cards, then All results; and Player objectives, four groups of faces, each face opening the season plan
   with that player. TRAK-551's Needs your attention stays, under the season objectives. Status words have no box
   (TRAK-915). */
const H = 'text-[17px] font-semibold text-ink'
const KIT = 'font-kit font-normal leading-none'
const LAST_RESULTS = 4

export function PlanDropdown({ coachId, squad, plan, onOpenPlayer }: {
  coachId: string; squad: string; plan: SeasonPlan
  /** Opens the season plan with this player picked. */
  onOpenPlayer: (playerId: string) => void
}) {
  const { t } = useTranslation()
  const objectives = useQuery({ queryKey: seasonObjectivesKey(coachId, plan.id), queryFn: () => loadSeasonObjectives(plan.id) })
  const roster = useSquadRoster({ everySquad: true })
  const held = usePlayerObjectives(coachId)
  const progress = useObjectiveProgress(coachId)
  const evaluation = useSquadEvaluations(coachId, [squad])
  const matches = useSquadMatches(squad, plan)
  const matchPlans = useMatchPlans(coachId, matches.published.map(game => game.id))
  if (objectives.error || roster.error || held.error || progress.error || matches.error || matchPlans.error || evaluation.failed) {
    return <LoadError what={t('seasonPlan:howSeasonGoingWhat')} onRetry={() => {
      void objectives.refetch(); roster.retry(); void held.refetch(); void progress.refetch(); matches.retry(); void matchPlans.refetch(); evaluation.retry()
    }} />
  }
  if (objectives.isPending || roster.isPending || held.isPending || progress.isPending || matches.isPending || !evaluation.ready
    || (matches.published.length > 0 && matchPlans.isPending)) {
    return <LoadingSkeleton label={t('seasonPlan:loadingHowSeasonGoing')} lines={3} />
  }
  const mine = evaluation.list.find(e => e.squad === squad)
  const inSquad = roster.players.filter(p => p.age_group?.trim() === squad && !roster.consentPending.has(p.id))
  const groups = progressGroups(inSquad, id => held.of(id).map(o => o.id), latestProgress(progress.data ?? []))
  return <div className="grid gap-5">
    {plan.starts_on && plan.ends_on && <ReportLine startsOn={plan.starts_on} endsOn={plan.ends_on} every={rhythmOf(plan).every}
      today={evaluation.today} lastSent={mine?.lastDueOn ?? null} sharedOn={mine?.sharedOn ?? evaluation.today} />}
    <Objectives objectives={objectives.data ?? []} matches={matches} plans={matchPlans.data} />
    {matches.on && <Results matches={matches} />}
    <section aria-labelledby={`plan-players-${squad}`} className="grid gap-4 border-t border-line pt-5">
      <h3 id={`plan-players-${squad}`} className={H}>{t('seasonPlan:playerObjectivesTitle')}</h3>
      <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 laptop:grid-cols-4">
        {groups.map(group => <li key={group.key} data-group={group.key} className="grid content-start gap-2.5">
          <span className="flex items-center gap-2 text-[15px] text-ink-2">
            <i aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: DOT[group.key] }} />
            {progressLabel(group.key)}<b className={`${KIT} text-2xl text-ink`}>{group.players.length}</b>
          </span>
          {group.players.length > 0 && <span className="flex flex-wrap gap-1.5">{group.players.map(p => (
            <button key={p.id} type="button" title={p.player_name} aria-label={t('seasonPlan:openPlayerObjectives', { name: p.player_name })}
              onClick={() => onOpenPlayer(p.id)} className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <PlayerFace name={p.player_name} playerId={p.id} size="md" aria-hidden="true" />
            </button>))}
          </span>}
        </li>)}
      </ul>
    </section>
  </div>
}

/** Each group's dot: red, yellow, green and grey (TRAK-903: yellow, never amber). */
const DOT: Record<PlayerProgress['status'], string> = {
  not_yet: 'rgb(var(--t-danger))', some_progress: 'rgb(var(--t-attention))', on_track: 'rgb(var(--t-success))', unrated: 'rgb(var(--t-ink-3))',
}

/** As TRAK-924's ruler names its months. */
const monthName = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(dateTag(), { month: 'short' }).replace('.', '').slice(0, 3)
const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000

/** The season's report days on one line, from TRAK-924's weeks so the two never disagree. A point's place is its day's
 *  place in the season. On a phone every other month is named, and Report due is Due. */
function ReportLine({ startsOn, endsOn, every, today, lastSent, sharedOn }: {
  startsOn: string; endsOn: string; every: ReturnType<typeof rhythmOf>['every']; today: string; lastSent: string | null; sharedOn: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const weeks = rulerWeeks({ startsOn, endsOn, days: evaluationDates({ startsOn, endsOn, every }), lastSent, sharedOn, today })
  const reports = weeks.filter((w): w is RulerWeek & { report: NonNullable<RulerWeek['report']> } => !!w.report)
  const sent = reports.filter(w => w.kind === 'sent').length
  const firstDue = reports.find(w => w.kind === 'due')
  const [start, span] = [dayNumber(startsOn), Math.max(1, dayNumber(endsOn) - dayNumber(startsOn))]
  const place = (iso: string) => Math.min(100, Math.max(0, ((dayNumber(iso) - start) / span) * 100))
  const at = (iso: string) => `${place(iso)}%`
  const months = weeks.flatMap(w => (w.month ? [w.month] : []))
  return <section aria-labelledby={id} className="arc grid gap-5 rounded-2xl bg-brand px-4 pb-4 pt-5 text-on-brand laptop:px-7 laptop:pb-6 laptop:pt-6">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h3 id={id} className="text-[17px] font-semibold">{t('seasonPlan:reportRhythm', { rhythm: rhythmText(every, endsOn) })}</h3>
      <p className="flex items-baseline gap-1.5 text-sm text-on-brand/70">
        <b className={`${KIT} text-[34px] text-on-brand`}>{t('seasonPlan:objWorked', { worked: sent, count: reports.length })}</b>{t('seasonPlan:reportsSentWord')}
      </p>
    </div>
    <div className="relative mx-3 h-[72px]">
      <span aria-hidden="true" className="absolute inset-x-0 top-[7px] h-0.5 rounded-full bg-on-brand/25" />
      <span aria-hidden="true" className="absolute left-0 top-[7px] h-0.5 rounded-full bg-on-brand" style={{ width: at(today) }} />
      <ol aria-label={t('seasonPlan:rulerAria')} className="m-0 list-none p-0">
        {reports.map(w => {
          const tip = t('seasonPlan:rulerReport', { n: w.report.n, day: evalDay(w.report.day) })
          return <li key={w.report.day} title={tip} data-report={w.kind} style={{ left: at(w.report.day) }}
            className="absolute top-0 grid -translate-x-1/2 justify-items-center gap-2">
            <span className="sr-only">{`${tip} · ${t(`seasonPlan:rulerKind_${w.kind}` as 'seasonPlan:rulerKind_sent')}`}</span>
            <i aria-hidden="true" className={`block size-4 rounded-full ${POINT[w === firstDue ? 'due' : w.kind]}`} />
            {/* As TRAK-924's ruler: near either end of the season the label keeps inside the card, drawn over the number beside it. */}
            {w === firstDue
              ? <span aria-hidden="true" className={`absolute top-6 z-[1] whitespace-nowrap rounded-full bg-attention px-1 text-[11px] font-semibold leading-5 text-on-attention laptop:px-2 laptop:text-xs ${
                place(w.report.day) < 12 ? 'left-0' : place(w.report.day) > 88 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>
                <span className="laptop:hidden">{t('seasonPlan:rulerDueShort')}</span><span className="hidden laptop:inline">{t('seasonPlan:rulerDue')}</span>
              </span>
              : <span aria-hidden="true" className="text-xs tabular-nums leading-5 text-on-brand/80">{w.report.n}</span>}
          </li>
        })}
      </ol>
      <span aria-hidden="true" title={evalDay(today)} className="absolute top-[4px] size-2 -translate-x-1/2 rounded-full bg-on-brand" style={{ left: at(today) }} />
      {months.map((m, i) => <span key={m} aria-hidden="true" style={{ left: at(m) }}
        className={`absolute bottom-0 whitespace-nowrap text-xs text-on-brand/60 ${i % 2 ? '' : 'hidden laptop:block'}`}>{monthName(m)}</span>)}
    </div>
  </section>
}
const POINT: Record<string, string> = {
  sent: 'bg-on-brand', due: 'bg-attention ring-2 ring-on-brand', coming: 'border-2 border-on-brand/60 bg-brand', past: 'bg-on-brand/35',
}

function Objectives({ objectives, matches, plans }: {
  objectives: SeasonObjective[]; matches: ReturnType<typeof useSquadMatches>; plans: ReturnType<typeof useMatchPlans>['data']
}) {
  const { t } = useTranslation()
  const id = useId()
  const measures = matches.on ? measureObjectives(objectives.map(o => o.id), matches.published.map(game => ({
    eventId: game.id, startsAt: game.starts_at, goals: plans?.get(game.id)?.goals, planWorked: plans?.get(game.id)?.planWorked ?? null,
  }))) : null
  const stuck = objectives.filter(o => measures?.get(o.id)?.stuck)
  return <section aria-labelledby={id} className="grid gap-3 rounded-2xl bg-raised p-5 laptop:px-6">
    <h3 id={id} className={H}>{t('seasonPlan:seasonObjectives')}</h3>
    {objectives.length === 0 ? <p className="text-sm text-ink-3">{t('seasonPlan:noneSelected')}</p>
      : <ul className="m-0 grid list-none divide-y divide-line p-0">{objectives.map(o => {
        const m = measures?.get(o.id)
        return <li key={o.id} className="grid gap-2 py-3.5 first:pt-0 last:pb-0">
          <span className="text-base font-medium text-ink">{shownObjective(o.title)}</span>
          {measures && (m?.matches ? <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span aria-hidden="true" className="flex flex-wrap gap-1">{Array.from({ length: m.matches }, (_, i) =>
              <i key={i} className={`size-3 rounded-[3px] ${i < m.worked ? 'bg-brand' : 'bg-line'}`} />)}</span>
            <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap text-[13.5px] text-ink-2">
              <b className={`${KIT} text-[21px] text-ink`}>{t('seasonPlan:objWorked', { worked: m.worked, count: m.matches })}</b>{t('seasonPlan:objWorkedWord')}
            </span>
          </span> : <span className="text-sm text-ink-3">{t('seasonPlan:noMatchYet')}</span>)}
        </li>
      })}</ul>}
    {/* TRAK-551: kept. A white tile with the yellow of everything waiting on the coach down its left edge. */}
    {stuck.length > 0 && <div role="status" className="grid grid-cols-[4px_minmax(0,1fr)] gap-3 rounded-[10px] bg-surface p-3">
      <span aria-hidden="true" className="rounded" style={{ background: 'rgb(var(--t-attention))' }} />
      <div className="grid gap-0.5">
        <h4 className="text-sm font-medium text-ink">{t('seasonPlan:needsAttention')}</h4>
        {stuck.map(o => <p key={o.id} className="text-sm text-ink-2">{t('seasonPlan:didntWorkLastTwo', { title: shownObjective(o.title) })}</p>)}
      </div>
    </div>}
  </section>
}

const OUTCOME_COLOUR = { success: 'text-success', neutral: 'text-ink-2', danger: 'text-danger' } as const

/** The season's count, then the last four published matches as cards and All results. On a phone they scroll sideways. */
function Results({ matches }: { matches: ReturnType<typeof useSquadMatches> }) {
  const { t } = useTranslation()
  const id = useId()
  const counts = resultCounts(matches.published.map(game => matches.scores(game.id)))
  const card = 'grid w-[152px] flex-none snap-start gap-1 rounded-2xl p-4 laptop:w-auto'
  return <section aria-labelledby={id} className="grid min-w-0 gap-3">
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
      <h3 id={id} className={H}>{t('seasonPlan:results')}</h3>
      {(['won', 'drawn', 'lost'] as const).map(k => <span key={k} className="inline-flex items-baseline gap-1.5 text-sm text-ink-2">
        <b className={`${KIT} text-[28px] text-ink`}>{counts[k]}</b>{t(`seasonPlan:results_${k}`)}
      </span>)}
    </div>
    {matches.published.length === 0 ? <p className="text-sm text-ink-3">{t('seasonPlan:noPublishedMatch')}</p>
      : <ul className="-mx-1 m-0 flex list-none snap-x gap-3 overflow-x-auto p-1 laptop:mx-0 laptop:grid laptop:grid-cols-5 laptop:overflow-visible laptop:p-0">
        {matches.published.slice(0, LAST_RESULTS).map(game => {
          const scores = matches.scores(game.id), outcome = matchOutcome(scores.ourScore, scores.theirScore)
          return <li key={game.id} className={`${card} bg-raised`}>
            <span className="text-[13px] text-ink-3">{gameWhen(game).day}</span>
            <span className="truncate text-[15px] font-medium text-ink">{gameTitle(game)}</span>
            <span className="mt-1 flex items-end justify-between gap-2">
              <b className={`${KIT} text-[34px] text-ink`}>{outcome.score ?? '–'}</b>
              <span className={`text-sm font-semibold ${OUTCOME_COLOUR[outcome.tone]}`}>{outcome.word}</span>
            </span>
          </li>
        })}
        <li className="flex flex-none snap-start">
          <Link to="/coach/matches/past"
            className={`${card} content-center justify-items-center border border-line bg-surface hover:bg-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
            <b className={`${KIT} text-[34px] text-ink`}>{matches.published.length}</b>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-ink">{t('seasonPlan:allResults')}<ChevronRight size={15} aria-hidden="true" /></span>
          </Link>
        </li>
      </ul>}
  </section>
}
