import { useEffect, useRef, useState } from 'react'
import { Bone, BONE_CARD, BoneList, Outline } from '@/components/coach/Outline'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronRight } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { PageTop } from '@/components/coach/PageTop'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { useMatchPlans, useSquadMatches } from '@/components/coach/home/SeasonPlanCard'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { PositionAndRolesSheet } from '@/components/coach/squad/PositionAndRolesSheet'
import { usePlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { isPosition, positionsBoard } from '@/lib/positions'
import {
  changesText, lastShared, loadRemovedSeasonObjectives, notSharedYet, removedSeasonObjectivesKey, seasonPlanKey, shareSeasonPlan,
  shortDate, type SeasonObjective, type SeasonPlan,
} from '@/lib/season-plan'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { shortWord } from '@/lib/position-words'
import { missingFirst } from '@/lib/season-plan-page'
import { measureObjectives } from '@/lib/season-objective-measure'
import { isWatchRule, ruleText } from '@/lib/watch-first'
import { shownObjective } from '@/lib/objective-words'
import { rhythmOf } from '@/lib/evaluation'
import type { Tables } from '@/integrations/supabase/types'
import { PlayerObjectivesSheet } from './PlayerObjectivesSheet'
import { usePlayerObjectives } from './usePlayerObjectives'
import { useWatchList, useWatchPlayers } from './useWatching'
import { WatchBadge } from './WatchFirst'
import { useSquadEvaluations } from './useEvaluation'
import { WeekRuler } from './WeekRuler'
import { PositionsPitch } from './PositionsPitch'
import { SeasonObjectivesPart } from './SeasonObjectivesPart'

/* TRAK-356 (Season plan 8/18, spec TRAK-348): View plan. Once shared, the set-up never comes back: the plan reads part
   by part, each with its Edit. Edits save straight away and wait under "Not shared yet" until the coach shares the
   changes (Tarek, 6 Nov). A season objective or player objective removed after sharing stays in its history, with its
   dates. Home's Set up for a watched player lands here with their sheet open (?player=).
   TRAK-845 (Coach fixes 6/6, Imad 15 Dec): rebuilt from Arc parts to the corner and spacing standard, as Home and Squad.
   In order: the season, the season objectives, positions, player objectives, who is watched. Shared with nothing new,
   the header says so and offers nothing; a change brings the one Share button, in the "Not shared yet" line. No Print.
   Positions are the four lines on a pitch (the set-up's, TRAK-831), never a line-up: a player is moved or placed right
   there. On a laptop, positions and player objectives sit side by side. TRAK-881 (N1, Imad 17 Dec): one column,
   positions then player objectives; the pitch is the line-up's (PositionsPitch). */

type Player = Tables<'squad_players'>
const PAGE = 'grid gap-6 pb-4 laptop:gap-8'
const HEADING = 'text-lg font-medium text-ink'
const LIST = 'overflow-hidden rounded-2xl border border-line bg-surface'
const ROW = 'border-t border-line/60 first:border-t-0'

export function PlanView({ coachId, squad, plan, seasonObjectives }: {
  coachId: string
  squad: string
  plan: SeasonPlan
  seasonObjectives: SeasonObjective[]
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const roster = useSquadRoster()
  const objectives = usePlayerObjectives(coachId)
  const roles = usePlayerRoles(coachId)
  const watching = useWatchList(coachId, roster)
  const watch = useWatchPlayers(coachId)
  const removed = useQuery({ queryKey: removedSeasonObjectivesKey(coachId, plan.id), queryFn: () => loadRemovedSeasonObjectives(plan.id) })
  const evaluation = useSquadEvaluations(coachId, [squad])
  const matches = useSquadMatches(squad, plan)
  const matchPlans = useMatchPlans(coachId, matches.published.map(game => game.id))
  // A player's objectives (or, with no position yet, their position); the pitch's pencil opens their position.
  const [openId, setOpenId] = useState<string | null>(null)
  const [positionId, setPositionId] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const share = useMutation({
    mutationFn: () => shareSeasonPlan(plan.id, false),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: seasonPlanKey(coachId, squad) })
      toast.success(t('seasonPlan:changesShared'))
    },
    onError: (error: { code?: string; message?: string }) => setProblem(error.code === 'P0001' && error.message ? refusalText(error.message) : t('seasonPlan:shareFailed')),
  })

  // A link to one player (Home's Set up, TRAK-355) opens their sheet once the squad is in.
  const [params, setParams] = useSearchParams()
  const asked = useRef(params.get('player'))
  useEffect(() => {
    if (!asked.current || roster.isPending) return
    if (roster.players.some(p => p.id === asked.current)) setOpenId(asked.current)
    asked.current = null
    setParams(current => { const next = new URLSearchParams(current); next.delete('player'); return next }, { replace: true })
  }, [roster.isPending, roster.players, setParams])

  const names = new Map(roster.players.map(p => [p.id, p.player_name]))
  const changes = notSharedYet(plan, id => names.get(id))
  const shared = lastShared(plan)
  const board = positionsBoard(roster.players, roster.consentPending)
  // TRAK-924: the squad in the title, as the side menu may be on All squads; beside it "Shared 1 Sept", a word with a dot.
  const header = <PageTop title={t('seasonPlan:squadPlan', { squad })} trail={<CoachTrail current={t('nav:seasonPlan')} />}
    pill={!changes.length && <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-semibold text-ink">
      <span aria-hidden="true" className="size-2 rounded-full bg-success" />{shared ? t('seasonPlan:sharedOn', { day: shortDate(shared) }) : t('seasonPlan:shared')}
    </span>} />

  if (roster.error || objectives.error || removed.error) {
    return <div className={PAGE}>{header}<LoadError what={t('seasonPlan:yourPlanWhat')} onRetry={() => { roster.retry(); void objectives.refetch(); void removed.refetch() }} /></div>
  }
  if (roster.isPending || objectives.isPending || removed.isPending) {
    return <div className={PAGE}>{header}<SeasonPlanOutline label={t('seasonPlan:loadingPlan')} /></div>
  }

  const placed = board.lines.flatMap(line => line.players)
  const count = (p: Player) => objectives.of(p.id).length
  const opened = roster.players.find(p => p.id === openId)
  const positioned = roster.players.find(p => p.id === positionId)
  const plain = seasonObjectives.map(o => ({ id: o.id, title: o.title }))
  const watchOf = new Map(watching.list.map(w => [w.playerId, w]))
  const watched = roster.players.filter(p => watchOf.has(p.id))
  const rule = watching.list[0]?.rule ?? (isWatchRule(plan.watch_rule) ? plan.watch_rule : 't2')
  const { every } = rhythmOf(plan)
  const mine = evaluation.list.find(e => e.squad === squad)
  // TRAK-363's measure, as Home's: null until the matches and their plans are in, and without Matches.
  const measures = !matches.on || matches.isPending || matches.error || (matches.published.length > 0 && !matchPlans.data) ? null
    : measureObjectives(seasonObjectives.map(o => o.id), matches.published.map(game => ({
      eventId: game.id, startsAt: game.starts_at, goals: matchPlans.data?.get(game.id)?.goals, planWorked: matchPlans.data?.get(game.id)?.planWorked ?? null,
    })))
  // The position sheet's Watch first, as in the set-up steps: watching (again) closes the sheet. TRAK-795: only a player
  // with no position is watched, so the objectives sheet has none.
  const watchAction = (id: string) => ({ label: watchOf.has(id) ? 'Keep watching' as const : 'Watch first' as const, pending: watch.isPending,
    onWatch: () => watch.mutate([id], { onSuccess: () => setOpenId(null), onError: () => setProblem(t('seasonPlan:watchFailed')) }) })
  const close = (open: boolean) => { if (!open) { setOpenId(null); setPositionId(null) } }
  const positionSheet = (p: Player, watchable: boolean) => <PositionAndRolesSheet coachId={coachId} player={{ id: p.id, name: p.player_name, position: p.position }}
    open onOpenChange={close} saveNeedsChange onSaved={() => close(false)} watch={watchable ? watchAction(p.id) : undefined} />

  return (
    <div className={PAGE}>
      {header}
      {positioned ? positionSheet(positioned, !isPosition(positioned.position))
        : opened && (isPosition(opened.position)
          ? <PlayerObjectivesSheet coachId={coachId} player={{ id: opened.id, name: opened.player_name, position: opened.position }}
            seasonObjectives={plain} open onOpenChange={close} saveNeedsChange onSaved={() => close(false)} />
          : positionSheet(opened, true))}

      {changes.length > 0 && <div className="flex flex-col justify-between gap-3 rounded-2xl border border-attention bg-attention/10 p-4 tablet:flex-row tablet:items-center laptop:px-5">
        <p className="font-medium text-ink">{t('seasonPlan:notSharedYetLine', { changes: changesText(changes) })}</p>
        <Button className="shrink-0" loading={share.isPending} onClick={() => { setProblem(null); share.mutate() }}>{t('seasonPlan:shareTheChanges')}</Button>
      </div>}
      {problem && <Alert tone="danger" title={problem} />}

      {/* TRAK-924: the season as a ruler of weeks. Until the reports are read, no week shows as sent or due. */}
      {plan.starts_on && plan.ends_on
        ? <WeekRuler startsOn={plan.starts_on} endsOn={plan.ends_on} every={every} today={evaluation.today}
          lastSent={mine?.lastDueOn ?? null} sharedOn={mine?.sharedOn ?? evaluation.today}
          onEditSchedule={() => navigate('/coach/season-plan/edit/schedule')} onOpenReports={() => navigate('/coach/evaluation')} />
        : <section aria-labelledby="plan-season" className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <h2 id="plan-season" className="font-semibold text-ink">{t('seasonPlan:noDatesYet')}</h2>
          <Button size="sm" variant="secondary" onClick={() => navigate('/coach/season-plan/edit/schedule')}>{t('seasonPlan:editSchedule')}</Button>
        </section>}

      <SeasonObjectivesPart coachId={coachId} squad={squad} plan={plan} saved={seasonObjectives} removed={removed.data ?? []} measures={measures} />

      <section aria-labelledby="plan-positions" className="grid gap-3">
        <h2 id="plan-positions" className={HEADING}>{t('seasonPlan:positions')}</h2>
        <PositionsPitch coachId={coachId} unplaced={board.unplaced} lines={board.lines} rolesOf={roles.of} onMore={setPositionId} />
      </section>

      <section aria-labelledby="plan-players" className="grid gap-3">
        <h2 id="plan-players" className={HEADING}>{t('seasonPlan:playerObjectivesHeading')}</h2>
        {placed.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-2 laptop:p-6">{t('seasonPlan:placeFirst')}</p>
          : <ul className={LIST}>{missingFirst(placed, count).map(player => {
            const held = objectives.of(player.id)
            const gone = objectives.removedOf(player.id)
            return <li key={player.id} className={ROW}>
              <button type="button" onClick={() => setOpenId(player.id)} aria-haspopup="dialog"
                className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-raised/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary laptop:px-5">
                <PlayerFace name={player.player_name} playerId={player.id} size="sm" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{player.player_name}</span>
                    <span className="text-sm text-ink-3">{shortWord(player.position)}</span>
                    <WatchBadge watch={watchOf.get(player.id)} />
                  </span>
                  <span className={`text-sm ${held.length ? 'text-ink-2' : 'font-medium text-ink'}`}>
                    {held.length ? held.map(o => shownObjective(o.title)).join(' · ') : t('seasonPlan:noObjectiveYet')}
                  </span>
                  {gone.length > 0 && <span className="text-xs text-ink-3">{t('seasonPlan:removedList', { list: gone.map(o => `${shownObjective(o.title)} (${shortDate(o.removed)})`).join(' · ') })}</span>}
                </span>
                <ChevronRight aria-hidden size={16} className="shrink-0 text-ink-3" /><span className="sr-only">{t('seasonPlan:edit')}</span>
              </button>
            </li>
          })}</ul>}
      </section>

      {watched.length > 0 && <section aria-labelledby="plan-watching" className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="plan-watching" className={HEADING}>{t('seasonPlan:watching')} <span className="font-normal text-ink-3">· {watched.length}</span></h2>
          <Button size="sm" variant="secondary" onClick={() => navigate('/coach/season-plan/edit/reminder')}>{t('seasonPlan:editReminder')}</Button>
        </div>
        <p className="text-sm text-ink-2">{t('seasonPlan:reminderLine', { rule: ruleText(rule) })}</p>
        <ul className={LIST}>
          {watched.map(player => {
            const w = watchOf.get(player.id)!
            return <li key={player.id} className={`flex items-center gap-3 p-4 laptop:px-5 ${ROW}`}>
              <PlayerFace name={player.player_name} playerId={player.id} size="sm" />
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-medium text-ink">{player.player_name}</span>
                <span className="text-sm text-ink-2">{w.ready ? t('seasonPlan:timeToSetUp', { why: w.why }) : t('seasonPlan:sinceProgress', { day: shortDate(w.since), progress: w.progress })}</span>
              </span>
              <Button size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setOpenId(player.id)}>
                {isPosition(player.position) ? t('seasonPlan:giveObjectives') : t('seasonPlan:giveAPosition')}
              </Button>
            </li>
          })}
        </ul>
      </section>}
    </div>
  )
}

