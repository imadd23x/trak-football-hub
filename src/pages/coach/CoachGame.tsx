import { StatusPill } from '@/components/trak/standard/StatusPill'
import { mistTone } from '@/components/coach/pitch-ready'
import { TOP_BAR as RAIL_TOP_BAR } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { useTranslation } from '@/lib/i18n'
import { MATCH_WORD } from '@/lib/games/match-words'
import { shown } from '@/lib/squad/trait-words'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import type { UseQueryResult } from '@tanstack/react-query'
import { format } from 'date-fns'
import { CalendarDays, Check, ClipboardCheck, Clock, MapPin, Save, Share, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import type { EventRow } from '@/lib/coach-events'
import { STATE, fullTime, gameState, type GameTab } from '@/lib/games/loop'
import { formToPlan, planToForm, type PlanForm } from '@/lib/games/plan'
import { planParts } from '@/lib/games/share'
import { withReported } from '@/lib/games/lineup'
import { evaluationToForm, type EvaluationForm } from '@/lib/games/evaluation'
import type { Tables } from '@/integrations/supabase/types'
import { gameTitle, gameWhen, useGame, useGameEvaluation, useGamePlan, useGamePlanChanges, useGamePlayers, useGameShares, useWhoCanCome } from '@/components/coach/games/useGames'
import { GamePlan, useGamePlanDraft } from '@/components/coach/games/GamePlan'
import { Evaluation, evaluationLineUp, useEvaluationDraft } from '@/components/coach/games/Evaluation'
import { EventLogistics } from '@/components/coach/EventLogistics'
import { useDraftActions } from '@/components/coach/useDraftActions'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { LoadError, ONE_COLUMN, WIDE_COLUMN } from '@/components/trak'
import { Badge } from '@/components/arc/badge/badge'
import { PageHeader, PageHeaderPanel, type PageHeaderAction, type PageHeaderTab } from '@/components/arc/blocks/page-header/page-header'
import { Arriving } from '@/components/trak/Outline'
import { EventPageOutline } from '@/components/coach/EventOutlines'
import { venueName } from '@/lib/venue-link'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-283 (Games 1/8): a game's page. Its header says where it is in the loop; Logistics, Game plan and
   Evaluation are peer panels of the one game, and the panel lives in the URL (?tab=). TRAK-284 to
   TRAK-286: the Game plan (GamePlan). TRAK-288: the Evaluation, from full time.
   Match header (Imad, 6 Nov, Concept A): Arc's Page header over the three tabs. The match's name and state, when and
   where, the squad; Save draft, Review & share and a "…" menu at the top right; the top row and the tabs stay pinned
   as the page scrolls. Save draft saves the draft on screen: the plan until kick-off, the evaluation from full time
   until it's published. Review & share opens the plan's last step, Review & publish the evaluation's. */

/* TRAK-407: each label is a word key, read in the language showing. */
const TABS = [
  { id: 'logistics', label: 'coachMatches:actLogistics' }, { id: 'plan', label: 'coachHome:gamePlan' }, { id: 'evaluation', label: 'nav:evaluation' },
] as const satisfies readonly { id: GameTab; label: string }[]
/** The laptop's top bar (Arc's sidebar rail) is pinned above the page; the header pins under it. */
const TOP_BAR = `${RAIL_TOP_BAR}px`
const icon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
const metaIcon = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const
type Plan = UseQueryResult<Tables<'game_plans'> | null>
type Players = UseQueryResult<Pick<Tables<'game_plan_players'>, 'squad_player_id' | 'role' | 'slot' | 'job' | 'note' | 'context' | 'expectation'>[]>
type Evaluated = ReturnType<typeof useGameEvaluation>
/** The tab the address opens. */
const tabOf = (params: URLSearchParams): GameTab => TABS.find(entry => entry.id === params.get('tab'))?.id ?? 'logistics'

export default function CoachGame() {
  const { eventId } = useParams()
  const [params] = useSearchParams()
  const { t } = useTranslation()
  const game = useGame(eventId)
  // Read beside the game, so the header's state never flips from "No plan" once the draft arrives.
  const plan = useGamePlan(eventId)
  const players = useGamePlayers(eventId)
  const shares = useGameShares()
  const evaluation = useGameEvaluation(eventId)
  // TRAK-334: where the coach came from (Home, Matches, Schedule). It waits for the match's name, so the last crumb
  // never swaps; a match that can't be read still offers the way back. The match's own header holds it once it's read.
  const trail = !game.isPending && <CoachTrail className="mt-5" current={game.data ? gameTitle(game.data) : 'Match'} />
  const loading = game.isPending || plan.isPending || players.isPending || shares.isPending || evaluation.isPending
  return (
    <div className="min-h-screen bg-ground pb-24">
      {/* TRAK-865: the match's own column is the Game's, by step; until the match is read, the one column. */}
      {game.error || shares.error ? <div className={ONE_COLUMN}>{trail}<div className="pt-6"><LoadError what={t('coachMatches:thisMatchWhat')} onRetry={() => { void game.refetch(); void shares.refetch() }}
          retrying={game.isFetching || shares.isFetching} /></div></div>
        : !loading && !game.data ? <div className={ONE_COLUMN}>{trail}<p className="pt-10 text-body text-ink-2">{t('coachMatches:notInMatches')}</p></div>
        : <Arriving waiting={loading} outline={<div className={ONE_COLUMN}><EventPageOutline label={t('coachMatches:loadingMatch')} kind="match" tab={tabOf(params)} /></div>}>
          {/* Keyed by match: a route that only changes :eventId must never carry one match's typing into another's. */}
          {!loading && game.data && <Game key={game.data.id} row={game.data} plan={plan} players={players} sharedAt={shares.data?.get(game.data.id) ?? null} evaluation={evaluation} />}
        </Arriving>}
    </div>
  )
}

function Game({ row, plan, players, sharedAt, evaluation }: { row: EventRow; plan: Plan; players: Players; sharedAt: string | null; evaluation: Evaluated }) {
  const { t } = useTranslation()
  const wide = useSideMenuScreen()
  const who = useWhoCanCome(row)
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params)
  const [now, setNow] = useState(() => Date.now())
  const whistle = fullTime({ ...row, ends_at: row.ends_at ?? null })
  // TRAK-287, TRAK-288: the page reads the clock again at kick-off and at full time itself, so the plan locks and the
  // evaluation opens with no reload, whether or not a countdown is on screen. TRAK-290: and when a
  // scheduled plan goes out. A wait past setTimeout's limit (24 days) just wakes early and waits again.
  const sharesAt = sharedAt ? Date.parse(sharedAt) : NaN
  useEffect(() => {
    const left = [sharesAt, Date.parse(row.starts_at), whistle].map(at => at - now).filter(wait => wait > 0).sort((a, b) => a - b)[0]
    if (left === undefined) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(left + 50, 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [sharesAt, row.starts_at, whistle, now])
  const cancelled = row.status === 'cancelled'
  // TRAK-286: who a share would change now. Only asked once the plan is shared; a failed read shows no changes.
  const changes = useGamePlanChanges([row.id], !!sharedAt && !cancelled).data?.get(row.id) ?? []
  // TRAK-448: beside the title a scheduled plan reads "Plan scheduled"; when it goes out is in Review & share only.
  const state = STATE[gameState({ ...row, ends_at: row.ends_at ?? null }, now,
    { drafted: !!plan.data, shared: !!sharedAt, sharedAt: sharedAt ?? undefined, changes: changes.length,
      evaluated: !!evaluation.data?.evaluation, published: !!evaluation.data?.evaluation?.published_at })]
  // The plan as typed, and its step, live here, above the tabs: a panel that isn't shown unmounts. Until the coach
  // types, it is the saved plan, so a retried read still fills the form. Needs you's "Share changes" opens Review & share.
  const [typed, setTyped] = useState<PlanForm | null>(null)
  // TRAK-332: a plan that is shared or scheduled opens on Review & share, not on its first step.
  const [planStep, setPlanStep] = useState(() => params.get('step') === 'share' || sharedAt != null ? 2 : 0)
  // Review & share's Schedule pickers; the header's menu opens them too. A new share time closes them.
  const [picking, setPicking] = useState(false)
  useEffect(() => setPicking(false), [sharedAt])
  // TRAK-288: the evaluation as entered, and its step, kept here for the same reason; until the coach enters anything,
  // the saved draft.
  const [entered, setEntered] = useState<EvaluationForm | null>(null)
  const [evaluationStep, setEvaluationStep] = useState(0)
  // The evaluation reads against the plan as it locked at kick-off.
  const lockedPlan = planToForm(plan.data ?? null, players.data ?? [])
  const { day, time, academy } = gameWhen(row)
  // TRAK-287: at kick-off the plan locks, on the event's instant (the academy's clock), never the device's.
  const locked = !cancelled && now >= Date.parse(row.starts_at)
  // TRAK-689: a draft's Publish and Delete draft, from its Logistics.
  const draft = useDraftActions(row, '/coach/matches')

  // A plan or evaluation that couldn't be read shows its error, never an empty form to save over it.
  const planUnread = (plan.isError && plan.data === undefined) || (players.isError && players.data === undefined)
  const evaluationUnread = (evaluation.isError && evaluation.data === undefined) || planUnread
  // On a phone Save draft sits under the header's Split button (TRAK-878), where "Saved" can't be seen, so a saved draft says so there.
  const [folded, setFolded] = useState(false)
  const onSaved = () => { if (folded) toast.success(t('coachSchedule:draftSaved')) }
  // TRAK-359: until the coach types, a child whose family said "Can't make it" and who has no row starts in Not attending.
  const reported = locked || who.isPending || who.error ? lockedPlan : { ...lockedPlan, players: withReported(lockedPlan.players, who.players) }
  const planForm = (locked ? null : typed) ?? reported
  const planDraft = useGamePlanDraft({ game: row, form: planForm, onFormChange: setTyped, sharedAt, who, onSaved })
  const evaluationForm = entered ?? evaluationToForm(evaluation.data ?? { evaluation: null, players: [], notes: [] })
  const evaluationDraft = useEvaluationDraft({ game: row, form: evaluationForm, onFormChange: setEntered,
    listed: evaluationLineUp(lockedPlan.players, who.players).listed, onSaved })
  const publishedAt = evaluation.data?.evaluation?.published_at ?? null
  const evaluating = !cancelled && now >= whistle && !publishedAt
  const whoKnown = !who.isPending && !who.error

  /** Review & share, or Review & publish: the last step, its footer in view. */
  const review = (target: 'plan' | 'evaluation') => {
    const footer = target === 'plan' ? 'plan-share' : 'evaluation-publish'
    const bring = () => document.getElementById(footer)?.scrollIntoView?.({ block: 'center' })
    if (tab === target && (target === 'plan' ? planStep : evaluationStep) === 2) return bring()
    if (target === 'plan') setPlanStep(2); else setEvaluationStep(2)
    setParams({ tab: target }, { replace: true })
    window.scrollTo({ top: 0 })
  }
  // TRAK-862 (Pen): on the review step its own Share plan or Publish is the page's one main button; the header has none.
  const reviewing = (tab === 'plan' && !locked && planStep === 2) || (tab === 'evaluation' && evaluating && evaluationStep === 2)
  const primary: PageHeaderAction | undefined = cancelled || reviewing ? undefined
    : tab === 'logistics' && draft.publish ? draft.publish
    : !locked ? { key: 'review', label: tab === 'plan' ? t('coachMatches:reviewShare') : t('coachMatches:reviewGamePlan'), icon: <Share {...icon} />, onSelect: () => review('plan') }
    : evaluating ? { key: 'review', label: tab === 'evaluation' ? t('coachMatches:reviewPublish') : t('coachMatches:reviewEvaluation'), icon: <ClipboardCheck {...icon} />, onSelect: () => review('evaluation') }
    : undefined
  // Save draft saves the draft on screen.
  const save = tab === 'plan' && !cancelled && !locked && !planUnread ? planDraft
    : tab === 'evaluation' && evaluating && !evaluationUnread && whoKnown ? evaluationDraft : null
  const secondary: PageHeaderAction[] = save ? [{ key: 'save', label: save.savedNow ? t('coachMatches:saved') : t('coachSchedule:saveDraft'), icon: <Save {...icon} />, onSelect: save.submit, loading: save.saving }] : []
  // TRAK-290: Schedule, or Change time while a scheduled plan waits, open their pickers in Review & share.
  const waiting = sharedAt != null && now < Date.parse(sharedAt)
  const menu: PageHeaderAction[] = !cancelled && !locked && !planUnread && (sharedAt == null || waiting) ? [{
    key: 'schedule', label: sharedAt == null ? t('coachMatches:scheduleShare') : t('coachMatches:changeShareTime'), icon: <Clock {...icon} />,
    onSelect: () => {
      setPlanStep(2)
      setPicking(true)
      setParams({ tab: 'plan' }, { replace: true })
      requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('plan-share')?.scrollIntoView?.({ block: 'center' })))
    },
  }] : []

  // Logistics: shared. Game plan: what Review & share still counts as incomplete, until kick-off. Evaluation: when.
  const toDo = !locked && !planUnread && whoKnown ? planParts(planForm, who.players, row.published).incomplete : 0
  const extras: Record<GameTab, PageHeaderTab['extra']> = {
    logistics: row.published && <><Check size={14} strokeWidth={2} aria-hidden="true" /><span className="sr-only">{t('coachMatches:srShared')}</span></>,
    // TRAK-513 (Imad, 20 Nov): a "!" on the tab; a screen reader still hears how many.
    plan: toDo > 0 && <Badge size="sm" tone="attention"><span aria-hidden="true">!</span><span className="sr-only">{t('coachMatches:toDo', { count: toDo })}</span></Badge>,
    // TRAK-516 (Imad, 20 Nov): no "After the match" beside Evaluation.
    evaluation: null,
  }
  const homeAway = row.home_away === 'home' ? t('coachSchedule:home') : row.home_away === 'away' ? t('coachSchedule:away') : null
  // TRAK-873: both columns are the same width for a coach now; TRAK-878 reworks these steps.
  const twoPane = !cancelled && (tab === 'plan' ? !planUnread && planStep < 2
    : tab === 'evaluation' && !evaluationUnread && (publishedAt != null || (evaluating && evaluationStep < 2)))

  return <div className={twoPane ? WIDE_COLUMN : ONE_COLUMN}>
    <PageHeader className="[--ph-bleed:1.25rem] tablet:[--ph-bleed:2rem]" top={wide ? TOP_BAR : '0px'}
      title={gameTitle(row)} crumbs={<CoachTrail current={gameTitle(row)} />}
      status={cancelled ? <StatusPill tone="risk" on="page">{t('coachHome:noteCancelled')}</StatusPill>
        : <StatusPill tone={mistTone(state.tone)} mark={state !== STATE.plan} on="page">{shown(MATCH_WORD, state.label)}</StatusPill>}
      details={<>
        {/* Imad, 6 Nov: the kick-off has its own clock, apart from the day; the squad is its age group, no count. */}
        <span><CalendarDays {...metaIcon} /><strong>{day}</strong></span>
        {time && <span><Clock {...metaIcon} />{t('coachSquad:kickOffAt', { time })}{academy && `, ${academy}`}</span>}
        {(venueName(row.venue) || homeAway) && <span><MapPin {...metaIcon} />{venueName(row.venue) && <strong>{venueName(row.venue)}</strong>}{venueName(row.venue) && homeAway && ', '}{homeAway}</span>}
        {row.squad && <span><Users {...metaIcon} />{row.squad}</span>}
      </>}
      primary={primary} secondary={secondary} menu={draft.remove ? [...menu, draft.remove] : menu} onFold={setFolded}
      // TRAK-878 (mockup): on a laptop Save draft and Review & share sit at the end of the title row, which is the pinned
      // top row (TRAK-975), so they stay in one place as the page scrolls.
      actionsAt={wide ? 'title' : 'bar'} moreLabel={t('common:moreActions')}
      notice={tab === 'plan' ? planDraft.problem : tab === 'evaluation' ? evaluationDraft.problem : null}
      tabsLabel={t('coachMatches:thisMatch')} value={tab} onValueChange={next => setParams({ tab: next }, { replace: true })}
      tabs={cancelled ? [] : TABS.map(entry => ({ value: entry.id, label: t(entry.label), extra: extras[entry.id] || undefined }))}>
      {cancelled ? <p className="pt-4 text-body text-ink-2">{t('coachMatches:matchCancelled')}</p> : <>
        <PageHeaderPanel value="logistics">
          <div className="pt-4"><StatusPill tone={row.published ? 'done' : 'fact'} on="page">{row.published ? t('coachMatches:sharedBadge') : t('coachHome:stateDraft')}</StatusPill></div>
          <EventLogistics row={row} />
        </PageHeaderPanel>
        <PageHeaderPanel value="plan">
          {planUnread
            ? <div className="pt-4"><LoadError what={t('coachHome:planWhat')} onRetry={() => { void plan.refetch(); void players.refetch() }}
                retrying={plan.isFetching || players.isFetching} /></div>
            // Locked, it shows the plan as saved at kick-off: what the evaluation reads against.
            : <GamePlan game={row} form={planForm} draft={planDraft} who={who}
                step={planStep} onStep={setPlanStep} sharedAt={sharedAt} changes={changes} locked={locked}
                onEditLogistics={() => setParams({ tab: 'logistics' }, { replace: true })} picking={picking} onPicking={setPicking} />}
        </PageHeaderPanel>
        <PageHeaderPanel value="evaluation">
          {evaluationUnread
            ? <div className="pt-4"><LoadError what={t('coachMatches:evaluationWhat')} onRetry={() => { void evaluation.refetch(); void plan.refetch(); void players.refetch() }}
                retrying={evaluation.isFetching || plan.isFetching || players.isFetching} /></div>
            : <Evaluation game={row} opensAt={now < whistle ? format(new Date(whistle), 'HH:mm') : null} who={who}
                plans={lockedPlan.players} shape={lockedPlan.formation} planFormat={plan.data ? lockedPlan.format : null} planGoals={formToPlan(lockedPlan).goals.map((goal, i) => shownObjective(goal.title || goal.looks_like) || t('coachMatches:instructionN', { n: i + 1 }))}
                form={evaluationForm} draft={evaluationDraft}
                step={evaluationStep} onStep={setEvaluationStep} savedAt={evaluation.data?.evaluation?.saved_at ?? null}
                publishedAt={publishedAt} planCreatedAt={plan.data?.created_at ?? null} />}
        </PageHeaderPanel>
      </>}
    </PageHeader>
  </div>
}
