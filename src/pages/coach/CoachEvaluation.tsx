import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import { planSquad, useSeasonPlan } from '@/lib/season-plan'
import { evalDay, evaluationDates, latestRatings, rhythmOf } from '@/lib/evaluation'
import { periodFrom, reportPeriod } from '@/lib/player-report'
import { schemeFor } from '@/lib/rating-areas'
import { useFeatureState } from '@/components/trak/parked'
import { NavBar, WIDE_COLUMN } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { ARRIVE, Bone, BoneText } from '@/components/trak/Outline'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { Alert } from '@/components/arc/alert/alert'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Button } from '@/components/arc/button/button'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { useReportDayAnswers, useSentOnDay, useSquadEvaluations } from '@/components/coach/season-plan/useEvaluation'
import { EvaluationSteps, ReportsOutline } from '@/components/coach/season-plan/Evaluation'
import { AllSent } from '@/components/coach/season-plan/ReportDayList'
import { usePlayerObjectives } from '@/components/coach/season-plan/usePlayerObjectives'
import { useCoachHomework } from '@/components/coach/season-plan/useHomework'
import { homeworkTotal } from '@/lib/training/library/homework'
import { PageTop } from '@/components/coach/PageTop'
import { useTranslation } from '@/lib/i18n'
import { lineWord } from '@/lib/position-words'
import { ageFromDateOfBirth } from '@/lib/consent'
import { usePlayerFacts } from '@/components/coach/squad/usePlayerFacts'
import { useReflectionsOn } from '@/lib/self-reflection'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-364 (Season plan 16/18, spec TRAK-348), TRAK-531 (Reports 8/10): report day, behind the season plan's switch
   (App.tsx). It opens on its due date, once the plan is shared, and stays open until the squad's Send (a missed date
   stays due, and so does a day some players were already sent). Home's Reports ready card leads here. Before it's due
   it says when; after the season's last one, that there are no more. Assess player (/coach/assess) rates one player,
   with no session since TRAK-500. "Evaluation" is a match's word since TRAK-531; the address stays.
   TRAK-905: a player's report is /coach/evaluation/{player}: his name ends the trail, and the page has no title of its
   own (his name heads his report). */

