import { useState, type ReactNode } from 'react'
import { i18n, useTranslation } from '@/lib/i18n'
import { optionWords } from '@/lib/games/match-words'
import { lineWord } from '@/lib/position-words'
import { lineName, slotsOf } from '@/lib/games/formations'
import {
  CONTEXT, EXPECTATIONS, PLAYER_LIMITS, RETIRED_CONTEXT, contextWord, place, playerPlan, setContext, setRole, takeOff,
  type Expectation, type PlayerPlan, type PlayerPlans,
} from '@/lib/games/lineup'
import type { Candidate } from './useGames'
import { Button } from '@/components/arc/button/button'
import { AddChip, ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Input } from '@/components/arc/input/input'
import { Combobox } from '@/components/arc/combobox/combobox'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { Select } from '@/components/arc/select/select'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { isPosition } from '@/lib/positions'
import { slotPosition } from '@/lib/squad/formation-board'
import { JOBS, jobKey, jobWords, shownJob, type JobKey } from '@/lib/games/job-words'
import { Textarea } from '@/components/arc/textarea/textarea'
import { LockedValue } from './LockedValue'
import { OnlyYou } from './OnlyYou'

/* TRAK-285 (Games 3/8): what the line-up's sheet holds (a bottom sheet on a phone, a panel beside the pitch on a
   tablet or laptop). An empty slot: who plays there, Confirmed first, then Not confirmed, then "Can't make it",
   which can't be picked. A player: one box only they see (TRAK-319, Imad 30 Oct), their job, or, left out, the coach's
   note; then context and the expectation (only the coach, until the evaluation is published). Off the pitch, bench or
   not selected sits here (Imad, 28 Oct). TRAK-287: locked at kick-off, the sheet only shows. TRAK-371 (Imad, 5 Nov):
   "Move to bench" is a real button, and the job box shows an example. TRAK-372 (Imad, 5 Nov): locked, the job and the
   note are written, not boxes; nothing written says so. TRAK-944 (Tarek, 20 Dec): off the pitch, "Move to the pitch"
   is the way back: select a place, and whoever plays there goes to the bench. Not for a child whose family said they
   can't make it, as "Who plays here?" can't select them. */

export type Target = { kind: 'slot'; slot: number } | { kind: 'player'; id: string }

/* TRAK-407: read when shown, so the words follow the language. */
const roleOptions = () => [{ value: 'bench', label: i18n.t('coachSquad:fmBench') }, { value: 'not_selected', label: i18n.t('coachMatches:notSelected') }, { value: 'not_attending', label: i18n.t('coachMatches:notAttending') }]
const rank = (player: Candidate) => player.absent ? 2 : player.confirmed ? 0 : 1
const firstName = (name: string) => name.split(/\s+/)[0] ?? name