/** TRAK-884: the plan as an outline while it loads: the season's ruler (TRAK-924), the three objectives, the pitch, the players. */
export function SeasonPlanOutline({ label, className }: { label: string; className?: string }) {
  return <Outline label={label} className={`grid gap-6 laptop:gap-8 ${className ?? ''}`}>
    <Bone className="h-[270px] w-full rounded-2xl laptop:h-[256px]" />
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3"><Bone className="h-7 w-48" /><Bone className="size-[42px] rounded-full" /></div>
      <div className="grid gap-4 laptop:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className={`${BONE_CARD} grid content-start gap-2`}>
        <Bone className="h-5 w-20 rounded-full" /><Bone className="h-6 w-full" /><Bone className="h-5 w-full" /><Bone className="hidden h-5 w-1/2 tablet:block" /></div>)}</div>
    </div>
    <div className="grid gap-3">
      <Bone className="h-7 w-28" />
      <div className="rounded-2xl border border-line bg-surface p-3 tablet:p-5 laptop:p-6"><Bone className="mx-auto aspect-[4/5] w-full max-w-[520px] rounded-2xl" /></div>
    </div>
    <div className="grid gap-3"><Bone className="h-7 w-44" /><BoneList rows={6} lead="face" /></div>
  </Outline>
}
