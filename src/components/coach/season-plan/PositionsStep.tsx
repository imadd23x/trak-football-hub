import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { Progress } from '@/components/arc/progress/progress'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { PositionAndRolesSheet } from '@/components/coach/squad/PositionAndRolesSheet'
import { playerRolesKey, usePlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { POSITIONS, isPosition, positionsBoard, type Position } from '@/lib/positions'
import { loadSeasonPlan, seasonPlanKey, type PositionsKnown, type SeasonPlan } from '@/lib/season-plan'
import type { Tables } from '@/integrations/supabase/types'
import { ruleText } from '@/lib/watch-first'
import { useTranslation } from '@/lib/i18n'
import { lineGroupWord, shortWord } from '@/lib/position-words'
import { ROLE_WORD, shown } from '@/lib/squad/trait-words'
import { WatchBadge } from './WatchFirst'
import { WatchRulePicker } from './WatchRulePicker'
import { useWatchList, useWatchPlayers } from './useWatching'
import { PositionsPitch } from './PositionsPitch'
import { useFeature } from '@/components/trak/parked'

/* TRAK-352 (Season plan 4/18, spec TRAK-348): step 2, Positions. One question first, then every consented player
   with four big buttons. A tap saves at once through set_player_position(), so nothing waits to be saved. Players
   still waiting for consent aren't listed, only counted. Placed players group by line. The coach can skip it, and
   Not yet saves with nobody placed. TRAK-353: a name opens the player's position, roles and Can also play, and
   Save · next goes on to the next player without a role. TRAK-355: Not yet watches everyone, with the squad's
   reminder picked there; Watch first on one player does the same for them; Save · next passes over a watched player
   until their reminder is due; and Home's card opens a due player here (?player=). TRAK-795 (Kostas, 11 Dec):
   watching means "no position yet". Not yet watches only the players with none, placing a player ends their watch
   (the database does), and the sheet offers Watch first only until a position is picked. */

type Player = Tables<'squad_players'>

// TRAK-494 (Kostas, 20 Nov): the answers alone, no line under each.
const ANSWERS = [
  { value: 'yes', label: 'seasonPlan:answerYes' },
  { value: 'some', label: 'seasonPlan:answerSome' },
  { value: 'not_yet', label: 'seasonPlan:answerNotYet' },
] as const satisfies readonly { value: PositionsKnown; label: string }[]

export function PositionsStep({ coachId, squad, plan, onBack, onNext }: {
  coachId: string
  squad: string
  plan: SeasonPlan | null
  onBack: () => void
  /** TRAK-354: on to step 3, Player objectives. */
  onNext: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const roster = useSquadRoster()
  const answer = (plan?.positions_known ?? null) as PositionsKnown | null
  const [asking, setAsking] = useState(false)
  const [choice, setChoice] = useState<PositionsKnown | null>(answer)
  const [problem, setProblem] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const roles = usePlayerRoles(coachId)
  const watching = useWatchList(coachId, roster)
  const watchOf = new Map(watching.list.map(w => [w.playerId, w]))
  const watch = useWatchPlayers(coachId)
  // TRAK-831: with idp, the players go on a pitch in place of the lists.
  const pitch = useFeature('idp')
  // Home's card for a due player opens their sheet here, once.
  const [params, setParams] = useSearchParams()
  const asked = useRef(params.get('player'))
  useEffect(() => {
    if (!asked.current || roster.isPending) return
    if (roster.players.some(p => p.id === asked.current)) setOpenId(asked.current)
    asked.current = null
    setParams(current => { const next = new URLSearchParams(current); next.delete('player'); return next }, { replace: true })
  }, [roster.isPending, roster.players, setParams])

  const saveAnswer = useMutation({
    mutationFn: async (next: PositionsKnown) => {
      if (plan) {
        const { error } = await supabase.from('season_plans').update({ positions_known: next }).eq('id', plan.id)
        if (error) throw error
      } else {
        const { error } = await supabase.from('season_plans').insert({ squad, positions_known: next })
        if (error) throw error
      }
      return loadSeasonPlan(coachId, squad)
    },
    onSuccess: saved => { client.setQueryData(seasonPlanKey(coachId, squad), saved); setAsking(false); setProblem(null) },
    onError: () => setProblem(t('seasonPlan:answerFailed')),
  })

  // The roster everyone shares (Home, Squad): a tap shows at once and puts it back if the save fails.
  const playersKey = ['coach', coachId, 'squad-roster', 'players']
  const setPosition = (id: string, position: string | null) =>
    client.setQueryData<Player[]>(playersKey, rows => rows?.map(row => (row.id === id ? { ...row, position } : row)))
  const place = useMutation({
    mutationFn: async ({ player, position }: { player: Player; position: Position }) => {
      const { error } = await supabase.rpc('set_player_position', { p_squad_player_id: player.id, p_position: position })
      if (error) throw error
    },
    onMutate: ({ player, position }) => { setProblem(null); setPosition(player.id, position); return { before: player.position } },
    onError: (_error, { player }, context) => { setPosition(player.id, context?.before ?? null); setProblem(t('seasonPlan:placeFailed', { name: player.player_name })) },
    // A tap onto a position the player could also play takes it off Can also play (TRAK-353).
    onSuccess: () => { void client.invalidateQueries({ queryKey: playerRolesKey(coachId) }) },
  })

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button variant="ghost" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" />{t('seasonPlan:backSeason')}</Button>
      <Button className="pine-buttons" variant={answer ? 'primary' : 'secondary'} onClick={onNext}>{answer ? t('seasonPlan:nextPlayerObjectives') : t('seasonPlan:skipForNow')}</Button>
    </div>
  )

  if (roster.error) return <LoadError what={t('seasonPlan:yourSquadWhat')} onRetry={roster.retry} />
  if (roster.isPending) return <LoadingSkeleton label={t('seasonPlan:loadingSquad')} lines={4} className="pt-2" />
  const board = positionsBoard(roster.players, roster.consentPending)
  // TRAK-795: Not yet watches only the players still without a position.
  const unplacedIds = board.unplaced.map(p => p.id)
  const waitingLine = board.waiting > 0 && (
    <p className="text-sm text-ink-3">{t('seasonPlan:waitingConsent', { count: board.waiting })}</p>
  )

  if (!answer || asking) {
    return (
      <div className="arc grid gap-6 laptop:gap-8">
        <section aria-labelledby="positions-question" className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <div className="grid gap-2">
            <h2 id="positions-question" className="text-lg font-medium text-ink">{t('seasonPlan:knowWhereTheyPlay')}</h2>
            <p className="text-sm text-ink-2">{t('seasonPlan:playersInSquad', { count: board.total, squad })}</p>
          </div>
          <RadioCards aria-labelledby="positions-question" options={ANSWERS.map(a => ({ value: a.value, label: t(a.label) }))} value={choice} onValueChange={value => setChoice(value as PositionsKnown)}
            layout="grid" minColumnWidth={200} />
          {waitingLine}
          <span className="flex flex-wrap gap-3">
            <Button className="pine-buttons" disabled={!choice} loading={saveAnswer.isPending || watch.isPending} onClick={() => {
              if (!choice) return
              // Not yet watches everyone without a position (TRAK-355, TRAK-795); nothing goes out.
              saveAnswer.mutate(choice, { onSuccess: () => { if (choice === 'not_yet' && unplacedIds.length) watch.mutate(unplacedIds, { onError: () => setProblem(t('seasonPlan:watchFailed')) }) } })
            }}>{t('seasonPlan:continue')}</Button>
            {asking && <Button variant="ghost" onClick={() => { setAsking(false); setChoice(answer) }}>{t('seasonPlan:cancel')}</Button>}
          </span>
        </section>
        {problem && <Alert tone="danger" title={problem} />}
        {footer}
      </div>
    )
  }

  const change = <Button variant="ghost" size="sm" onClick={() => { setChoice(answer); setAsking(true) }}>{t('seasonPlan:changeAnswer')}</Button>
  if (answer === 'not_yet') {
    return (
      <div className="arc grid gap-6 laptop:gap-8">
        <section aria-labelledby="positions-later" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <h2 id="positions-later" className="text-lg font-medium text-ink">{t('seasonPlan:placeLater')}</h2>
          <p className="text-sm text-ink-2">{t('seasonPlan:nobodyPlaced')}</p>
          {watching.list.length > 0 && <p className="text-sm text-ink-2">{t('seasonPlan:watchingFirst', { count: watching.list.length })}</p>}
          <WatchRulePicker coachId={coachId} squad={squad} plan={plan} label={t('seasonPlan:remindToSetUp')} />
          <span className="flex flex-wrap gap-3">
            <Button variant="secondary" loading={saveAnswer.isPending} onClick={() => saveAnswer.mutate('some')}>{t('seasonPlan:placeSomeNow')}</Button>
            {change}
          </span>
        </section>
        {problem && <Alert tone="danger" title={problem} />}
        {footer}
      </div>
    )
  }

  // As the mockup's rows: their roles, or No role yet, and who they can also play as.
  const detail = (player: Player) => {
    const { also, roles: held } = roles.of(player.id)
    return [player.shirt_number != null && `#${player.shirt_number}`, isPosition(player.position) && (held.length ? held.map(role => shown(ROLE_WORD, role)).join(', ') : t('seasonPlan:noRoleYet')),
      also.length > 0 && t('seasonPlan:alsoPlays', { list: also.map(shortWord).join(', ') })].filter(Boolean).join(' · ')
  }
  const row = (player: Player) => (
    <li key={player.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      {/* A floor for the name, so on a phone the buttons drop to their own line rather than hide who it is. */}
      <button type="button" onClick={() => setOpenId(player.id)} aria-haspopup="dialog"
        className="flex flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <PlayerFace name={player.player_name} playerId={player.id} size="sm" />
        <span className="grid min-w-[9rem] flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium text-ink">{player.player_name}</span>
            <WatchBadge watch={watchOf.get(player.id)} />
          </span>
          <span className="truncate text-xs text-ink-3">{detail(player)}</span>
        </span>
      </button>
      <span role="group" aria-label={t('seasonPlan:playersPosition', { name: player.player_name })} className="flex gap-2">
        {POSITIONS.map(position => (
          <Button key={position.value} size="sm" variant={player.position === position.value ? 'primary' : 'secondary'}
            aria-pressed={player.position === position.value} aria-label={position.value} title={position.value}
            className="pine-buttons min-w-[52px]" onClick={() => place.mutate({ player, position: position.value })}>
            {shortWord(position.value)}
          </Button>
        ))}
      </span>
    </li>
  )

  // Save · next: the next player in the list with no role yet, or no position, after this one.
  const listed = [...board.unplaced, ...board.lines.flatMap(line => line.players)]
  const opened = listed.find(p => p.id === openId)
  const after = opened ? [...listed.slice(listed.indexOf(opened) + 1), ...listed.slice(0, listed.indexOf(opened))] : []
  // A watched player waits for their reminder before Save · next comes to them (the mockup's "parked").
  const parked = (id: string) => { const w = watchOf.get(id); return !!w && !w.ready }
  const next = after.find(p => (!isPosition(p.position) || roles.of(p.id).roles.length === 0) && !parked(p.id))
  const openedWatch = opened ? watchOf.get(opened.id) : undefined

  return (
    <div className="arc grid gap-6 laptop:gap-8">
      {opened && <PositionAndRolesSheet coachId={coachId} player={{ id: opened.id, name: opened.player_name, position: opened.position }}
        open onOpenChange={open => { if (!open) setOpenId(null) }} quiet
        saveLabel={next ? t('seasonPlan:saveNext', { name: next.player_name }) : t('seasonPlan:saveBackPositions')} onSaved={() => setOpenId(next?.id ?? null)}
        watch={{ label: openedWatch ? 'Keep watching' : 'Watch first', pending: watch.isPending, onWatch: () => watch.mutate([opened.id], {
          onSuccess: () => setOpenId(next?.id ?? null), onError: () => setProblem(t('seasonPlan:watchFailed')),
        }) }} />}
      {watching.list.some(w => !w.ready) && <p className="text-sm text-ink-3">{t('seasonPlan:watchingReminds', { count: watching.list.filter(w => !w.ready).length, rule: ruleText(watching.list[0].rule) })}</p>}
      <section aria-labelledby="positions-progress" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="positions-progress" className="text-lg font-medium text-ink">{t('seasonPlan:placedOf', { placed: board.placed, count: board.total })}</h2>
          {change}
        </div>
        {/* Named by the heading above it; a visible label would say the count twice. */}
        <Progress value={board.placed} max={Math.max(board.total, 1)} aria-labelledby="positions-progress" />
        {waitingLine}
      </section>
      {problem && <Alert tone="danger" title={problem} />}

      {pitch ? <PositionsPitch coachId={coachId} unplaced={board.unplaced} lines={board.lines} rolesOf={roles.of} onMore={setOpenId}
        onFailed={name => setProblem(t('seasonPlan:placeFailed', { name }))} /> : <>
      <section aria-labelledby="positions-unplaced" className="grid gap-2 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h3 id="positions-unplaced" className="text-base font-medium text-ink">{t('seasonPlan:noPositionYet')} <span className="font-normal text-ink-3">· {board.unplaced.length}</span></h3>
        {board.unplaced.length === 0
          ? <p className="text-sm text-ink-2">{t('seasonPlan:everyonePlaced')}</p>
          : <>
            <ul className="divide-y divide-line">{board.unplaced.map(row)}</ul>
          </>}
      </section>

      <div className="grid items-start gap-4 laptop:grid-cols-2">
        {board.lines.map(line => (
          <section key={line.value} aria-labelledby={`positions-${line.short}`} className="grid gap-2 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
            <h3 id={`positions-${line.short}`} className="text-base font-medium text-ink">{lineGroupWord(line.short)} <span className="font-normal text-ink-3">· {line.players.length}</span></h3>
            {line.players.length === 0 ? <p className="text-sm text-ink-3">{t('seasonPlan:noneYet')}</p> : <ul className="divide-y divide-line">{line.players.map(row)}</ul>}
          </section>
        ))}
      </div>
      </>}
      {footer}
    </div>
  )
}
