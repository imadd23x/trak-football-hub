import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { CheckCircle2, ChevronRight, Lock, Users } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { DetailLink } from '@/components/player/DetailOverList'
import { useFamilyFeature } from '@/components/trak/parked'
import { useAuth } from '@/contexts/AuthContext'
import { useMySeason } from '@/lib/my-season'
import { youngSquad } from '@/lib/rating-areas'
import { reflectionDay, useJoining, useMyReflections } from '@/lib/self-reflection'
import { reportDate, reportPeriod, useLockedReports, type FamilyReport } from '@/lib/player-report'
import { dateLocale, useTranslation } from '@/lib/i18n'

/* TRAK-819 (IDP 9/27): Home's ask in the week before a report day, "Your self-reflection" and Start (U12 and under: with
   a parent); once sent, "Self-reflection sent" until the coach sends that day's reports. Nothing with the idp switch off,
   without a shared plan, or further from a report day.
   TRAK-820 (IDP 10/27): a report the coach has sent waits for the player's self-reflection for its day. Home and Reports
   show it as "Coach X's report is here" with "Self-reflection first"; opening it shows the lock and Start, which opens
   the self-reflection for that day; sending it opens the report. */

export const SELF_REFLECTION = '/player/home/self-reflection'
/** TRAK-832: the questions on joining a squad, and the same after its welcome. */
export const JOINING = `${SELF_REFLECTION}?joining`
export const JOINING_WELCOME = `${JOINING}&welcome`
export const reportPath = (id: string) => `/player/development/reports/${encodeURIComponent(id)}`

const coachOf = (one: FamilyReport) => {
  const name = one.coachName?.trim()
  return name && name !== 'Coach' ? name : null
}

/** A report waiting for the self-reflection, on Home and in Reports: it opens the lock (ReportGate). */
export function ReportWaitingCard({ one }: { one: FamilyReport }) {
  const { t } = useTranslation()
  const coach = coachOf(one)
  return <DetailLink to={reportPath(one.evaluation_id)}
    className="arc grid gap-3 rounded-2xl border border-line bg-surface p-5 text-left hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary laptop:p-6">
    <span className="flex items-center gap-2">
      <span className="flex-1 text-caption text-ink-3">{reportPeriod(one.report.period_from, one.report.report_day)}</span>
      <StatusPill tone="needs" size="sm">{t('common:new')}</StatusPill>
    </span>
    <span className="flex items-center gap-2">
      <span className="flex-1 text-card font-medium leading-tight text-ink">{coach ? t('reflection:reportHere', { name: coach }) : t('reflection:reportHereUnnamed')}</span>
      <ChevronRight size={18} aria-hidden="true" className="flex-none text-ink-3" />
    </span>
    <span className="flex items-center gap-2 rounded-xl bg-raised px-3 py-2.5 text-caption font-medium text-ink-2">
      <Lock size={16} aria-hidden="true" className="flex-none" />{t('reflection:firstReflection')}
    </span>
  </DetailLink>
}

/** The report, while it waits: the lock, the period, and Start for that report day's self-reflection. */
export function ReportGate({ one }: { one: FamilyReport }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const coach = coachOf(one)
  const period = { from: reportDate(one.report.period_from), to: reportDate(one.report.report_day) }
  return <div className="arc grid content-start gap-6 pb-6">
    <div className="grid justify-items-center gap-4 py-6 text-center">
      <span aria-hidden="true" className="grid size-24 place-items-center rounded-full border border-line bg-surface text-ink-2"><Lock size={40} /></span>
      <h2 className="m-0 font-kit kit-card leading-none text-ink">{t('reflection:firstReflection')}</h2>
      <p className="m-0 max-w-sm text-heading text-ink-2">
        {coach ? t('reflection:thenRead', { ...period, name: coach }) : t('reflection:thenReadUnnamed', period)}
      </p>
    </div>
    <Button className="w-full" onClick={() => navigate(`${SELF_REFLECTION}?day=${one.report.report_day}&report=${encodeURIComponent(one.evaluation_id)}`)}>
      {t('reflection:start')}
    </Button>
  </div>
}

export function SelfReflectionCard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const idp = useFamilyFeature('idp')
  const plan = useMySeason().data
  const waiting = useLockedReports(user?.id).data?.[0]
  const day = idp ? reflectionDay(plan) : null
  const sent = useMyReflections(day ? plan?.squad_player_id : undefined)
  if (waiting) return <ReportWaitingCard one={waiting} />
  if (!plan || !day || !sent.data) return null
  const coach = plan.coach_name?.trim()
  if (sent.data.some(r => r.report_day === day)) return <div className="arc flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <CheckCircle2 size={24} aria-hidden="true" className="flex-none text-success" />
    <div className="grid gap-0.5">
      <p className="m-0 text-body font-medium text-ink">{t('reflection:sent')}</p>
      <p className="m-0 text-caption text-ink-3">{coach ? t('reflection:coachReads', { name: coach }) : t('reflection:coachReadsUnnamed')}</p>
    </div>
  </div>
  return <section data-lead="" aria-labelledby="home-reflection" className="arc grid gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <p className="m-0 text-caption text-ink-3">{t('reflection:reportDay', { date: format(parseISO(day), 'EEE d MMM', { locale: dateLocale() }) })}</p>
    <h2 id="home-reflection" className="m-0 text-card font-medium leading-tight text-ink">{t('reflection:yourReflection')}</h2>
    {youngSquad(plan.squad) && <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-3 py-1 text-caption text-ink-2">
      <Users size={16} aria-hidden="true" />{t('reflection:withParent')}
    </span>}
    <Button onClick={() => navigate(SELF_REFLECTION)}>{t('reflection:start')}</Button>
  </section>
}

/** TRAK-832 (IDP 22/27): Home's ask until the player answers their coach's three questions on joining the squad. */
export function JoiningCard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const joining = useJoining(useFamilyFeature('idp'))
  if (!joining) return null
  return <section data-lead="" aria-labelledby="home-joining" className="arc grid gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <p className="m-0 text-caption text-ink-3">{t('reflection:threeQuestions')}</p>
    <h2 id="home-joining" className="m-0 text-card font-medium leading-tight text-ink">
      {joining.coach ? t('reflection:tellCoach', { name: joining.coach }) : t('reflection:tellCoachUnnamed')}
    </h2>
    <Button onClick={() => navigate(JOINING)}>{t('reflection:start')}</Button>
  </section>
}
