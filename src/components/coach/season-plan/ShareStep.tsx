import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { positionsBoard } from '@/lib/positions'
import { longDate, seasonPlanKey, shareSeasonPlan, upperFirst, type SeasonObjective, type SeasonPlan } from '@/lib/season-plan'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { usePlayerObjectives } from './usePlayerObjectives'
import { useWatchList } from './useWatching'
import { WatchRulePicker } from './WatchRulePicker'
import { evalDay, evaluationDates, rhythmOf, rhythmText } from '@/lib/evaluation'
import { localTodayISO } from '@/lib/event-time'
import { shownObjective } from '@/lib/objective-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-356 (Season plan 8/18, spec TRAK-348): step 4, Share. What goes out: the season's dates, the season objectives,
   positions and player objectives; it shares with none. The face-to-face tick shows only when there's something to
   tell (Tarek, 3 Nov), and only here, at the first share (Tarek, 6 Nov). Share needs both dates (Tarek, 6 Nov). Until
   TRAK-366 ships their screens, players and families see nothing of the plan in the app, and the step says so. The
   players watched first (TRAK-355) are named with the squad's reminder; nothing goes out about them. */

const NO_DATES = 'seasonPlan:addDatesFirstShort'
const TALK_FIRST = 'seasonPlan:tickTalked'

export function ShareStep({ coachId, squad, plan, seasonObjectives, onBack, onSeason, onShared }: {
  coachId: string
  squad: string
  plan: SeasonPlan | null
  seasonObjectives: SeasonObjective[]
  onBack: () => void
  /** Step 1, for the dates. */
  onSeason: () => void
  onShared: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const roster = useSquadRoster()
  const objectives = usePlayerObjectives(coachId)
  const watching = useWatchList(coachId, roster)
  const [talked, setTalked] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const share = useMutation({
    mutationFn: () => shareSeasonPlan(plan!.id, talked),
    // Awaited, so the page turns into the shared plan as soon as the button stops loading.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: seasonPlanKey(coachId, squad) })
      onShared()
    },
    // The database says why it held a share back (the dates, the talk) in words for the coach.
    onError: (error: { code?: string; message?: string }) => setProblem(error.code === 'P0001' && error.message ? refusalText(error.message) : t('seasonPlan:shareFailedPlan')),
  })

  if (roster.error || objectives.error) return <LoadError what={t('seasonPlan:whatGoesOutWhat')} onRetry={() => { roster.retry(); void objectives.refetch() }} />
  if (roster.isPending || objectives.isPending) return <LoadingSkeleton label={t('seasonPlan:loadingWhatGoesOut')} lines={4} className="pt-2" />
  const board = positionsBoard(roster.players, roster.consentPending)
  const placed = board.lines.flatMap(line => line.players)
  const withSome = placed.filter(p => objectives.of(p.id).length > 0).length
  const dated = !!plan?.starts_on && !!plan.ends_on
  const toTell = seasonObjectives.length > 0 || roster.players.some(p => objectives.of(p.id).length > 0)
  const watched = roster.players.filter(p => watching.list.some(w => w.playerId === p.id))
  const holdBack = !dated ? NO_DATES : toTell && !talked ? TALK_FIRST : null

  return (
    <div className="arc grid gap-5">
      <section aria-labelledby="share-what" className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h2 id="share-what" className={SECTION_LABEL}>{t('seasonPlan:whatGoesOut')}</h2>
        <dl className="m-0 grid gap-3">
          <div className="grid gap-1 tablet:grid-cols-[12rem_1fr]">
            <dt className="text-caption text-ink-3">{t('seasonPlan:season')}</dt>
            <dd className="m-0 text-caption text-ink">{dated ? `${longDate(plan!.starts_on!)} – ${longDate(plan!.ends_on!)}` : <span className="font-medium">{t('seasonPlan:noDatesYet')}</span>}</dd>
          </div>
          {/* TRAK-364: the rhythm, and the first date from today: the plan counts from the day it's shared. */}
          <div className="grid gap-1 tablet:grid-cols-[12rem_1fr]">
            <dt className="text-caption text-ink-3">{t('seasonPlan:reports')}</dt>
            <dd className="m-0 text-caption text-ink">{(() => {
              const { every } = rhythmOf(plan ?? {})
              const first = dated ? evaluationDates({ startsOn: plan!.starts_on, endsOn: plan!.ends_on, every }).find(d => d >= localTodayISO()) : undefined
              return `${upperFirst(rhythmText(every, plan?.ends_on))}${first ? t('seasonPlan:firstOn', { day: evalDay(first, true) }) : ''}`
            })()}</dd>
          </div>
          <div className="grid gap-1 tablet:grid-cols-[12rem_1fr]">
            <dt className="text-caption text-ink-3">{t('seasonPlan:seasonObjectives')}</dt>
            <dd className="m-0 text-caption text-ink">{seasonObjectives.length
              ? <ul className="m-0 grid list-none gap-1 p-0">{seasonObjectives.map(o => <li key={o.id}>{shownObjective(o.title)}</li>)}</ul>
              : t('seasonPlan:none')}</dd>
          </div>
          <div className="grid gap-1 tablet:grid-cols-[12rem_1fr]">
            <dt className="text-caption text-ink-3">{t('seasonPlan:positions')}</dt>
            <dd className="m-0 text-caption text-ink">{t('seasonPlan:placedOfPlayers', { placed: board.placed, count: board.total })}</dd>
          </div>
          <div className="grid gap-1 tablet:grid-cols-[12rem_1fr]">
            <dt className="text-caption text-ink-3">{t('seasonPlan:playerObjectivesTitle')}</dt>
            <dd className="m-0 text-caption text-ink">{t('seasonPlan:haveOneOrTwo', { count: withSome, players: t('seasonPlan:playersCount', { count: placed.length }) })}</dd>
          </div>
        </dl>
      </section>

      {watched.length > 0 && <section aria-labelledby="share-watching" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h2 id="share-watching" className={SECTION_LABEL}>{t('seasonPlan:watchingFirstTitle')} <span className="font-normal text-ink-3">({watched.length})</span></h2>
        <p className="text-caption text-ink-2">{watched.map(p => p.player_name).join(', ')}</p>
        <WatchRulePicker coachId={coachId} squad={squad} plan={plan} />
      </section>}

      {toTell && <section aria-label={t('seasonPlan:beforeYouShare')} className="rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <Checkbox label={t('seasonPlan:talkedFaceToFace')}
          checked={talked} onCheckedChange={value => setTalked(value === true)} />
      </section>}

      {problem && <Alert tone="danger" title={problem} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" />{t('seasonPlan:playerObjectivesTitle')}</Button>
        <span className="flex flex-wrap items-center justify-end gap-3">
          {holdBack === NO_DATES ? <Button variant="secondary" onClick={onSeason}>{t(NO_DATES)}</Button>
            : holdBack && <span className="text-caption text-ink-3">{t(holdBack)}</span>}
          <Button loading={share.isPending} disabled={!!holdBack || !plan} onClick={() => { setProblem(null); share.mutate() }}>{t('seasonPlan:shareNow')}</Button>
        </span>
      </div>
    </div>
  )
}
