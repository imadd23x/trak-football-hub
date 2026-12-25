import { i18n, useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import type { EventRow } from '@/lib/coach-events'
import type { PlayerPlans } from '@/lib/games/lineup'
import { formToSave, lineUpAtKickOff, publishSummary, type EvaluationForm } from '@/lib/games/evaluation'
import type { useWhoCanCome } from './useGames'
import { ResultStep } from './ResultStep'
import { PlayersStep } from './PlayersStep'
import { PublishStep, ReviewPreview, type PublishChoices } from './PublishStep'
import { GameHistory } from './GameHistory'
import { PlayerOfTheMatch } from './PlayerOfTheMatch'
import { LoadError } from '@/components/trak'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useFeature } from '@/components/trak/parked'
import { useFormations } from '@/components/coach/squad/formations/useFormations'
import type { Format } from '@/lib/games/formations'
import { defaultFormation } from '@/lib/season-plan-page'
import { RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-288 (Games 6/8): the Evaluation tab. It opens at full time; before that it says when. Its steps,
   read against the plan as it locked at kick-off, as one draft only the coach sees: Save draft saves
   every step at once and never publishes. The game page holds what's entered and the step, above its tabs, as it does
   for the plan. TRAK-289: Publish saves what's entered, then publishes it, and the loop closes: the alert, what each
   reads, and the game's History. Published is final. In the app only: no email, no push. TRAK-374 (Imad, 5 Nov): Result
   (with "Did the plan work?"), Player evaluation and Publish, any of them from the stepper; Arc's Draft badge in the
   bar, and no saved-at alert, moon or "sleep on it" (the 09:00 nudge stays on Home's Needs you). Match header (Imad,
   6 Nov): Save draft moves to the match's header, so the page holds the draft's saving and publishing
   (useEvaluationDraft); the bottom bar keeps Back, the Draft badge and Next. */

/* TRAK-407: read when shown, so the words follow the language. */
const steps = () => [{ id: 'result', label: i18n.t('coachMatches:evStepResult') }, { id: 'players', label: i18n.t('coachMatches:evStepPlayers') }, { id: 'publish', label: i18n.t('coachHome:publish') }]
const next = (step: number) => (step === 0 ? i18n.t('coachMatches:nextPlayers') : i18n.t('coachMatches:nextPublish'))
// The database says why it refused: not full time yet, published, a missing answer, or a child who can't be recorded.
const said = (error: { code?: string; message?: string }, otherwise: string) =>
  (error.code === 'P0001' || error.code === '42501') && error.message ? refusalText(error.message) : otherwise

/** Who the evaluation is about: the line-up as it locked at kick-off, among players who can still be recorded. */
export function evaluationLineUp(plans: PlayerPlans, players: ReturnType<typeof useWhoCanCome>['players']) {
  const { starters, bench } = lineUpAtKickOff(plans, players)
  const listed = [...starters.map(p => ({ id: p.id, name: p.name, starter: true })), ...bench.map(p => ({ id: p.id, name: p.name, starter: false }))]
  return { starters, bench, listed }
}

/** The evaluation as a draft: what Save draft and Publish write, and what they said. `change` is the form's onChange. */
export function useEvaluationDraft({ game, form, onFormChange, listed, onSaved }: {
  game: EventRow; form: EvaluationForm; onFormChange: (form: EvaluationForm) => void
  /** After Save draft has saved. */
  onSaved?: () => void
  listed: ReturnType<typeof evaluationLineUp>['listed']
}) {
  const { user } = useAuth()
  const client = useQueryClient()
  const [savedNow, setSavedNow] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [publishProblem, setPublishProblem] = useState<string | null>(null)
  // Who got it, as publish counted (a child who can no longer be recorded is skipped).
  const [published, setPublished] = useState<{ reviews: number; skipped: number } | null>(null)
  // Every change counts, so a save that lands after more typing doesn't say "Saved" for what it never sent.
  const version = useRef(0)
  const change = (next: EvaluationForm) => {
    version.current += 1
    onFormChange(next)
    setSavedNow(false)
    setProblem(null)
    setPublishProblem(null)
  }
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: ['coach', user?.id, 'game-evaluation', game.id] }),
    client.invalidateQueries({ queryKey: ['coach', user?.id, 'game-evaluations'] }),
    client.invalidateQueries({ queryKey: ['coach', user?.id, 'owed-events'] }),
  ])

  const save = useMutation({
    mutationFn: async ({ args }: { args: ReturnType<typeof formToSave>; version: number; quiet: boolean }) => {
      const { error } = await supabase.rpc('save_game_evaluation', args)
      if (error) throw error
    },
    onSuccess: (_, sent) => {
      if (sent.version === version.current) setSavedNow(true)
      if (!sent.quiet) onSaved?.()
      void refresh()
    },
    onError: (error: { code?: string; message?: string }) => setProblem(said(error, i18n.t('coachMatches:evSaveFailed'))),
  })

  // What's on screen is saved first, so what goes out is what the coach sees.
  const publish = useMutation({
    mutationFn: async ({ args, choices }: { args: ReturnType<typeof formToSave>; choices: PublishChoices }) => {
      const saved = await supabase.rpc('save_game_evaluation', args)
      if (saved.error) throw saved.error
      const { data, error } = await supabase.rpc('publish_game_evaluation',
        { p_event_id: game.id, p_competition: choices.competition || null, p_home_away: choices.homeAway || null })
      if (error) throw error
      return data as { reviews: number; skipped: string[] }
    },
    // Awaited, so the closed loop shows as soon as the button stops loading.
    onSuccess: async result => {
      setPublished({ reviews: result.reviews, skipped: result.skipped.length })
      await Promise.all([refresh(), client.invalidateQueries({ queryKey: ['coach', user?.id, 'game-share-log', game.id] })])
    },
    onError: (error: { code?: string; message?: string }) => setPublishProblem(said(error, i18n.t('coachMatches:evPublishFailed'))),
  })

  return {
    change, saving: save.isPending, savedNow, problem, published, publishing: publish.isPending, publishProblem,
    /** `quiet` (TRAK-926's "Next: <name>"): no "Saved" toast on a phone; the header's Save draft still reads Saved. */
    submit: (quiet?: boolean) => save.mutate({ args: formToSave(game.id, form, listed), version: version.current, quiet: quiet === true }),
    publish: (choices: PublishChoices) => { setPublishProblem(null); publish.mutate({ args: formToSave(game.id, form, listed), choices }) },
  }
}

