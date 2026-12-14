import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { CheckCircle2, Users } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { useFamilyFeature } from '@/components/trak/parked'
import { useMySeason } from '@/lib/my-season'
import { youngSquad } from '@/lib/rating-areas'
import { reflectionDay, useMyReflections } from '@/lib/self-reflection'
import { dateLocale, useTranslation } from '@/lib/i18n'

/* TRAK-819 (IDP 9/27): Home's ask in the week before a report day, "Your self-reflection" and Start (U12 and under: with
   a parent); once sent, "Self-reflection sent" until the coach sends that day's reports. Nothing with the idp switch off,
   without a shared plan, or further from a report day. */

export const SELF_REFLECTION = '/player/home/self-reflection'

export function SelfReflectionCard() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const idp = useFamilyFeature('idp')
  const plan = useMySeason().data
  const day = idp ? reflectionDay(plan) : null
  const sent = useMyReflections(day ? plan?.squad_player_id : undefined)
  if (!plan || !day || !sent.data) return null
  const coach = plan.coach_name?.trim()
  if (sent.data.some(r => r.report_day === day)) return <div className="arc flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <CheckCircle2 size={24} aria-hidden="true" className="flex-none text-success" />
    <div className="grid gap-0.5">
      <p className="m-0 text-[15px] font-medium text-ink">{t('reflection:sent')}</p>
      <p className="m-0 text-sm text-ink-3">{coach ? t('reflection:coachReads', { name: coach }) : t('reflection:coachReadsUnnamed')}</p>
    </div>
  </div>
  return <section aria-labelledby="home-reflection" className="arc grid gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <p className="m-0 text-sm text-ink-3">{t('reflection:reportDay', { date: format(parseISO(day), 'EEE d MMM', { locale: dateLocale() }) })}</p>
    <h2 id="home-reflection" className="m-0 text-[22px] font-medium leading-tight text-ink">{t('reflection:yourReflection')}</h2>
    {youngSquad(plan.squad) && <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line px-3 py-1 text-sm text-ink-2">
      <Users size={16} aria-hidden="true" />{t('reflection:withParent')}
    </span>}
    <Button onClick={() => navigate(SELF_REFLECTION)}>{t('reflection:start')}</Button>
  </section>
}
