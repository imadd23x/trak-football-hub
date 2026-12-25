import { useEffect, useRef, useState } from 'react'
import { Arriving, Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { PageTop } from '@/components/coach/PageTop'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { useMatchPlans, useSquadMatches } from '@/components/coach/home/useSquadMatches'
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
import { measureObjectives } from '@/lib/season-objective-measure'
import { isWatchRule, ruleText } from '@/lib/watch-first'
import { rhythmOf } from '@/lib/evaluation'
import type { Tables } from '@/integrations/supabase/types'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { PlayerObjectivesSheet } from './PlayerObjectivesSheet'
import { usePlayerObjectives } from './usePlayerObjectives'
import { useWatchList, useWatchPlayers } from './useWatching'
import { useSquadEvaluations } from './useEvaluation'
import { WeekRuler } from './WeekRuler'
import { PositionsObjectives } from './PositionsObjectives'
import { SeasonObjectivesPart } from './SeasonObjectivesPart'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-356 (Season plan 8/18, spec TRAK-348): View plan. Once shared, the set-up never comes back: the plan reads part
   by part, each with its Edit. Edits save straight away and wait under "Not shared yet" until the coach shares the
   changes (Tarek, 6 Nov). A season objective or player objective removed after sharing stays in its history, with its
   dates. Home's Set up for a watched player lands here with their sheet open (?player=).
   TRAK-845 (Coach fixes 6/6, Imad 15 Dec): rebuilt from Arc parts to the corner and spacing standard, as Home and Squad.
   In order: the season, the season objectives, positions, player objectives, who is watched. Shared with nothing new,
   the header says so and offers nothing; a change brings the one Share button, in the "Not shared yet" line. No Print.
   Positions are the four lines on a pitch (the set-up's, TRAK-831), never a line-up: a player is moved or placed right
   there. On a laptop, positions and player objectives sit side by side. TRAK-881 (N1, Imad 17 Dec): one column,
   positions then player objectives; the pitch is the line-up's (PositionsPitch). TRAK-925 (Coach reimagined 4/6): the
   two are one section, "Player positions and objectives" (PositionsObjectives); ?player= picks a placed player there. */

type Player = Tables<'squad_players'>
const PAGE = 'grid gap-6 pb-4 laptop:gap-8'
const HEADING = SECTION_LABEL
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

  // A link to one player opens them once the squad is in: picked on the pitch (TRAK-925, Home's dropdown), or with no
  // position yet, their position sheet (Home's Set up, TRAK-355).
  const [params, setParams] = useSearchParams()
  const [askedFor] = useState(() => params.get('player'))
  const asked = useRef(askedFor)
  useEffect(() => {
    if (!asked.current || roster.isPending) return
    const who = roster.players.find(p => p.id === asked.current)
    if (who && !isPosition(who.position)) setOpenId(who.id)
    asked.current = null
    setParams(current => { const next = new URLSearchParams(current); next.delete('player'); return next }, { replace: true })
  }, [roster.isPending, roster.players, setParams])

  const names = new Map(roster.players.map(p => [p.id, p.player_name]))
  const changes = notSharedYet(plan, id => names.get(id))
  const shared = lastShared(plan)
  const board = positionsBoard(roster.players, roster.consentPending)
  // TRAK-924: the squad in the title, as the side menu may be on All squads; beside it "Shared 1 Sept" (TRAK-969: a Mist pill).
  const header = <PageTop title={t('seasonPlan:squadPlan', { squad })} trail={<CoachTrail current={t('nav:seasonPlan')} />}
    pill={!changes.length && <StatusPill tone="done" on="page">{shared ? t('seasonPlan:sharedOn', { day: shortDate(shared) }) : t('seasonPlan:shared')}</StatusPill>} />

  if (roster.error || objectives.error || removed.error) {
    return <div className={PAGE}>{header}<LoadError what={t('seasonPlan:yourPlanWhat')} onRetry={() => { roster.retry(); void objectives.refetch(); void removed.refetch() }} /></div>
  }
  const loading = roster.isPending || objectives.isPending || removed.isPending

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

      {/* TRAK-990: the reports and the measures change the ruler and the objectives, so the plan shows once they're in too. */}
      <Arriving waiting={loading} outline={<SeasonPlanOutline label={t('seasonPlan:loadingPlan')} />}>{!loading && <div className="grid gap-6 laptop:gap-8">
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

      <PositionsObjectives coachId={coachId} lines={board.lines} unplaced={board.unplaced} rolesOf={roles.of} objectivesOf={objectives.of}
        initialPlayer={askedFor} onEditObjectives={setOpenId} onMore={setPositionId} />

      {watched.length > 0 && <section aria-labelledby="plan-watching" className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="plan-watching" className={HEADING}>{t('seasonPlan:watching')} <span className="font-normal text-ink-3">({watched.length})</span></h2>
          <Button size="sm" variant="secondary" onClick={() => navigate('/coach/season-plan/edit/reminder')}>{t('seasonPlan:editReminder')}</Button>
        </div>
        <p className="text-caption text-ink-2">{t('seasonPlan:reminderLine', { rule: ruleText(rule) })}</p>
        <ul className={LIST}>
          {watched.map(player => {
            const w = watchOf.get(player.id)!
            return <li key={player.id} className={`flex items-center gap-3 p-4 laptop:px-5 ${ROW}`}>
              <PlayerFace name={player.player_name} playerId={player.id} size="sm" />
              <span className="grid min-w-0 flex-1">
                <span className="truncate font-medium text-ink">{player.player_name}</span>
                <span className="text-caption text-ink-2">{w.ready ? t('seasonPlan:timeToSetUp', { why: w.why }) : t('seasonPlan:sinceProgress', { day: shortDate(w.since), progress: w.progress })}</span>
              </span>
              <Button size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setOpenId(player.id)}>
                {isPosition(player.position) ? t('seasonPlan:giveObjectives') : t('seasonPlan:giveAPosition')}
              </Button>
            </li>
          })}
        </ul>
      </section>}
      </div>}</Arriving>
    </div>
  )
}

/** TRAK-884: the plan as an outline while it loads: the season's ruler (TRAK-924), the three objectives, and (TRAK-925)
 *  the positions and objectives pitch. */
export function SeasonPlanOutline({ label, className }: { label: string; className?: string }) {
  const heading = (wide: string) => <div className="flex h-11 items-center justify-between gap-3"><BoneText className={`${wide} text-heading`} /><Bone className="size-11 flex-none rounded-full" /></div>
  return <Outline label={label} className={`grid gap-6 laptop:gap-8 ${className ?? ''}`}>
    <Bone className="h-[272px] w-full rounded-2xl laptop:h-[258px]" />
    <div className="grid gap-3">
      {heading('w-36')}
      <div className="grid gap-4 laptop:grid-cols-3">{[0, 1, 2].map(i => <div key={i} className="grid content-start gap-2.5 rounded-2xl border border-line bg-surface p-5">
        <Bone className="h-[26px] w-20 rounded-full" /><BoneText className="w-56 text-heading leading-snug" /><BoneText className="w-44 text-caption" />
        <span className="flex border-t border-line/60 pt-3.5"><BoneText className="w-20 text-caption" /></span></div>)}</div>
    </div>
    <div className="grid gap-3">
      {heading('w-64')}
      <Bone className="aspect-[68/92] w-full rounded-2xl laptop:aspect-[105/42] laptop:min-h-[400px]" />
    </div>
  </Outline>
}