export function Evaluation({ game, opensAt, who, plans, shape = null, planFormat = null, planGoals, form, draft, step, onStep, savedAt, publishedAt, planCreatedAt }: {
  game: EventRow
  /** Full time as the header shows it ("12:30") while it's still to come; null once it has passed. */
  opensAt: string | null
  who: ReturnType<typeof useWhoCanCome>
  /** The line-up and the plan's goals, as they locked at kick-off. */
  plans: PlayerPlans; planGoals: string[]
  /** TRAK-829: the line-up's shape ('4-4-2'), for the line each starter started on. */
  shape?: string | null
  /** TRAK-844: the plan's format; null with no plan, when a match with no line-up starts from the squad's default formation. */
  planFormat?: Format | null
  form: EvaluationForm; draft: ReturnType<typeof useEvaluationDraft>; step: number; onStep: (step: number) => void
  /** When the draft was last saved, and when it was published; null before. */
  savedAt: string | null; publishedAt: string | null
  /** For the History: when the plan was first saved; null without one. */
  planCreatedAt: string | null
}) {
  const { user, profile } = useAuth()
  const { t } = useTranslation()
  const lines = useFeature('idp')
  const formations = useFormations(user?.id ?? '', game.squad ?? '', lines && planFormat === null && !!game.squad && !!user)
  const defaultSize = planFormat ?? defaultFormation(formations.data ?? [])?.format ?? 11
  const { change, published } = draft
  if (opensAt !== null) {
    // TRAK-516 (Imad, 20 Nov): the title says when it opens; the line explaining the evaluation under it went.
    return <div className="pt-4"><EmptyState icon={<ClipboardCheck size={24} strokeWidth={1.5} />} title={t('coachMatches:opensAtFullTime', { when: opensAt })} /></div>
  }
  if (who.error) return <div className="pt-4"><LoadError what={t('coachMatches:whoPlayedWhat')} onRetry={who.retry} /></div>
  if (who.isPending) return <LoadingSkeleton label={t('coachMatches:loadingWhoPlayed')} lines={1} avatar rows={4} className="pt-6" />

  const { starters, bench, listed } = evaluationLineUp(plans, who.players)
  const named = (players: typeof starters) => players.map(p => ({ id: p.id, name: p.name, position: p.position }))
  const coachName = profile?.full_name?.trim() || null

  if (publishedAt) {
    const reached = published?.reviews ?? publishSummary(form, listed, plans).players
    return (
      <div className="grid gap-5 pt-4">
        <Alert tone="success" title={t('coachMatches:publishedTo', { count: reached })}>
          {published?.skipped ? t('coachMatches:skippedGotNothing', { count: published.skipped }) : t('coachMatches:publishedFinal')}
        </Alert>
        {/* TRAK-746: Player of the match, from the players in the match (the line-up, or the squad without one). */}
        <PlayerOfTheMatch eventId={game.id} players={listed} />
        {/* TRAK-878 (N1): one column. */}
        <div className="grid gap-4">
          {/* A div, not a section: the timeline is the History region itself. */}
          <div className="grid min-w-0 content-start gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
            <h2 className={SECTION_LABEL}>{t('coachMatches:history')}</h2>
            <GameHistory game={game} planCreatedAt={planCreatedAt} savedAt={savedAt} publishedAt={publishedAt} />
          </div>
          <ReviewPreview eventId={game.id} form={form} listed={listed} plans={plans} coachName={coachName} />
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-5 pt-4">
      {/* TRAK-926 (mockup): the steps as three thin lines with their labels, pine up to the open one; any of them opens. */}
      <ol aria-label={t('nav:evaluation')} className="grid grid-cols-3 gap-1.5 tablet:gap-3">
        {steps().map((entry, i) => <li key={entry.id}>
          <RowButton aria-current={i === step ? 'step' : undefined} onClick={() => onStep(i)}
            className={`w-full border-t-2 pt-3 text-left text-meta motion-safe:transition-colors ${
              i <= step ? 'border-brand' : 'border-line'} ${i === step ? 'font-semibold text-ink' : 'text-ink-2 hover:text-ink'}`}>{entry.label}</RowButton>
        </li>)}
      </ol>
      {step === 0 ? <ResultStep form={form} onFormChange={change} starters={named(starters)} bench={named(bench)} goals={planGoals}
          plans={plans} shape={shape} lines={lines} defaultSize={defaultSize} />
        : step === 1 ? <PlayersStep form={form} onFormChange={change} starters={starters} bench={bench} plans={plans} shape={shape}
            onNext={() => draft.submit(true)} onDone={() => onStep(2)} />
        : <PublishStep eventId={game.id} form={form} listed={listed} plans={plans} goals={planGoals.length} onStep={onStep} shape={shape} lines={lines}
            askCompetition={!game.competition} askHomeAway={game.home_away !== 'home' && game.home_away !== 'away'}
            onPublish={draft.publish} publishing={draft.publishing} problem={draft.publishProblem} />}
      <div className="flex flex-wrap items-center gap-3">
        {/* TRAK-570 (Tarek, phone review, 23 Nov): Back looks as Training's, an outlined secondary button. */}
        {step > 0 && <Button variant="secondary" onClick={() => onStep(step - 1)}>{t('common:back')}</Button>}
        {step < 2 && <Button className="pine-buttons ml-auto" onClick={() => onStep(step + 1)}>{next(step)}</Button>}
      </div>
    </div>
  )
}
