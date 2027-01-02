import { useId, type ReactNode } from 'react'
import { Check, Star } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import type { ChapterProps } from '@/components/player/story/chapters'
import { ChapterHeadline, ChapterKicker, ChapterSticker } from '@/components/player/story/ReportArt'
import { RowButton } from '@/components/trak/standard'
import { periodDates, reportDate } from '@/lib/player-report'
import { evalDay } from '@/lib/evaluation'
import { useReportFocus } from '@/lib/report-focus'
import { homeworkName } from '@/lib/training/library/homework'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-1081 (Player reports 8/12, index TRAK-1073): the last chapter answers "What can I try at the next session?"
   with what the report holds: the next period's real dates, the home practice given (how often, until when, and the
   coach's own steps), and the objectives going into it. Never a period length it doesn't hold. The story's Full
   report, See my card and Replay story follow it (StoryActions).
   TRAK-1083 (Player reports 10/12): the player may select one of the next objectives to work on first; See my card
   then shows it on this report's card (ReportCard). Kept for this session only (report-focus).
   TRAK-1116 (Report look 9/11): the report mockup's Up next on the lime slide. The kicker with the next period's
   dates, "WHAT'S NEXT, ALEX?" and one line under it, then "Practice at home" with the cone: each homework's name, the
   coach's steps and how often. Beside them from 740 px, under them on a phone, "My first focus" on paper with the
   flag: a round choice per next objective (its title only), one selected, then "Added to your player card" with a
   star. The season's last report, or a period with no next objectives, says in that line there's no focus to select. */

// Written out whole: Tailwind only builds the container classes it finds as literal text.
const TWO_COLUMNS = '[@container(min-width:740px)]:grid-cols-[48%_48%] [@container(min-width:740px)]:grid-rows-[1fr_auto_auto_1fr] [@container(min-width:740px)]:justify-between [@container(min-width:740px)]:gap-0'

export function UpNext({ one, chapter, idp, actions }: ChapterProps<'next'> & { actions?: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  const { user } = useAuth()
  const { focus, select } = useReportFocus(user?.id, one)
  const r = one.report, p = chapter.period
  const first = r.player_name.trim().split(/\s+/)[0] ?? ''
  const homework = chapter.homework ? r.homework ?? [] : []
  const objectives = chapter.objectives ? r.next_objectives ?? [] : []
  // next_period null: the season's last report; undefined: sent before TRAK-822, which doesn't say.
  const line = objectives.length ? 'common:focusSelect' : r.next_period === null ? 'common:nextSeasonDoneNoFocus'
    : idp && p ? 'common:nextNoFocus' : 'common:storyEnd'

  return <section aria-labelledby={`${id}-kicker`} data-story="next-up" className={cn('grid min-w-0 gap-3.5', objectives.length > 0 && TWO_COLUMNS)}>
    <div className="grid min-w-0 content-start [@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-2">
      <ChapterKicker chapter="next" id={`${id}-kicker`}>{p ? <>
        <span aria-hidden="true">{periodDates(p.from, p.to)}</span>
        <span className="sr-only">{t('common:nextPeriodDates', { dates: t('common:periodDates', { from: reportDate(p.from), to: reportDate(p.to) }) })}</span>
      </> : chapter.label}</ChapterKicker>
      <ChapterHeadline id="story-next-up" text={first ? t('common:whatsNextName', { name: first }) : t('common:whatsNext')} />
      <p className="m-0 mt-2.5 max-w-[44ch] text-body leading-[1.4] [text-wrap:pretty] [@container(min-width:740px)]:mt-[22px] [@container(min-width:740px)]:max-w-[39ch] [@container(min-width:740px)]:text-heading [@container(min-width:740px)]:leading-[1.45]">{t(line)}</p>
      {homework.length > 0 && <div className="mt-4 flex items-start gap-3 [@container(min-width:740px)]:mt-6 [@container(min-width:740px)]:gap-4">
        <ChapterSticker chapter="training" className="w-10 flex-none [@container(min-width:740px)]:w-[clamp(40px,3.9cqw,60px)]" />
        <div className="grid min-w-0 gap-1">
          <h3 id={`${id}-practice`} className="m-0 text-body font-semibold leading-tight text-report-ink [@container(min-width:740px)]:text-heading">{t('common:practiceAtHome')}</h3>
          <ul aria-labelledby={`${id}-practice`} className="m-0 grid list-none gap-2 p-0 text-meta leading-[1.4] [@container(min-width:740px)]:text-body">
            {homework.map(h => <li key={h.id} className="grid min-w-0">
              <span className="break-words font-medium">{homeworkName(h)}</span>
              {h.steps?.trim() && <span className="whitespace-pre-line break-words">{h.steps.trim()}</span>}
              <span className="opacity-80">{t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) })}</span>
            </li>)}
          </ul>
        </div>
      </div>}
    </div>
    {objectives.length > 0 && <div data-no-swipe="" className="min-w-0 rounded-2xl bg-report-paper p-4 text-report-ink shadow-[0_6px_0_rgb(var(--t-report-ink)/0.12)] [@container(min-width:740px)]:col-start-2 [@container(min-width:740px)]:row-span-full [@container(min-width:740px)]:self-center [@container(min-width:740px)]:p-[clamp(20px,2.3cqw,36px)]">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-focus`} className="m-0 min-w-0 text-card font-semibold tracking-[-.04em] text-report-ink">{t('common:myFirstFocus')}</h3>
        <ChapterSticker chapter="next" className="w-[34px] [@container(min-width:740px)]:w-[46px]" />
      </div>
      <ul aria-labelledby={`${id}-focus`} className="m-0 grid list-none gap-2.5 p-0 pt-2.5 [@container(min-width:740px)]:gap-3.5 [@container(min-width:740px)]:pt-3.5">
        {objectives.map(o => {
          const on = focus?.id === o.id
          return <li key={o.id}>
            <RowButton aria-pressed={on} onClick={() => select(o.id)}
              className={cn('flex min-h-11 w-full items-start gap-2.5 rounded-xl border p-3 text-left [@container(min-width:740px)]:gap-3 [@container(min-width:740px)]:p-[18px]',
                on ? 'border-report-pine bg-report-pine text-report-paper' : 'border-report-ink/20 hover:shadow-[0_0_0_1.5px_rgb(var(--t-report-pine))]')}>
              <span aria-hidden="true" className={cn('mt-px grid size-[22px] flex-none place-items-center rounded-full border-[1.5px]',
                on ? 'border-report-lime bg-report-lime text-report-pine' : 'border-report-ink/50')}>{on && <Check size={16} strokeWidth={3} />}</span>
              <span className="min-w-0 break-words text-body font-semibold leading-tight [@container(min-width:740px)]:text-heading">{shownObjective(o.title)}</span>
            </RowButton>
          </li>
        })}
      </ul>
      <p role="status" className="m-0 flex items-center gap-2 text-note font-semibold [@container(min-width:740px)]:text-meta [&:not(:empty)]:mt-2.5 [@container(min-width:740px)]:[&:not(:empty)]:mt-3.5">
        {focus && <><Star size={17} fill="currentColor" aria-hidden="true" />{t('common:addedToPlayerCard')}</>}
      </p>
    </div>}
    {actions && <div className="[@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-3 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}
