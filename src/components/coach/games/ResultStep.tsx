import { useState } from 'react'
import { useTranslation } from '@/lib/i18n'
import { optionWords } from '@/lib/games/match-words'
import { EVALUATION_LIMITS, PLAN_WORKED, hasPlayed, markedStarters, movesOf, setCameOn, setMoves, setPlayed, setStarted, startInstead, startLine,
  whoPlayed, withScore, type EvaluationForm, type PlanWorked, type ScoredGoal } from '@/lib/games/evaluation'
import { FORMATS, type Format } from '@/lib/games/formations'
import type { PlayerPlans } from '@/lib/games/lineup'
import { isPosition } from '@/lib/positions'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import { NumberField } from '@/components/arc/number-field/number-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Select } from '@/components/arc/select/select'
import { Textarea } from '@/components/arc/textarea/textarea'
import { OnlyYou } from './OnlyYou'
import { LineButton, WherePlayedSheet } from './WherePlayed'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-288 (Games 6/8): the evaluation's Result step (TRAK-282). The score; for each of our goals, who scored and who
   assisted, from the players who played; how they scored, only the coach's; and who played: the starters ticked until
   the coach unticks them, the bench ticked when they came on. No minutes (Imad, 29 Oct). TRAK-374 (Imad, 5 Nov): "Did
   the plan work?" for each instruction as it locked (the Team step's, gone); How they scored only once they scored,
   with the Scouting lock. TRAK-829: with idp, where each one played (WherePlayed.tsx). TRAK-844: with idp and no line-up,
   the match's size and who started, up to it. */

const NONE = 'none'
const OWN = 'own'
const card = `grid min-w-0 content-start gap-4 ${CARD_EDGE} p-5`
type Listed = { id: string; name: string; position?: string | null }

