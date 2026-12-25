import { useRef, useState } from 'react'
import { useTranslation } from '@/lib/i18n'
import { optionWords } from '@/lib/games/match-words'
import { AGAINST, DID_JOB, EVALUATION_LIMITS, answerOf, hasPlayed, isAnswered, lastName, whoPlayed, type Against, type Answer, type DidJob, type EvaluationForm } from '@/lib/games/evaluation'
import { EXPECTATIONS, contextInWords, playerPlan, type PlayerPlans } from '@/lib/games/lineup'
import { lineName } from '@/lib/games/formations'
import { lineWord } from '@/lib/position-words'
import { shownJob } from '@/lib/games/job-words'
import { Avatar } from '@/components/arc/avatar/avatar'
import { Button } from '@/components/arc/button/button'
import { Textarea } from '@/components/arc/textarea/textarea'
import { usePlayerPictures } from '@/components/coach/squad/usePlayerPictures'
import { LockedValue } from './LockedValue'
import { EvaluationBench, EvaluationPitch, type Face } from './EvaluationBoard'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-288 (Games 6/8): the evaluation's Players step. TRAK-518 (Imad, 20 Nov): every answer starts empty. TRAK-447: a
   player the plan gave no job isn't asked "Did the job?". TRAK-926 (Coach reimagined 5/6, mockup #evaluation-u18): the
   line-up's pitch and the bench open each player who played, beside one panel from a laptop up and above it on a phone:
   kit number and name, where they played, their job and expected level as plain text, two quiet segmented answers
   (pine marks only the chosen one) and a note. "Next: <name>" saves the draft and opens the next player still to do;
   after the last it reads "Next: Publish". */

type Player = { id: string; name: string; shirt: number | null }

/** One answer as a row of equal buttons on grey: native radios, so the keys work as a radio group's do. */
function QuietChoice({ label, name, options, value, onChange }: {
  label: string; name: string; options: { value: string; label: string }[]; value: string | null; onChange: (value: string) => void
}) {
  return <fieldset>
    <legend className="pb-2.5 text-body font-semibold text-ink">{label}</legend>
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-ground p-1">
      {options.map(option => <label key={option.value} className="grid h-10 cursor-pointer place-items-center rounded-[9px] px-2 text-center font-medium text-ink-2 motion-safe:transition-colors hover:bg-surface/70 hover:text-ink has-[:checked]:bg-brand has-[:checked]:font-semibold has-[:checked]:text-on-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary">
        <input type="radio" className="sr-only" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
        {option.label}
      </label>)}
    </div>
  </fieldset>
}

export function PlayersStep({ form, onFormChange, starters, bench, plans, shape, onNext, onDone }: {
  form: EvaluationForm; onFormChange: (form: EvaluationForm) => void
  /** As the line-up locked at kick-off: the starters by slot, and the bench. */
  starters: Player[]; bench: Player[]
  plans: PlayerPlans; shape: string | null
  /** "Next: <name>": saves the draft. */
  onNext: () => void
  /** "Next: Publish", after the last player. */
  onDone: () => void
}) {
  const { t } = useTranslation()
  const pictures = usePlayerPictures([...starters, ...bench].map(player => player.id))
  const panel = useRef<HTMLDivElement>(null)
  const played = whoPlayed(form, starters, bench)
  const playedIds = new Set(played.map(player => player.id))
  const hasJob = (id: string) => !!playerPlan(plans, id).job.trim()
  const isDone = (id: string) => isAnswered(answerOf(form, id), hasJob(id))
  // The first player still to do opens; after that, whoever the coach opens.
  const [picked, setPicked] = useState(() => played.find(player => !isDone(player.id))?.id ?? played[0]?.id ?? null)
  const open = played.find(player => player.id === picked) ?? played[0]
  const face = (player: Player, detail?: string): Face =>
    ({ id: player.id, name: player.name, picture: pictures.get(player.id), played: playedIds.has(player.id), done: playedIds.has(player.id) && isDone(player.id), detail })

  // The pitch: who started in each slot, or who started in their place (TRAK-519); a starter who didn't play is dimmed.
  const instead = new Set(Object.values(form.instead))
  const slotOf = new Map<string, number>()
  const onPitch = new Map<number, Face>()
  for (const starter of starters) {
    const slot = playerPlan(plans, starter.id).slot
    if (slot == null) continue
    const there = hasPlayed(form, starter.id, true) ? starter : bench.find(player => player.id === form.instead[starter.id]) ?? starter
    slotOf.set(there.id, slot)
    onPitch.set(slot, face(there))
  }
  const board = shape && onPitch.size > 0
  // The bench: who came on first, then the unused. With no line-up, everyone listed, as Result marked them (TRAK-844).
  const off = (board ? bench.filter(player => !instead.has(player.id)) : [...starters, ...bench])
    .map(player => face(player, !playedIds.has(player.id) ? t('coachMatches:benchUnused')
      : !board && form.started?.[player.id] ? t('coachMatches:benchStarted') : t('coachMatches:benchCameOn')))
    .sort((a, b) => Number(b.played) - Number(a.played))
  const done = played.filter(player => isDone(player.id)).length
  const opener = (id: string) => setPicked(id)
  const where = open && [slotOf.has(open.id) && shape ? lineWord(lineName(shape, slotOf.get(open.id)!))
    : form.started?.[open.id] ? t('coachMatches:benchStarted') : t('coachMatches:benchCameOn'),
  ...contextInWords(playerPlan(plans, open.id).context, playerPlan(plans, open.id).contextCustom)].join(', ')
  // The next player still to do, after the open one and round to the start.
  const at = open ? played.indexOf(open) : 0
  const next = [...played.slice(at + 1), ...played.slice(0, at)].find(player => !isDone(player.id)) ?? null

  return <section aria-labelledby="evaluation-players" className="grid min-w-0 grid-cols-1 content-start gap-5 laptop:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)] laptop:items-start laptop:gap-6">
    <h2 id="evaluation-players" className="sr-only">{t('coachMatches:againstExpected')}</h2>
    {/* grid-cols-1 (minmax(0, 1fr)): a long bench scrolls in its card, never widens the pitch or the page. */}
    <div className="grid min-w-0 grid-cols-1 gap-3.5">
      {board && <EvaluationPitch label={t('coachMatches:evPitchLabel', { shape })} shape={shape} starters={onPitch} open={open?.id ?? null} onOpen={opener} />}
      {off.length > 0 && <EvaluationBench label={board ? t('coachSquad:fmBench') : t('coachMatches:whoPlayed')} faces={off} open={open?.id ?? null} onOpen={opener} />}
      {played.length > 0 && <p className="flex items-center gap-4">
        <span className="shrink-0 text-caption text-ink-3"><b className="font-kit kit-row leading-none text-ink">{t('coachMatches:evDoneOf', { done, count: played.length })}</b> {t('coachMatches:evDoneWord')}</span>
        <span aria-hidden="true" className="grid flex-1 auto-cols-fr grid-flow-col gap-1">
          {played.map((player, i) => <i key={player.id} className={`h-[5px] rounded-[3px] motion-safe:transition-colors ${i < done ? 'bg-brand' : 'bg-line'}`} />)}
        </span>
      </p>}
    </div>
    {open
      ? <div ref={panel} className="scroll-mt-4">
          <PlayerAnswers key={open.id} player={open} picture={pictures.get(open.id)} form={form} onFormChange={onFormChange} plans={plans}
            where={where || ''} next={next}
            onNext={id => {
              onNext()
              setPicked(id)
              // On a phone and a tablet the panel sits under the pitch: keep it in view.
              if (!window.matchMedia?.('(min-width: 1024px) and (min-height: 500px)').matches) panel.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
            }}
            onDone={onDone} />
        </div>
      : <p className="text-caption text-ink-3">{t('coachMatches:nobodyTicked')}</p>}
  </section>
}