export function PlayerPanel({ target, players, onPlayers, candidates, shape, onTarget, locked = false }: {
  target: Target
  players: PlayerPlans
  onPlayers: (players: PlayerPlans) => void
  candidates: Candidate[]
  shape: string
  onTarget: (target: Target) => void
  locked?: boolean
}) {
  const { t } = useTranslation()
  if (target.kind === 'slot' && locked) return <p className="text-caption text-ink-2">{t('coachMatches:nobodyPlaced')}</p>
  if (target.kind === 'slot') {
    const options = [...candidates].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).map(player => {
      const plan = playerPlan(players, player.id)
      const tags = [player.absent ? t('coachMatches:cantMakeItWord') : player.confirmed ? '' : t('coachMatches:tagNotConfirmed'), plan.role === 'starter' ? t('coachMatches:tagOnPitch') : '']
      return { value: player.id, label: tags.some(Boolean) ? `${player.name} (${tags.filter(Boolean).join(', ')})` : player.name, disabled: player.absent }
    })
    return <div className="grid gap-3">
      <Combobox label={t('coachMatches:whoPlaysHere')} placeholder={t('coachMatches:searchSquad')} options={options} value=""
        emptyMessage={t('coachMatches:nobodyByName')}
        onValueChange={id => { if (!id) return; onPlayers(place(players, id, target.slot)); onTarget({ kind: 'player', id }) }} />
      <p className="text-caption text-ink-3">{t('coachMatches:confirmedFirst')}</p>
    </div>
  }

  const player = candidates.find(candidate => candidate.id === target.id)
  if (!player) return <p className="text-caption text-ink-2">{t('coachMatches:noLongerInSquad')}</p>
  const plan = playerPlan(players, player.id)
  const first = firstName(player.name)
  const set = (next: Partial<PlayerPlan>) => onPlayers({ ...players, [player.id]: { ...plan, ...next } })
  const places = slotsOf(shape).map(({ slot }) => {
    const there = candidates.find(other => playerPlan(players, other.id).role === 'starter' && playerPlan(players, other.id).slot === slot)
    const name = t('coachMatches:slotTitle', { line: lineWord(lineName(shape, slot)), slot })
    return { value: String(slot), label: there ? `${name} (${there.name})` : name }
  })

  return <div className="grid gap-4">
    <p className="text-caption text-ink-2">{plan.role === 'starter' && plan.slot != null ? t('coachMatches:slotTitle', { line: lineWord(lineName(shape, plan.slot)), slot: plan.slot }) : plan.role === 'bench' ? t('coachSquad:fmBench') : plan.role === 'not_attending' ? t('coachMatches:notAttending') : t('coachMatches:notSelected')}</p>
    {player.absent && <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-caption text-ink">{t('coachMatches:familySaysCant', { name: first })}</p>}
    {locked ? null : plan.role === 'starter'
      ? <span><Button variant="secondary" size="sm" onClick={() => onPlayers(takeOff(players, player.id))}>{t('coachMatches:moveToBench')}</Button></span>
      : plan.role === 'not_attending' && player.absent
        ? <p className="text-caption text-ink-3">{t('coachMatches:staysNotAttending', { name: first })}</p>
        : <>
          {!player.absent && <Select label={t('coachMatches:moveToPitch')} description={t('coachMatches:moveToPitchNote')} placeholder={t('coachMatches:selectPlace')}
            value="" options={places} onValueChange={slot => onPlayers(place(players, player.id, Number(slot)))} />}
          <RadioGroup label={t('coachMatches:roleGroupLabel')} name={`role-${player.id}`} options={roleOptions()} value={plan.role}
            onValueChange={role => onPlayers(setRole(players, player.id, role as 'bench' | 'not_selected' | 'not_attending'))} />
        </>}
    {plan.role === 'not_attending' ? <p className="text-caption text-ink-3">{t('coachMatches:familySeesNotInSquad', { name: first })}</p>
    : plan.role === 'not_selected' ? <>
      <Private name={first}>{locked ? <LockedValue label={t('coachMatches:noteToName', { name: first })} value={plan.note.trim() || t('coachMatches:noNote')} />
        : <Textarea label={t('coachMatches:noteToName', { name: first })} rows={3} value={plan.note} maxLength={PLAYER_LIMITS.note}
            onChange={event => set({ note: event.target.value })} />}</Private>
      <p className="text-caption text-ink-3">{t('coachMatches:familySeesNotInSquad', { name: first })}</p>
    </> : <>
      <Private name={first}>{locked ? <LockedValue label={t('coachMatches:jobLabel')} value={shownJob(plan.job.trim()) || t('coachMatches:noJob')} />
        : <JobPick key={player.id} label={t('coachMatches:jobLabel')} job={plan.job} onJob={job => set({ job })}
            position={plan.role === 'starter' && plan.slot != null ? slotPosition(shape, plan.slot) : player.position} />}</Private>
      {locked ? <>
        <Private><LockedValue label={t('coachMatches:context')} value={[...plan.context.map(contextWord), plan.contextCustom?.trim()].filter(Boolean).join(', ') || t('coachSchedule:none')} /></Private>
        <Private><LockedValue label={t('coachMatches:expectation')} value={optionWords('expectation', EXPECTATIONS).find(level => level.value === plan.expectation)?.label ?? t('coachMatches:expectation_usual')} /></Private>
      </> : <>
        <Private><div className="grid gap-2">
          <p className="text-caption font-medium text-ink">{t('coachMatches:context')}</p>
          <ContextChips plan={plan} onPlan={next => onPlayers({ ...players, [player.id]: next })} />
        </div></Private>
        {/* TRAK-878 (4b, Pen): Stretch | Usual | Lead as one switch; it was three choices, one under the other. */}
        <Private><div className="grid gap-2">
          <p className="text-caption font-medium text-ink">{t('coachMatches:expectation')}</p>
          <SegmentedControl label={t('coachMatches:expectation')} className="[&>div]:w-full [&_button]:flex-1 [&_button]:px-2"
            options={optionWords('expectation', EXPECTATIONS).map(({ value, label }) => ({ value, label }))} value={plan.expectation}
            onValueChange={value => set({ expectation: value as Expectation })} />
        </div></Private>
      </>}
      <p className="text-caption text-ink-3">{t('coachMatches:familySeesStarts', { name: first })}</p>
    </>}
  </div>
}

