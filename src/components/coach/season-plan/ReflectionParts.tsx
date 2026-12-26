import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Lock } from 'lucide-react'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Button } from '@/components/arc/button/button'
import { answerWord, useJoiningAnswers, useRemindReflections, type Reflection } from '@/lib/self-reflection'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { AREA_WORD, youngSquad } from '@/lib/rating-areas'
import { lineWord } from '@/lib/position-words'
import { progressLabel, type Progress } from '@/lib/objective-progress'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-821 (IDP 11/27): report day with the players' self-reflections. The day shows how many are in, with Remind for
   the rest; a player's page shows theirs (went best, found hard and why, and what they want to work on next with Add,
   or where they want to play next for U12 and under); and each objective keeps the player's word hidden until the
   coach has picked theirs. */

const card = `grid gap-4 ${CARD}`

/** "9 of 16 self-reflections", and Remind for the players who haven't sent theirs. TRAK-833: with no report day, "7 of
 *  12 told you about their game", their answers on joining. */
export function ReflectionsCount({ squad, reportDay, done, total }: { squad: string; reportDay: string | null; done: number; total: number }) {
  const { t } = useTranslation()
  const remind = useRemindReflections()
  const left = total - done
  return <section aria-labelledby="rd-reflections" className={card}>
    <div className="flex min-h-9 items-center justify-between gap-3">
      <h3 id="rd-reflections" className="text-body font-medium text-ink">{t(reportDay ? 'seasonPlan:rdReflectionsCount' : 'seasonPlan:joiningCount', { count: done, total })}</h3>
      {left > 0 && (remind.isSuccess ? <StatusPill tone="done" size="sm">{t('seasonPlan:rdReminded')}</StatusPill>
        : <Button size="sm" variant="secondary" loading={remind.isPending} onClick={() => remind.mutate({ squad, reportDay })}>{t('seasonPlan:rdRemind', { count: left })}</Button>)}
    </div>
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-brand" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </div>
    {remind.isError && <p role="alert" className="text-caption text-danger">{t('seasonPlan:rdRemindFailed')}</p>}
  </section>
}

/** TRAK-833: at the top of the season plan's set-up, who has answered on joining: the squad's active players with an
 *  account and consent, as Remind counts them. */
export function JoiningCount({ coachId, squad }: { coachId: string; squad: string }) {
  const roster = useSquadRoster()
  const answers = useJoiningAnswers(coachId).data
  const asked = roster.players.filter(p => p.status === 'active' && p.linked_player_id && !roster.consentPending.has(p.id))
  if (roster.isPending || roster.rosterError || !answers || !asked.length) return null
  return <ReflectionsCount squad={squad} reportDay={null} done={asked.filter(p => answers.has(p.id)).length} total={asked.length} />
}

/** A player's self-reflection on their report day page. `onAdd` adds their choice to next period's objectives, false
 *  when two are set already. TRAK-890: `joining`, their answers on joining a squad, on Assess player: the joining
 *  questions' words, and no Add. TRAK-907: `flat`, one tinted block inside the report's sheet (no card in a card), went
 *  best and found hard side by side where there's room. */
export function ReflectionCard({ name, squad, reflection, added = false, onAdd, joining = false, flat = false }: {
  name: string; squad: string; reflection: Reflection | undefined; added?: boolean; onAdd?: () => boolean; joining?: boolean; flat?: boolean
}) {
  const { t } = useTranslation()
  const [full, setFull] = useState(false)
  const young = youngSquad(squad)
  const label = (text: string) => <p className="text-caption text-ink-3">{text}</p>
  const chips = (words: string[]) => <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
    {words.map(word => <li key={word} className={`rounded-full border border-line px-3 py-1 text-caption text-ink ${flat ? 'bg-surface' : 'bg-raised'}`}>{answerWord(word)}</li>)}
  </ul>
  const sent = reflection && format(parseISO(reflection.sent_at), 'EEE d MMM', { locale: dateLocale() })
  return <section aria-labelledby="rd-reflection" className={flat ? 'grid gap-4 rounded-2xl bg-raised p-4 laptop:p-5' : card}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 id="rd-reflection" className={SECTION_LABEL}>{t('seasonPlan:rdReflectionOf', { name })}</h3>
      {sent && <span className="text-caption text-ink-3">{young ? t('seasonPlan:rdWithParentOn', { date: sent }) : sent}</span>}
    </div>
    {!reflection ? <p className="text-caption text-ink-2">{t('seasonPlan:rdNotInYet')}</p> : <>
      <div className={`grid gap-4 ${flat ? 'tablet:grid-cols-2' : ''}`}>
        <div className="grid content-start gap-2">{label(t(joining ? 'reflection:summaryBestAt' : young ? 'seasonPlan:rdEnjoyedMost' : 'seasonPlan:rdWentBest'))}{chips(reflection.best)}</div>
        <div className="grid content-start gap-2">
          {label(t(young && !joining ? 'seasonPlan:rdFeltTricky' : 'seasonPlan:rdFoundHard'))}{chips(reflection.hard)}
          {reflection.hard_why && <p className="whitespace-pre-line break-words border-l-2 border-line pl-3 text-caption text-ink-2">{reflection.hard_why}</p>}
        </div>
      </div>
      {reflection.next_position && <div className="grid gap-1">
        {label(t('seasonPlan:rdWantsToPlay'))}<p className="text-body font-medium text-ink">{lineWord(reflection.next_position)}</p>
      </div>}
      {reflection.next_title && reflection.next_band && <div className={`flex items-center justify-between gap-3 ${flat ? 'border-t border-line pt-3.5' : ''}`}>
        <div className="grid min-w-0 gap-1">
          {label(t('seasonPlan:rdWantsToWork', { band: t(AREA_WORD[reflection.next_band]) }))}
          <p className="break-words text-body font-medium text-ink">{reflection.next_title}</p>
        </div>
        {!onAdd ? null : added ? <StatusPill tone="done" size="sm">{t('seasonPlan:rdAdded')}</StatusPill>
          : <Button size="sm" variant="secondary" onClick={() => setFull(!onAdd())}>{t('seasonPlan:rdAdd')}</Button>}
      </div>}
      {full && !added && <p role="status" className="text-caption text-ink-2">{t('seasonPlan:rdTwoAtATime')}</p>}
    </>}
  </section>
}

/** Under an objective: the player's answer, hidden until the coach has given theirs, then beside it: the same, or one to
 *  talk about first (TRAK-907). */
export function TheirWord({ name, mine, theirs }: { name: string; mine: Progress | undefined; theirs: Progress }) {
  const { t } = useTranslation()
  if (!mine) return <p className="flex items-center gap-2 text-caption text-ink-2">
    <Lock size={15} aria-hidden="true" className="flex-none" />{t('seasonPlan:rdWordHidden', { name })}
  </p>
  return <p className="flex flex-wrap items-center gap-3 text-caption text-ink-2">
    <span>{name}: <span className="font-semibold text-ink">{progressLabel(theirs)}</span></span>
    <StatusPill tone={mine === theirs ? 'done' : 'watch'} size="sm">{t(mine === theirs ? 'seasonPlan:rdSameWord' : 'seasonPlan:rdTalkFirst')}</StatusPill>
  </p>
}
