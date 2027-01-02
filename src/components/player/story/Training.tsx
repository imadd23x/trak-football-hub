import { useId, useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { ChoiceTag, readerOf, type Reader } from '@/components/player/ReportIdp'
import type { ChapterProps } from '@/components/player/story/chapters'
import { ChapterHeadline, ChapterKicker, ChapterSticker } from '@/components/player/story/ReportArt'
import { RowButton } from '@/components/trak/standard'
import type { ReportObjective } from '@/lib/player-report'
import type { Count } from '@/lib/report-chapters'
import { drillName } from '@/lib/training/library/homework'
import { progressLabel } from '@/lib/objective-progress'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1080 (Player reports 7/12, index TRAK-1073): what the player worked on between reports. The period's trainings
   attended of those scheduled, and (with idp) the last report day's homework done of what was set. The homework given
   with this report is the next period's, never counted here. Then every objective, opening to the coach's word with
   its change since the last report and the player's own (with idp), each named. A tap on one never turns the chapter.
   TRAK-1114 (Report look 7/11): the report mockup's Training on the peach slide. The kicker, "PUTTING IN THE WORK." and
   the two counts in kit lettering over their tick marks (home practice only when some was set), then each drill line:
   the drill in bold, then the homework's title. Beside them from 740 px, under them on a phone, "Your goals" on paper
   with the cone: each objective numbered, one open at a time, the coach's word on green and "You" on peach (no player
   word, the coach's alone). No tips: Trak has none. */

/** One tick per session, filled for each done; past 16, one bar. */
function Marks({ done, of }: Count) {
  return <span aria-hidden="true" className="mt-1 flex h-3 gap-[3px]">{of <= 16
    ? Array.from({ length: of }, (_, i) => <i key={i} className={`flex-1 -skew-x-[10deg] ${i < done ? 'bg-report-pine' : 'bg-report-ink/15'}`} />)
    : <i className="relative flex-1 -skew-x-[10deg] bg-report-ink/15">
      <i className="absolute inset-y-0 left-0 bg-report-pine" style={{ width: `${Math.min(100, done / of * 100)}%` }} />
    </i>}</span>
}

/** "9 / 12" in kit lettering, its name, then its ticks; read as "Trainings attended, 9 of 12". */
export function Tally({ label, count }: { label: string; count: Count }) {
  const { t } = useTranslation()
  return <div className="grid min-w-0 flex-1 content-start gap-1.5">
    <dt className="text-meta font-semibold">{label}</dt>
    <dd className="order-first m-0 font-kit kit-card leading-none">
      <span aria-hidden="true">{count.done}<span className="kit-row opacity-80"> / {count.of}</span></span>
      <span className="sr-only">{t('coachSquad:reportOutOf', { n: count.done, total: count.of })}</span>
    </dd>
    <dd className="m-0"><Marks {...count} /></dd>
  </div>
}

/** The coach's word (with its change since the last report) on green, then the player's own on peach; each named. */
export function Voices({ o, reader, own }: { o: ReportObjective; reader: Reader; own: boolean }) {
  const { t } = useTranslation()
  const voices = [{ name: reader.coach, now: o.now, before: o.at_last_report, tone: 'bg-report-mint/50' },
    ...(own && o.player_word ? [{ name: reader.who, now: o.player_word, before: null, tone: 'bg-report-peach/50' }] : [])]
  return <dl className="m-0 mb-1 mt-3 flex gap-2 [@container(min-width:740px)]:mb-2 [@container(min-width:740px)]:mt-[18px]">
    {voices.map(v => <div key={v.name} className={`grid min-w-0 flex-1 content-start gap-[3px] rounded-xl p-3 [@container(min-width:740px)]:p-3.5 ${v.tone}`}>
      <dt className="break-words text-meta">{v.name}</dt>
      <dd className="m-0 text-body font-semibold leading-tight [@container(min-width:740px)]:text-heading">{progressLabel(v.now ?? 'unrated')}
        {v.now && v.before && v.before !== v.now && <span className="block text-meta font-normal">{t('common:fromStep', { step: progressLabel(v.before) })}</span>}
      </dd>
    </div>)}
  </dl>
}

// Written out whole: Tailwind only builds the container classes it finds as literal text.
const TWO_COLUMNS = '[@container(min-width:740px)]:grid-cols-[48%_48%] [@container(min-width:740px)]:grid-rows-[1fr_auto_auto_1fr] [@container(min-width:740px)]:justify-between [@container(min-width:740px)]:gap-0'

export function Training({ one, chapter, idp, actions }: ChapterProps<'training'> & { actions?: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  const r = one.report
  const reader = readerOf('player', r.player_name, one.coachName)
  const practice = idp ? chapter.practice : null
  const drills = practice ? (r.last_homework ?? []).filter(h => h.total > 0) : []
  const [open, setOpen] = useState<string | undefined>(r.objectives[0]?.id)
  const goals = r.objectives.length > 0

  return <section aria-labelledby={`${id}-kicker`} data-story="training" className={`grid min-w-0 gap-3.5 ${goals ? TWO_COLUMNS : ''}`}>
    <div className="grid min-w-0 content-start [@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-2">
      <ChapterKicker chapter="training" id={`${id}-kicker`}>{t('common:trainingAndPractice')}</ChapterKicker>
      <ChapterHeadline id="story-training" text={t('common:puttingInTheWork')} />
      <dl className="m-0 mt-[15px] flex gap-[8%] [@container(min-width:740px)]:mt-6">
        {chapter.trainings ? <Tally label={t('common:trainingsAttended')} count={chapter.trainings} />
          : <div className="flex-1"><dt className="text-meta font-semibold">{t('common:trainingsAttended')}</dt><dd className="m-0 mt-1 text-body">{t('common:trainingsNone')}</dd></div>}
        {practice && <Tally label={t('common:homePracticeDone')} count={practice} />}
      </dl>
      {drills.map((h, i) => {
        const name = h.drill ? drillName(h.drill) : h.title
        const then = h.drill ? h.title : null
        return <p key={i} className="m-0 mt-2.5 max-w-[44ch] break-words text-body leading-[1.4] [text-wrap:pretty] [@container(min-width:740px)]:mt-[22px] [@container(min-width:740px)]:max-w-[39ch] [@container(min-width:740px)]:text-heading [@container(min-width:740px)]:leading-[1.45] [&+p]:mt-1.5 [@container(min-width:740px)]:[&+p]:mt-2">
          <strong className="font-semibold">{name}.</strong>{then && ` ${then}`}
        </p>
      })}
    </div>
    {goals && <div data-no-swipe="" className="min-w-0 rounded-2xl bg-report-paper p-4 text-report-ink shadow-[0_6px_0_rgb(var(--t-report-ink)/0.12)] [@container(min-width:740px)]:col-start-2 [@container(min-width:740px)]:row-span-full [@container(min-width:740px)]:self-center [@container(min-width:740px)]:p-[clamp(20px,2.3cqw,36px)]">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-goals`} className="m-0 min-w-0 text-card font-semibold tracking-[-.04em] text-report-ink">{t('common:yourGoals')}</h3>
        <ChapterSticker chapter="training" className="w-[34px] [@container(min-width:740px)]:w-[46px]" />
      </div>
      <ul aria-labelledby={`${id}-goals`} className="m-0 list-none p-0">
        {r.objectives.map((o, n) => {
          const on = open === o.id, panel = `${id}-${o.id}`
          return <li key={o.id} className="mt-3 border-t border-report-ink/15 [@container(min-width:740px)]:mt-4">
            <RowButton aria-expanded={on} aria-controls={panel} onClick={() => setOpen(on ? undefined : o.id)}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-xl pt-2.5 text-left hover:underline hover:underline-offset-[3px] [@container(min-width:740px)]:gap-3 [@container(min-width:740px)]:pt-4">
              <span aria-hidden="true" className="flex-none font-kit kit-row leading-none text-report-ink/70">{String(n + 1).padStart(2, '0')}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="min-w-0 break-words text-body font-semibold leading-tight tracking-[-.02em] [@container(min-width:740px)]:text-heading">{shownObjective(o.title)}</span>
                <ChoiceTag o={o} reader={reader} />
              </span>
              {on ? <Minus size={22} aria-hidden="true" className="flex-none" /> : <Plus size={22} aria-hidden="true" className="flex-none" />}
            </RowButton>
            <div id={panel} hidden={!on} className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-300">
              <Voices o={o} reader={reader} own={idp} />
            </div>
          </li>
        })}
      </ul>
    </div>}
    {actions && <div className="[@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-3 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}