/** Imad, 22 Dec: the lock at the right end of a field's label line, in place of "Only you see it" in the label. `name`:
 *  the player sees it too. The field's label stays its control's name. */
function Private({ name, children }: { name?: string; children: ReactNode }) {
  return <div className="relative">{children}<span className="absolute right-0 top-0"><OnlyYou name={name} small /></span></div>
}

/** Stands for Custom among the jobs; never a saved value. */
const CUSTOM_JOB = 'custom'

/** TRAK-878 (mockup, Imad 17 Dec): the job is picked from the ready-made jobs for the player's place, or Custom, which opens a
 *  box for the coach's own words. A ready-made job for another place (the player moved) stays in the list, so it still
 *  shows as picked. */
function JobPick({ label, job, position, onJob }: { label: string; job: string; position: string | null; onJob: (job: string) => void }) {
  const { t } = useTranslation()
  const key = jobKey(job)
  const ready = isPosition(position) ? JOBS[position] : []
  const list = key && !ready.includes(key) ? [...ready, key] : ready
  const [own, setOwn] = useState(() => !!job.trim() && !key)
  return <div className="grid gap-2">
    <Select label={label} value={own ? CUSTOM_JOB : key ?? ''} placeholder={t('coachMatches:pickJob')}
      options={[...list.map(value => ({ value, label: jobWords(value) })), { value: CUSTOM_JOB, label: t('coachMatches:jobCustom') }]}
      onValueChange={value => {
        setOwn(value === CUSTOM_JOB)
        if (value !== CUSTOM_JOB) onJob(jobWords(value as JobKey))
        else if (key) onJob('')
      }} />
    {own && <Textarea label={t('coachMatches:jobOwn')} rows={2} value={job} maxLength={PLAYER_LIMITS.job}
      placeholder={t('coachMatches:jobExample')} onChange={event => onJob(event.target.value)} />}
  </div>
}

/** Stands for the coach's own context among the chips; never a saved value. */
const CUSTOM = '\u0000custom'

/** TRAK-861 (Imad, 16 Dec): the context chips, then "+ Custom", which becomes a text box while the coach types their own;
 *  it then shows as a chip like the others, and unticking it removes it. A plan that has the retired Playing up an age
 *  group shows it, so it can be unticked. TRAK-358: Out of position ticked or unticked here is the coach's, so moving the
 *  player leaves it be. */
function ContextChips({ plan, onPlan }: { plan: PlayerPlan; onPlan: (plan: PlayerPlan) => void }) {
  const { t } = useTranslation()
  const [typing, setTyping] = useState(false)
  const custom = plan.contextCustom ?? ''
  const shown = !typing && custom.trim() !== ''
  const options = [...optionWords('context', plan.context.includes(RETIRED_CONTEXT.value) ? [...CONTEXT, RETIRED_CONTEXT] : CONTEXT),
    ...(shown ? [{ value: CUSTOM, label: custom.trim() }] : [])]
  return <ChipGroup label={t('coachMatches:keyContext')} options={options} value={shown ? [...plan.context, CUSTOM] : plan.context}
    onValueChange={value => onPlan({ ...setContext(plan, value.filter(tag => tag !== CUSTOM)), contextCustom: !shown || value.includes(CUSTOM) ? custom : '' })}>
    {typing
      ? <div className="w-full"><Input label={t('coachMatches:contextCustomLabel')} value={custom} maxLength={PLAYER_LIMITS.contextCustom}
          placeholder={t('coachMatches:contextCustomExample')} autoFocus
          onChange={event => onPlan({ ...plan, contextCustom: event.target.value })} onBlur={() => setTyping(false)}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); setTyping(false) } }} /></div>
      : !shown && <AddChip onClick={() => setTyping(true)}>{t('coachMatches:contextCustomAdd')}</AddChip>}
  </ChipGroup>
}