function PlayerAnswers({ player, picture, where, form, onFormChange, plans, next, onNext, onDone }: {
  player: Player; picture?: string; where: string; form: EvaluationForm; onFormChange: (form: EvaluationForm) => void; plans: PlayerPlans
  next: Player | null; onNext: (id: string) => void; onDone: () => void
}) {
  const { t } = useTranslation()
  const answer = answerOf(form, player.id)
  const plan = playerPlan(plans, player.id)
  const set = (change: Partial<Answer>) => onFormChange({ ...form, answers: { ...form.answers, [player.id]: { ...answer, ...change } } })
  const level = optionWords('expectation', EXPECTATIONS).find(option => option.value === plan.expectation)!.label
  return <div className={`grid gap-[18px] ${CARD}`}>
    <div className="flex items-center gap-3.5">
      <Avatar name={player.name} src={picture} size="lg" aria-hidden="true" className="!size-14" />
      <div className="min-w-0">
        <h3 className="flex items-baseline gap-2.5 text-card font-semibold text-ink">
          {player.shirt != null && <span className="font-kit kit-row leading-none">{player.shirt}</span>}
          <span className="truncate">{player.name}</span>
        </h3>
        <p className="text-caption text-ink-3">{where}</p>
      </div>
    </div>
    <div className="grid gap-1 rounded-xl bg-ground px-4 py-3.5">
      <span className="text-caption text-ink-2">{t('coachMatches:job')}</span>
      <p className="text-body text-ink">{shownJob(plan.job.trim()) || t('coachMatches:noJob')}</p>
      <span className="text-caption text-ink-3">{t('coachMatches:expectedLevel', { level })}</span>
    </div>
    {plan.job.trim()
      ? <QuietChoice label={t('coachMatches:didTheJob')} name={`did-job-${player.id}`} options={optionWords('didJob', DID_JOB)} value={answer.didJob}
          onChange={value => set({ didJob: value as DidJob })} />
      : <LockedValue label={t('coachMatches:didTheJob')} value={t('coachMatches:notApplicable')} />}
    <QuietChoice label={t('coachMatches:againstExpectation')} name={`against-${player.id}`} options={optionWords('against', AGAINST)} value={answer.against}
      onChange={value => set({ against: value as Against })} />
    <Textarea label={t('coachMatches:note')} placeholder={t('coachMatches:noteExample')} value={answer.note} rows={3}
      maxLength={EVALUATION_LIMITS.note} onChange={event => set({ note: event.target.value })} />
    {next
      ? <Button variant="secondary" className="w-full" onClick={() => onNext(next.id)}>{t('coachMatches:nextName', { name: lastName(next.name) })}</Button>
      : <Button variant="secondary" className="w-full" onClick={onDone}>{t('coachMatches:nextPublish')}</Button>}
  </div>
}
