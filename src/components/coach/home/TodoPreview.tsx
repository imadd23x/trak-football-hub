import type { ReactNode } from 'react'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useGameEvaluation, useGamePlan, useGamePlayers } from '@/components/coach/games/useGames'
import { useRosterPlayers } from '@/components/coach/squad/useSquadRoster'
import { useHere, useNotes, usePlan, useRegisters } from '@/components/coach/training/useTraining'
import { fromSaved, plannedMinutes, practiceLine } from '@/lib/training/plans'
import { THEME_WORD } from '@/lib/event-edit'
import { trainingThemesFrom } from '@/lib/training-theme'
import { useTranslation } from '@/lib/i18n'
import { linesOf, shortNames } from '@/lib/games/plan-preview'
import { motionTokens } from '@/components/arc/motion-tokens'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-609 (New Home 3/8, spec TRAK-606): a to-do's Preview dropdown, in place of a View button (Kostas, 26 Nov). It
   reads only when opened, and only what the coach already sees: a training's parts and minutes, a match's formation,
   line-up and goals, a training's Notes, a match's evaluation. */

export type PreviewKind = 'training-plan' | 'match-plan' | 'notes' | 'evaluation'

export function TodoPreview({ kind, eventId, themes }: { kind: PreviewKind; eventId: string; themes?: readonly string[] }) {
  if (kind === 'training-plan') return <TrainingPlan eventId={eventId} themes={themes ?? []} />
  if (kind === 'match-plan') return <MatchPlan eventId={eventId} />
  if (kind === 'notes') return <Notes eventId={eventId} />
  return <Evaluation eventId={eventId} />
}

/** TRAK-1058: a white card as wide as the row, like the match plan's. From a tablet the names share one column as wide as the
 *  longest, so none wraps and what follows lines up; on a phone each name sits above its value. */