export function ResultStep({ form, onFormChange, starters, bench, goals, plans, shape, lines = false, defaultSize = 11 }: {
  form: EvaluationForm; onFormChange: (form: EvaluationForm) => void; starters: Listed[]; bench: Listed[]
  /** The plan's instructions in order, as they locked at kick-off. */
  goals: string[]
  /** TRAK-829: the line-up and its shape as they locked, for where each one started; `lines` with idp on. */
  plans: PlayerPlans; shape: string | null; lines?: boolean
  /** TRAK-844: the size a match with no line-up starts from (the plan's, else the squad's default formation's). */
  defaultSize?: Format
}) {
  const { t } = useTranslation()
  const [where, setWhere] = useState<Listed | null>(null)
  const played = whoPlayed(form, starters, bench)
  const taken = new Set(Object.values(form.instead))
  // TRAK-844: with no line-up, the coach says who started, up to the match's size.
  const free = lines && starters.length === 0
  const size = form.size ?? defaultSize
  const marked = free ? markedStarters(form, bench) : []
  const count = t(marked.length >= size ? 'coachMatches:startedFull' : 'coachMatches:startedCount', { n: marked.length, size })
  const cameOn = bench.filter(player => !taken.has(player.id) && !marked.includes(player))
  const setGoal = (index: number, next: Partial<ScoredGoal>) =>
    onFormChange({ ...form, goals: form.goals.map((goal, i) => i === index ? { ...goal, ...next } : goal) })
  const pick = (value: string) => value === NONE ? null : value
  const answer = (index: number, value: PlanWorked) =>
    onFormChange({ ...form, planWorked: goals.map((_, i) => i === index ? value : form.planWorked[i] ?? null) })
  // TRAK-829: a bench player ticked on came on at their profile's position, until the coach says otherwise.
  const play = (player: Listed, on: boolean) => {
    const next = setPlayed(form, player.id, on)
    return lines && on && !form.lines?.[player.id] && isPosition(player.position) ? setCameOn(next, player.id, player.position) : next
  }
  const lineButton = (player: Listed) => {
    const start = startLine(form, player.id, plans, shape)
    return <LineButton name={player.name} line={start.line} moves={movesOf(form, player.id)} onOpen={() => setWhere(player)} />
  }
  const tick = (player: Listed, starter: boolean) => {
    const box = <Checkbox key={player.id} label={player.name}
      checked={hasPlayed(form, player.id, starter)} onCheckedChange={next => onFormChange(play(player, next === true))} />
    return lines && hasPlayed(form, player.id, starter)
      ? <div key={player.id} className="flex items-center justify-between gap-3">{box}{lineButton(player)}</div> : box
  }
  const instead = (starter: Listed) => bench.find(b => b.id === form.instead[starter.id])

  return (
    // TRAK-878 (N1, Imad 17 Dec): one column, as Home.
    <div className="grid gap-4">
      <div className="grid min-w-0 gap-4">
        <section aria-labelledby="evaluation-result" className={card}>
          <h2 id="evaluation-result" className={SECTION_LABEL}>{t('coachMatches:evStepResult')}</h2>
          <div className="flex flex-wrap items-end gap-4">
            <NumberField label={t('coachSchedule:ourScore')} value={form.ourScore} min={0} max={EVALUATION_LIMITS.score}
              onValueChange={value => onFormChange(withScore(form, value))} />
            <NumberField label={t('coachSchedule:theirScore')} value={form.theirScore} min={0} max={EVALUATION_LIMITS.score}
              onValueChange={value => onFormChange({ ...form, theirScore: value })} />
          </div>
          {/* TRAK-517 (Imad, 20 Nov): room between the score and "Goal 1", with a light line as the page's other parts. */}
          {form.goals.length > 0 && <ol className="grid gap-4 border-t border-line pt-4">
            {form.goals.map((goal, index) => <li key={index}>
              {/* One above the other: side by side, half a laptop's width cut the names short. */}
              <fieldset className="grid gap-3">
                <legend className="mb-2 text-caption font-medium text-ink">{t('coachMatches:goalN', { n: index + 1 })}</legend>
                {/* TRAK-447: an own goal credits nobody, so it has no scorer and no assist to pick. */}
                <Select label={t('coachMatches:scoredBy')} value={goal.own ? OWN : goal.scorer ?? NONE}
                  onValueChange={value => setGoal(index, value === OWN ? { scorer: null, assist: null, own: true }
                    : { scorer: pick(value), own: false, ...(value === goal.assist && { assist: null }) })}
                  options={[{ value: NONE, label: t('coachMatches:notRecorded') }, { value: OWN, label: t('coachMatches:ownGoal') }, ...played.map(p => ({ value: p.id, label: p.name }))]} />
                {!goal.own && <Select label={t('coachMatches:assist')} value={goal.assist ?? NONE} onValueChange={value => setGoal(index, { assist: pick(value) })}
                  options={[{ value: NONE, label: t('coachMatches:noAssist') }, ...played.filter(p => p.id !== goal.scorer).map(p => ({ value: p.id, label: p.name }))]} />}
              </fieldset>
            </li>)}
          </ol>}
        </section>

        {form.theirScore > 0 && <section aria-labelledby="evaluation-how" className={card}>
          <div className="flex items-start justify-between gap-3">
            <h2 id="evaluation-how" className={SECTION_LABEL}>{t('coachMatches:howTheyScored')}</h2>
            <OnlyYou what={t('coachMatches:howTheyScoredWhat')} />
          </div>
          <Textarea label={t('coachMatches:howGoalsCame')} rows={3} value={form.howTheyScored} maxLength={EVALUATION_LIMITS.howTheyScored}
            onChange={event => onFormChange({ ...form, howTheyScored: event.target.value })} />
        </section>}

        {goals.length > 0 && <section aria-labelledby="evaluation-team" className={card}>
          <h2 id="evaluation-team" className={SECTION_LABEL}>{t('coachMatches:didPlanWork')}</h2>
          {goals.map((goal, index) => <div key={index} className="grid gap-2">
            <p className="text-caption font-medium text-ink">{goal}</p>
            {/* TRAK-852 (Imad, 16 Dec): one switch under each instruction. They were three rows. */}
            <SegmentedControl label={goal} className="[&>div]:w-full [&_button]:flex-1 [&_button]:px-2" options={optionWords('planWorked', PLAN_WORKED)}
              value={form.planWorked[index] ?? ''} onValueChange={value => answer(index, value as PlanWorked)} />
          </div>)}
        </section>}
      </div>

      <section aria-labelledby="evaluation-played" className={card}>
        <h2 id="evaluation-played" className={SECTION_LABEL}>{t('coachMatches:whoPlayed')}</h2>
        {starters.length + bench.length === 0 ? <p className="text-caption text-ink-2">{t('coachMatches:nobodyRecordable')}</p> : <>
          {free && <div className="grid gap-2">
            {/* A size below who already started can't be picked: the coach unmarks first. */}
            <Select label={t('coachMatches:matchSize')} value={String(size)} onValueChange={value => onFormChange({ ...form, size: Number(value) as Format })}
              options={FORMATS.map(f => ({ value: String(f), label: t('coachMatches:aSide', { size: f }), disabled: f < marked.length }))} />
            <p aria-live="polite" className="text-caption text-ink-2">{count}</p>
          </div>}
          {marked.length > 0 && <fieldset className="grid gap-2">
            <legend className="mb-2 text-caption font-medium text-ink">{t('coachMatches:started')}</legend>
            {marked.map(player => tick(player, false))}
          </fieldset>}
          {starters.length > 0 && <fieldset className="grid gap-2">
            <legend className="mb-2 text-caption font-medium text-ink">{t('coachMatches:started')}</legend>
            {starters.map(player => <div key={player.id} className="grid gap-2">
              {tick(player, true)}
              {/* TRAK-519 (Imad, 21 Nov): a starter who didn't show, and who started in their place. */}
              {!hasPlayed(form, player.id, true) && <div className="flex items-end gap-3 pl-8">
                <div className="min-w-0 flex-1"><Select label={t('coachMatches:startedInsteadOf', { name: player.name.split(/\s+/)[0] })} value={form.instead[player.id] ?? NONE}
                  onValueChange={value => onFormChange(startInstead(form, player.id, pick(value)))}
                  options={[{ value: NONE, label: t('coachMatches:nobodyInstead') },
                    ...bench.filter(b => !taken.has(b.id) || form.instead[player.id] === b.id).map(b => ({ value: b.id, label: b.name }))]} /></div>
                {lines && instead(player) && lineButton(instead(player)!)}
              </div>}
            </div>)}
          </fieldset>}
          {cameOn.length > 0 && <fieldset className="grid gap-2">
            <legend className="mb-2 text-caption font-medium text-ink">{starters.length || marked.length ? t('coachMatches:cameOn') : t('coachMatches:played')}</legend>
            {cameOn.map(player => tick(player, false))}
          </fieldset>}
        </>}
      </section>
      {where && (() => {
        const start = startLine(form, where.id, plans, shape)
        const on = !!form.started?.[where.id]
        return <WherePlayedSheet name={where.name} line={start.line} locked={start.locked} moves={movesOf(form, where.id)}
          start={free ? { on, full: !on && marked.length >= size ? count : null } : undefined}
          onStart={next => onFormChange(setStarted(form, where.id, next, size))}
          onCameOn={line => onFormChange(setCameOn(form, where.id, line))} onMoves={moves => onFormChange(setMoves(form, where.id, moves))}
          onClose={() => setWhere(null)} />
      })()}
    </div>
  )
}