export default function CoachEvaluation() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { playerId } = useParams()
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  const squad = planSquad(coachSquad)
  // TRAK-990: before the coach's squads are known there's no squad yet, which isn't All: the page waits.
  const findingSquad = !squad && !coachSquad.ready && !coachSquad.failed
  const season = useSeasonPlan(user?.id, squad)
  const squads = useMemo(() => (squad ? [squad] : []), [squad])
  const evaluations = useSquadEvaluations(user?.id, squads)
  const roster = useSquadRoster()
  // TRAK-365: the evaluation also asks how each open objective is going.
  const held = usePlayerObjectives(user?.id, !!season.plan?.shared_at)
  // Who it went out to, shown once it's published: the page then says when the next one is.
  const [published, setPublished] = useState<number | null>(null)
  const plan = season.plan
  const mine = evaluations.list.find(e => e.squad === squad) ?? null
  const due = mine?.due ?? null
  const sent = useSentOnDay(user?.id, mine?.openId ?? null)
  const lastReportDay = mine?.lastDueOn ?? null
  // TRAK-531: each player's objectives start from his latest answers since the last report day.
  const answers = useReportDayAnswers(user?.id, { after: lastReportDay, from: plan?.starts_on ?? null, zone: evaluations.zone })
  // TRAK-813: with idp, the four rating bands (stages for U12 and under) instead of six areas.
  const idp = useFeatureState('idp')
  const scheme = schemeFor(idp.on, squad)
  // TRAK-821: the day's self-reflections; a failed read leaves them out, never the day.
  const reflections = useReflectionsOn(idp.on ? user?.id : undefined, due?.dueOn)
  // TRAK-826: homework runs until the next report day, so none at the season's last; last time's shows under each band.
  // A failed read leaves last time's out, never the day.
  const homework = useCoachHomework(user?.id, idp.on)
  // TRAK-1004: their ages, for the practices homework offers. TRAK-1032: the day waits for them, as without them
  // everyone is offered only the youngest's. Not read with idp off or nobody in the squad, so then not waited for.
  const facts = usePlayerFacts(idp.on ? user?.id : undefined, roster.players.map(p => p.id))
  const agesPending = idp.on && roster.players.length > 0 && facts.isPending
  const nextOn = plan && due?.dueOn
    ? evaluationDates({ startsOn: plan.starts_on, endsOn: plan.ends_on, every: rhythmOf(plan).every }).find(day => day > due.dueOn!) ?? null : null
  const homeworkUntil = idp.on ? nextOn : null
  const lastHomework = (id: string) => (lastReportDay ? Object.fromEntries((homework.data ?? [])
    .filter(h => h.playerId === id && h.starts_on === lastReportDay)
    .map(h => [h.area, { drill: h.drill, title: h.title, done: h.weeks.length, total: homeworkTotal(h) }])) : undefined)

  let body
  if (findingSquad) body = <ReportsOutline label={t('seasonPlan:rdLoading')} player={!!playerId} />
  else if (!squad) body = coachSquad.failed ? <LoadError what={t('seasonPlan:rdReportsWhat')} onRetry={coachSquad.retry} />
    : <p className="text-caption text-ink-2">{t('seasonPlan:rdPickSquad')}</p>
  else if (season.error) body = <LoadError what={t('seasonPlan:yourPlanWhat')} onRetry={season.retry} />
  else if (season.isPending) body = <ReportsOutline label={t('seasonPlan:rdLoading')} player={!!playerId} />
  else if (!plan?.shared_at) {
    body = <div className="arc grid justify-items-start gap-3">
      <p className="text-caption text-ink-2">{t('seasonPlan:rdOpenAfterShare')}</p>
      <Button variant="secondary" onClick={() => navigate('/coach/season-plan')}>{t('nav:seasonPlan')}</Button>
    </div>
  } else if (evaluations.failed || roster.error || held.isError || sent.isError || answers.isError || facts.isError) {
    body = <LoadError what={t('seasonPlan:rdReportsWhat')} onRetry={() => { evaluations.retry(); roster.retry(); void held.refetch(); void sent.refetch(); void answers.refetch(); if (facts.isError) void facts.refetch() }} />
  } else if (!evaluations.ready || !mine || roster.isPending || held.isPending || sent.isPending || !idp.known || (!!plan.starts_on && answers.isPending) || agesPending) {
    body = <ReportsOutline label={t('seasonPlan:rdLoading')} player={!!playerId} />
  } else if (!due?.dueOn) {
    // TRAK-906: just sent, the day's card says so; otherwise when the next opens.
    body = published !== null ? <div className="arc"><AllSent count={published} next={due?.next ? evalDay(due.next, true) : null} onHome={() => navigate('/coach/home')} /></div>
      : <div className="arc grid gap-4">
      <p className={`${CARD} text-caption text-ink-2`}>{due?.next
        ? t('seasonPlan:rdNextOpen', { date: evalDay(due.next, true) })
        : t('seasonPlan:rdNoMore')}</p>
      <div><Button variant="secondary" onClick={() => navigate('/coach/home')}>{t('seasonPlan:rdBackHome')}</Button></div>
    </div>
  } else {
    const inSquad = roster.players.filter(p => p.age_group?.trim() === squad)
    const ageOf = (id: string) => { const born = facts.data?.get(id)?.born; return born ? ageFromDateOfBirth(born) : null }
    const players = inSquad.filter(p => !roster.consentPending.has(p.id))
      .map(p => ({ id: p.id, name: p.player_name, age: ageOf(p.id), position: p.position, shirt: p.shirt_number, detail: [p.position ? lineWord(p.position) : null, p.shirt_number != null ? `#${p.shirt_number}` : null].filter(Boolean).join(', ') }))
    const waiting = inSquad.filter(p => roster.consentPending.has(p.id)).map(p => p.player_name)
    body = <div className={`grid gap-4 ${ARRIVE}`}>
      <EvaluationSteps key={`${plan.id}:${due.dueOn}:${scheme.keys.length}${scheme.scale}`} coachId={user!.id} planId={plan.id} squad={squad} dueOn={due.dueOn}
        lastReportDay={lastReportDay} players={players} waiting={waiting} latest={latestRatings(roster.assessments, scheme)} scheme={scheme}
        sent={sent.sent} answersOf={id => answers.data?.get(id)} objectivesOf={held.of}
        onPublished={setPublished} onRefused={roster.retry} reflections={idp.on ? reflections.data : undefined}
        homeworkUntil={homeworkUntil} nextOn={nextOn} lastHomework={lastHomework} />
    </div>
  }

  const period = squad && due?.dueOn && plan?.starts_on ? <p className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-3">
      {t('seasonPlan:rdBelow', { squad, period: reportPeriod(periodFrom(lastReportDay, plan.starts_on), due.dueOn) })}
      {/* TRAK-842: a missed date as a small mark beside the period, not a box of its own. */}
      {/* TRAK-969: a Mist needs pill (Mist everywhere, Imad 22 Dec). */}
      {due.since && due.since < evaluations.today && <StatusPill tone="needs" on="page">{t('seasonPlan:rdDueSince', { date: evalDay(due.since) })}</StatusPill>}
    </p>
    // TRAK-884: the period line keeps its place while the reports load.
    : findingSquad || (squad && (season.isPending || !evaluations.ready))
      ? <span className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1"><BoneText className="w-60 text-caption" /><Bone className="h-[26px] w-40 rounded-full" /></span> : undefined

  const openName = playerId ? roster.players.find(p => p.id === playerId)?.player_name : undefined
  // TRAK-990: before his name is known the page already has a player's top, which has no title of its own.
  const finding = !!playerId && !openName && roster.isPending && !roster.error
  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className={WIDE_COLUMN}>
        {finding ? <div className="pt-5 pb-1"><CoachTrail current={t('nav:player')} parents={[{ label: t('seasonPlan:reports'), href: '/coach/evaluation' }]} /></div>
          : openName ? <div className="pt-5 pb-1"><CoachTrail current={openName} parents={[{ label: t('seasonPlan:reports'), href: '/coach/evaluation' }]} /></div>
          : <PageTop menu title={t('seasonPlan:reports')} trail={<CoachTrail current={t('seasonPlan:reports')} />} below={period} />}
        {body}
      </div>
      <NavBar role="coach" activeTab={location.pathname} onNavigate={navigate} />
    </div>
  )
}