function Box({ label, children }: { label: string; children: ReactNode }) {
  return <dl aria-label={label} className="mt-3 rounded-xl border border-line bg-surface px-4 py-1.5 text-ink tablet:grid tablet:grid-cols-[fit-content(40%)_minmax(0,1fr)_auto] tablet:gap-x-6 laptop:px-5">{children}</dl>
}
function Row({ name, value, end }: { name: string; value: ReactNode; end?: ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-line-soft py-2.5 first:border-t-0 tablet:col-span-3 tablet:grid-cols-subgrid tablet:items-baseline tablet:gap-x-6">
    <dt className="text-caption text-ink-3 [overflow-wrap:anywhere]">{name}</dt>
    <dd className="col-start-1 min-w-0 font-medium [overflow-wrap:anywhere] tablet:col-start-2">{value}</dd>
    {end && <dd className="col-start-2 row-span-2 row-start-1 self-center whitespace-nowrap text-right tabular-nums text-ink-2 tablet:col-start-3 tablet:row-span-1 tablet:self-auto">{end}</dd>}
  </div>
}
function Waiting({ query, what }: { query: { isError: boolean; refetch: () => unknown }; what: string }) {
  const { t } = useTranslation()
  return query.isError ? <div className="mt-2"><LoadError what={what} onRetry={() => void query.refetch()} /></div>
    : <LoadingSkeleton label={t('coachHome:previewLoading')} lines={2} className="mt-3 rounded-xl bg-raised p-3" />
}

function TrainingPlan({ eventId, themes }: { eventId: string; themes: readonly string[] }) {
  const { t } = useTranslation()
  // TRAK-635: the training's themes in words, not their stored keys.
  const themeWords = trainingThemesFrom(themes).map(key => t(THEME_WORD[key])).join(', ')
  const plan = usePlan(eventId)
  if (!plan.data) return <Waiting query={plan} what={t('coachHome:planWhat')} />
  const practices = fromSaved(plan.data.practices)
  return <Box label={t('coachHome:previewPlan')}>
    {practices.map((practice, i) => <Row key={i} name={practice.part || t('coachHome:previewPart', { n: i + 1 })} value={practice.part ? practice.name : practiceLine(practice)}
      end={t('coachHome:minutes', { count: practice.minutes })} />)}
    <Row name={t('coachHome:previewTotal')} value={<span className="font-normal text-ink-3">{themeWords}</span>} end={<span className="font-semibold text-ink">{t('coachHome:minutes', { count: plannedMinutes(practices) })}</span>} />
  </Box>
}

/** TRAK-947 (Tarek's mockup, 21 Dec): the plan at a glance. The starters by first name under their line of the formation,
 *  the formation beside them; the bench and its count, and the match goals numbered, beside them on a tablet or laptop
 *  and under them on a phone. Each part fades in a step after the one before (Arc's item stagger, 200 ms fades). */
function MatchPlan({ eventId }: { eventId: string }) {
  const { t } = useTranslation()
  const plan = useGamePlan(eventId)
  const players = useGamePlayers(eventId)
  const roster = useRosterPlayers()
  if (plan.data === undefined || !players.data || !roster.data) return <Waiting query={plan.isError ? plan : players.isError ? players : roster} what={t('coachHome:planWhat')} />
  const goals = Array.isArray(plan.data?.goals) ? (plan.data!.goals as { title?: string }[]).map(g => shownObjective(g.title?.trim())).filter(Boolean) as string[] : []
  // A player since taken off the roster has no name to show, so isn't listed.
  const names = shortNames(roster.data, players.data.map(p => p.squad_player_id))
  const named = players.data.filter(p => names.has(p.squad_player_id))
  // As the players read it (lib/games/share): a starter without a place isn't on the pitch; the bench in name order.
  const starters = new Map(named.filter(p => p.role === 'starter' && p.slot != null).map(p => [p.slot!, names.get(p.squad_player_id)!]))
  const bench = named.filter(p => p.role === 'bench').map(p => names.get(p.squad_player_id)!).sort((a, b) => a.localeCompare(b))
  const formation = plan.data?.formation ?? null
  const lines = linesOf(formation, starters)
  const side = bench.length > 0 || goals.length > 0
  let step = 0
  return <div role="group" aria-label={t('coachHome:previewPlan')}
    className={`mt-3 grid gap-4 rounded-xl border border-line bg-surface p-4 text-ink laptop:p-5 ${side ? 'tablet:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] tablet:gap-6' : ''}`}>
    <div className="min-w-0">
      <div className={`flex items-center justify-between gap-3 ${ARRIVE}`} style={after(step++)}>
        <h3 className="text-body font-semibold">{t((plan.data?.format ?? 11) === 11 ? 'coachHome:previewStartingXI' : 'coachHome:previewStarting')}</h3>
        {formation && <span className="flex-none rounded-sm bg-brand px-2.5 py-1 font-kit kit-row leading-none text-on-brand">
          <span className="sr-only">{t('coachHome:formation')} </span>{formation}
        </span>}
      </div>
      {/* From a tablet the words share one column as wide as the longest (Greek's Τερματοφύλακας), so the names line up. */}
      {lines.length ? <dl className="mt-2 tablet:grid tablet:grid-cols-[max-content_minmax(0,1fr)] tablet:gap-x-4">
        {lines.map((line, i) => <div key={i} style={after(step++)}
          className={`grid gap-1.5 border-t border-line-soft py-2.5 first:border-t-0 tablet:col-span-2 tablet:grid-cols-subgrid tablet:items-center tablet:gap-x-4 ${ARRIVE}`}>
          {line.word && <dt className="text-caption text-ink-3">{t(LINE_WORD[line.word])}</dt>}
          <dd className={line.word ? '' : 'tablet:col-span-2'}>{line.names.length ? <Names names={line.names} /> : <span className="text-caption text-ink-3">{t('coachHome:previewNone')}</span>}</dd>
        </div>)}
      </dl> : <p className={`mt-2 text-caption text-ink-3 ${ARRIVE}`} style={after(step++)}>{t('coachHome:previewNone')}</p>}
    </div>
    {side && <div className="grid min-w-0 content-start gap-4 border-t border-line-soft pt-4 tablet:border-l tablet:border-t-0 tablet:pl-6 tablet:pt-0">
      {bench.length > 0 && <section className={ARRIVE} style={after(step++)}>
        <h3 className="flex flex-wrap items-baseline gap-x-2 text-body font-semibold">{t('common:bench')}
          <span className="text-caption font-normal text-ink-3">{t('coachHome:playersCount', { count: bench.length })}</span></h3>
        <Names names={bench} quiet className="mt-2" />
      </section>}
      {goals.length > 0 && <section className={`${bench.length ? 'border-t border-line-soft pt-4' : ''} ${ARRIVE}`} style={after(step++)}>
        <h3 className="text-body font-semibold">{t('coachHome:previewGoals')}</h3>
        <ol className="mt-2 grid gap-2">{goals.map((goal, i) => <li key={i} className="flex items-start gap-2.5">
          <span aria-hidden="true" className="grid size-6 flex-none place-items-center rounded-full bg-raised text-note font-semibold tabular-nums">{i + 1}</span>
          <span className="min-w-0 pt-0.5 [overflow-wrap:anywhere]">{goal}</span>
        </li>)}</ol>
      </section>}
    </div>}
  </div>
}

const ARRIVE = 'animate-in fade-in-0 fill-mode-both duration-200 motion-reduce:animate-none'
const after = (step: number) => ({ animationDelay: `${Math.round(step * motionTokens.stagger.item * 1000)}ms` })
// The line's word, in the words Squad already uses for its groups.
const LINE_WORD = { Goalkeeper: 'coachSquad:positionGoalkeeper', Defender: 'coachSquad:groupDEF', Midfielder: 'coachSquad:groupMID', Forward: 'coachHome:previewForwards' } as const

function Names({ names, quiet = false, className = '' }: { names: string[]; quiet?: boolean; className?: string }) {
  return <ul className={`flex flex-wrap gap-1.5 ${className}`}>
    {names.map((name, i) => <li key={i} className={`max-w-full rounded-sm px-2 py-1 text-caption font-medium [overflow-wrap:anywhere] ${quiet ? 'bg-ground text-ink-2' : 'bg-raised text-ink'}`}>{name}</li>)}
  </ul>
}

function Notes({ eventId }: { eventId: string }) {
  const { t } = useTranslation()
  const notes = useNotes()
  const registers = useRegisters()
  const sessionId = registers.data?.get(eventId)
  const here = useHere(sessionId ? [sessionId] : [])
  if (!notes.data || !registers.data) return <Waiting query={notes.isError ? notes : registers} what={t('coachHome:notesWhat')} />
  const note = notes.data.get(eventId)
  const again = note?.again ? t(`coachTraining:${({ yes: 'againYes', changes: 'againChanges', no: 'againNo' } as const)[note.again]}`) : null
  const came = sessionId ? here.data?.get(sessionId) : undefined
  return <Box label={t('coachHome:previewNotes')}>
    {came !== undefined && <Row name={t('coachHome:previewCame')} value={t('coachHome:previewCameCount', { count: came })} />}
    {note?.note && <Row name={t('coachHome:previewNote')} value={note.note} />}
    <Row name={t('coachHome:previewAgain')} value={again ?? t('coachHome:previewSkipped')} />
  </Box>
}

function Evaluation({ eventId }: { eventId: string }) {
  const { t } = useTranslation()
  const evaluation = useGameEvaluation(eventId)
  if (!evaluation.data) return <Waiting query={evaluation} what={t('coachHome:evaluationWhat')} />
  const { evaluation: saved, players } = evaluation.data
  const score = saved && saved.our_score !== null && saved.their_score !== null ? `${saved.our_score}–${saved.their_score}` : '–'
  return <Box label={t('coachHome:previewEvaluation')}>
    <Row name={t('coachHome:previewScore')} value={score} />
    <Row name={t('coachHome:previewPlayed')} value={t('coachHome:previewPlayedCount', { count: players.filter(p => p.played).length })} />
  </Box>
}
