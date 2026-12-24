import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { ChevronLeft, Pointer } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { Progress } from '@/components/arc/progress/progress'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { positionsBoard } from '@/lib/positions'
import type { Tables } from '@/integrations/supabase/types'
import { useTranslation } from '@/lib/i18n'
import { lineGroupWord } from '@/lib/position-words'
import { PlayerObjectivesSheet } from './PlayerObjectivesSheet'
import { usePlayerObjectives, useSavePlayerObjectives } from './usePlayerObjectives'
import { sameObjective, shownObjective } from '@/lib/objective-words'
import { MAX_PLAYER_OBJECTIVES, type ObjectivePick } from '@/lib/player-objectives'
import { useJoiningAnswers } from '@/lib/self-reflection'
import { useFeature } from '@/components/trak/parked'
import { RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-354 (Season plan 6/18, spec TRAK-348): step 3, Player objectives. Every placed, consented player, by line;
   a name opens their objectives, and Save and go to … goes on to the next player with none. The step saves with none.
   No position, no objectives: those players are named apart, with the way back to Positions. Players waiting for
   consent are counted, never listed, as in Positions. A link with ?player= opens that player's sheet. TRAK-795
   (Kostas, 11 Dec): watching means "no position yet", so nobody here is watched: every player stays in their line,
   and the sheet has no Watch first. Watching lives in Positions. TRAK-833 (IDP 23/27): what each player chose to work
   on when they joined comes first in their sheet, and "Add each player's choice" adds it wherever a place is free. */

type Player = Tables<'squad_players'>

export function ObjectivesStep({ coachId, seasonObjectives, onBack, onPositions, onNext }: {
  coachId: string
  seasonObjectives: { id: string; title: string }[]
  onBack: () => void
  onPositions: () => void
  /** TRAK-356: on to Share. */
  onNext: () => void
}) {
  const roster = useSquadRoster()
  const objectives = usePlayerObjectives(coachId)
  const { t } = useTranslation()
  const [openId, setOpenId] = useState<string | null>(null)
  const answers = useJoiningAnswers(coachId, useFeature('idp')).data
  const save = useSavePlayerObjectives(coachId)
  const addChoices = useMutation({ mutationFn: (list: { id: string; picked: ObjectivePick[] }[]) => Promise.all(list.map(one => save.mutateAsync(one))) })
  // A link to a player opens their sheet here, once.
  const [params, setParams] = useSearchParams()
  const asked = useRef(params.get('player'))
  useEffect(() => {
    if (!asked.current || roster.isPending) return
    if (roster.players.some(p => p.id === asked.current)) setOpenId(asked.current)
    asked.current = null
    setParams(current => { const next = new URLSearchParams(current); next.delete('player'); return next }, { replace: true })
  }, [roster.isPending, roster.players, setParams])

  if (roster.error || objectives.error) return <LoadError what={t('seasonPlan:squadObjectivesWhat')} onRetry={() => { roster.retry(); void objectives.refetch() }} />
  if (roster.isPending || objectives.isPending) return <LoadingSkeleton label={t('seasonPlan:loadingSquadObjectives')} lines={4} className="pt-2" />
  const board = positionsBoard(roster.players, roster.consentPending)
  const placed = board.lines.flatMap(line => line.players)
  const withSome = placed.filter(p => objectives.of(p.id).length > 0).length
  // A player's choice on joining, while it isn't theirs already and a place is free.
  const choiceOf = (id: string) => answers?.get(id)?.next_title ?? undefined
  const picks = (id: string): ObjectivePick[] => objectives.of(id).map(({ title, source, seasonObjectiveId }) => ({ title, source, seasonObjectiveId }))
  const choices = placed.flatMap(p => {
    const choice = choiceOf(p.id), held = objectives.of(p.id)
    return choice && held.length < MAX_PLAYER_OBJECTIVES && !held.some(o => sameObjective(o.title, choice))
      ? [{ id: p.id, picked: [...picks(p.id), { title: choice, source: 'own' as const, seasonObjectiveId: null }] }] : []
  })

  // Save · next: the next placed player after this one with no objective yet.
  const opened = placed.find(p => p.id === openId)
  const after = opened ? [...placed.slice(placed.indexOf(opened) + 1), ...placed.slice(0, placed.indexOf(opened))] : []
  const next = after.find(p => objectives.of(p.id).length === 0)

  const row = (player: Player) => {
    const held = objectives.of(player.id)
    return <li key={player.id}>
      <RowButton onClick={() => setOpenId(player.id)} aria-haspopup="dialog"
        className="flex w-full items-center gap-3 rounded-lg py-2 text-left">
        <PlayerFace name={player.player_name} playerId={player.id} size="sm" />
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-caption font-medium text-ink">{player.player_name}</span>
          <span className={`text-note ${held.length ? 'text-ink-3' : 'font-medium text-ink'}`}>{held.length ? held.map(o => shownObjective(o.title)).join(', ') : t('seasonPlan:noObjectiveYet')}</span>
        </span>
      </RowButton>
    </li>
  }

  return (
    <div className="arc grid gap-6 laptop:gap-8">
      {opened && <PlayerObjectivesSheet coachId={coachId} player={{ id: opened.id, name: opened.player_name, position: opened.position }}
        seasonObjectives={seasonObjectives} choice={choiceOf(opened.id)} open onOpenChange={open => { if (!open) setOpenId(null) }} quiet
        saveLabel={next ? t('seasonPlan:saveNext', { name: next.player_name }) : t('seasonPlan:saveBackList')} onSaved={() => setOpenId(next?.id ?? null)} />}

      <section aria-labelledby="objectives-progress" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h2 id="objectives-progress" className={SECTION_LABEL}>{t('seasonPlan:everyonesObjectives')}</h2>
        <p id="objectives-count" className="text-caption text-ink-2">{t('seasonPlan:haveOneOrTwo', { count: withSome, players: t('seasonPlan:playersCount', { count: placed.length }) })}</p>
        <Progress value={withSome} max={Math.max(placed.length, 1)} aria-labelledby="objectives-count" />
        {board.waiting > 0 && <p className="text-caption text-ink-3">{t('seasonPlan:waitingConsent', { count: board.waiting })}</p>}
      </section>

      {choices.length > 0 && <Button variant="ghost" className="w-full" loading={addChoices.isPending} onClick={() => addChoices.mutate(choices)}>
        <Pointer size={16} aria-hidden="true" />{t('seasonPlan:addChoices', { count: choices.length })}
      </Button>}
      {addChoices.isError && <Alert tone="danger" title={t('seasonPlan:couldntSaveShort')} />}

      {board.unplaced.length > 0 && <section aria-labelledby="objectives-unplaced" className="grid gap-2 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h3 id="objectives-unplaced" className="text-body font-medium text-ink">{t('seasonPlan:noPositionYet')} <span className="font-normal text-ink-3">({board.unplaced.length})</span></h3>
        <p className="text-caption text-ink-2">{board.unplaced.map(p => p.player_name).join(', ')}</p>
        <span className="justify-self-start"><Button variant="secondary" size="sm" onClick={onPositions}>{t('seasonPlan:goToPositions')}</Button></span>
      </section>}

      <div className="grid items-start gap-4 laptop:grid-cols-2">
        {board.lines.filter(line => line.players.length > 0).map(line => (
          <section key={line.value} aria-labelledby={`objectives-${line.short}`} className="grid gap-1 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
            <h3 id={`objectives-${line.short}`} className="text-body font-medium text-ink">{lineGroupWord(line.short)} <span className="font-normal text-ink-3">({line.players.length})</span></h3>
            <ul className="m-0 list-none divide-y divide-line p-0">{line.players.map(row)}</ul>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" />{t('seasonPlan:backPositions')}</Button>
        <Button className="pine-buttons" onClick={onNext}>{t('seasonPlan:nextShare')}</Button>
      </div>
    </div>
  )
}
