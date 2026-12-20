import { Pencil } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { evalDay, evaluationDates, rhythmText, type EvalEvery } from '@/lib/evaluation'
import { dateTag, longDate } from '@/lib/season-plan'
import { rulerWeeks, type RulerKind } from '@/lib/season-plan-page'
import { useTranslation } from '@/lib/i18n'

/* TRAK-924 (Coach reimagined 3/6, Imad 19 Dec): the season plan's season, as a pine card. Its dates and rhythm, a pencil
   for the schedule and Open reports (the page's one orange button: under the ruler, full width, on a phone). Below,
   one pillar per week (rulerWeeks): sent reports white and numbered, the one due yellow, this week a white ring, coming
   reports outlined and numbered, any other week low and faint. Month names under them; a pillar's title names its
   week. No "Today" and no "weeks left". On a phone the pillars squeeze to fit and "Report due" is "Due". */

const PILLAR: Record<RulerKind, string> = {
  sent: 'h-11 bg-on-brand laptop:h-[58px]',
  due: 'h-11 bg-attention laptop:h-[58px]',
  coming: 'h-11 border-[1.5px] border-on-brand/[.55] laptop:h-[58px] laptop:border-2',
  today: 'h-8 bg-on-brand shadow-[0_0_0_3px_rgb(var(--t-on-brand)/.22)] laptop:h-[42px]',
  past: 'h-7 bg-on-brand/[.34]',
  plain: 'h-7 bg-on-brand/[.12]',
}
const monthName = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(dateTag(), { month: 'short' }).replace('.', '').slice(0, 3)

export function WeekRuler({ startsOn, endsOn, every, lastSent, sharedOn, today, onEditSchedule, onOpenReports }: {
  startsOn: string; endsOn: string; every: EvalEvery
  lastSent: string | null; sharedOn: string; today: string
  onEditSchedule: () => void; onOpenReports: () => void
}) {
  const { t } = useTranslation()
  const weeks = rulerWeeks({ startsOn, endsOn, days: evaluationDates({ startsOn, endsOn, every }), lastSent, sharedOn, today })
  const firstDue = weeks.find(w => w.kind === 'due')
  const openReports = (className: string) => <div className={className}><Button className="w-full" onClick={onOpenReports}>{t('seasonPlan:openReports')}</Button></div>

  return <section aria-labelledby="plan-season" className="arc grid rounded-2xl bg-brand px-4 pb-4 pt-5 text-on-brand laptop:px-7 laptop:pb-[22px] laptop:pt-[26px]">
    <h2 id="plan-season" className="sr-only">{t('seasonPlan:season')}</h2>
    <div className="flex items-center gap-3.5">
      <p className="grid min-w-0 flex-1 gap-0.5">
        <span className="text-[19px] font-semibold">{longDate(startsOn)} – {longDate(endsOn)}</span>
        <span className="text-sm text-on-brand/70">{t('seasonPlan:reportRhythm', { rhythm: rhythmText(every, endsOn) })}</span>
      </p>
      <button type="button" onClick={onEditSchedule} aria-label={t('seasonPlan:editSchedule')}
        className="grid size-[42px] shrink-0 place-items-center rounded-full border border-on-brand/30 bg-on-brand/[.08] transition-colors hover:bg-on-brand/[.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand">
        <Pencil size={18} aria-hidden="true" />
      </button>
      {openReports('hidden laptop:block')}
    </div>
    <ol aria-label={t('seasonPlan:rulerAria')} className="mt-2.5 flex h-32 items-end gap-0.5 pb-7 pt-[34px] laptop:h-[150px] laptop:gap-1.5 laptop:pt-10">
      {weeks.map((w, i) => {
        const tip = w.report ? t('seasonPlan:rulerReport', { n: w.report.n, day: evalDay(w.report.day) }) : t('seasonPlan:rulerWeek', { day: evalDay(w.monday) })
        return <li key={w.monday} title={tip} aria-hidden={w.report ? undefined : true} data-week={w.kind} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
          {w.report && <span className="sr-only">{`${tip} · ${t(`seasonPlan:rulerKind_${w.kind}` as 'seasonPlan:rulerKind_sent')}`}</span>}
          {w === firstDue
            // At either end of the season it keeps inside the card, drawn over the number beside it.
            ? <span aria-hidden="true" className={`absolute bottom-[52px] z-[1] ${i < 2 ? 'left-0' : i >= weeks.length - 2 ? 'right-0' : ''} whitespace-nowrap rounded-full bg-attention px-[5px] py-px text-[11px] font-semibold text-on-attention laptop:bottom-[66px] laptop:px-2 laptop:py-0.5 laptop:text-xs`}>
              <span className="laptop:hidden">{t('seasonPlan:rulerDueShort')}</span><span className="hidden laptop:inline">{t('seasonPlan:rulerDue')}</span>
            </span>
            : w.report && w.kind !== 'past' && <span aria-hidden="true" className="absolute bottom-[50px] text-[11px] font-semibold laptop:bottom-16 laptop:text-xs">{w.report.n}</span>}
          <i className={`block w-full max-w-[14px] origin-bottom rounded-[3px] transition-transform motion-safe:group-hover:scale-y-[1.06] laptop:rounded ${PILLAR[w.kind]}`} />
          {w.month && <span aria-hidden="true" className="absolute -bottom-6 left-0 whitespace-nowrap text-[11px] text-on-brand/[.62] laptop:text-[12.5px]">{monthName(w.month)}</span>}
        </li>
      })}
    </ol>
    {openReports('mt-1 laptop:hidden')}
  </section>
}
