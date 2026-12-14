import { useState } from 'react'
import { House, Pencil, Trash2 } from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { evalDay } from '@/lib/evaluation'
import { dayIn } from '@/lib/watch-first'
import { LoadError } from '@/components/trak/LoadError'
import { AREA_WORD } from '@/lib/rating-areas'
import { drillName, homeworkFor, homeworkTotal, homeworkWeek, type HomeworkId } from '@/lib/training/library/homework'
import type { HomeworkPick } from '@/lib/objective-progress'
import type { Band } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'
import { useCoachHomework } from './useHomework'
import { useAcademyTimeZone } from './useWatching'

/* TRAK-826 (IDP 16/27, index TRAK-810; v7 mockup, review): under a rating band on report day. Last time's homework for
   that band and how much was done; on a band rated low (Developing or Difficult, Exploring in stages), Give homework:
   a drill from the band's list (TRAK-825) and 1 to 3 times a week, until the next report day. It goes with the report.
   On Tasks, the homework sent: this week's count while it runs, then how much was done. */

const TIMES = [1, 2, 3] as const

export type LastHomework = { drill: string; done: number; total: number }

export function BandHomework({ band, low, pick, until, last, onChange }: {
  band: Band
  /** Rated low enough for homework now. */
  low: boolean
  pick: HomeworkPick | undefined
  /** The next report day, when it ends. */
  until: string
  last?: LastHomework
  onChange: (pick: HomeworkPick | undefined) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const word = t(AREA_WORD[band])
  return <>
    {last && <p className="text-sm text-ink-3">{t('seasonPlan:hwLast', { drill: drillName(last.drill), done: last.done, total: last.total })}</p>}
    {low && (pick
      ? <div className="flex items-center gap-2 rounded-xl border border-line bg-raised py-2 pl-4 pr-1">
        <span className="grid min-w-0 flex-1">
          <span className="break-words text-[15px] font-medium text-ink">{drillName(pick.drill)}</span>
          <span className="text-sm text-ink-3">{t('common:homeworkOften', { times: pick.per_week, date: evalDay(until) })}</span>
        </span>
        <Button size="sm" variant="ghost" aria-label={t('seasonPlan:hwChange', { band: word })} onClick={() => setOpen(true)}><Pencil size={16} aria-hidden="true" /></Button>
        <Button size="sm" variant="ghost" aria-label={t('seasonPlan:hwRemove', { band: word })} onClick={() => onChange(undefined)}><Trash2 size={16} aria-hidden="true" /></Button>
      </div>
      : <div className="flex justify-end">
        <Button size="sm" variant="secondary" aria-label={t('seasonPlan:hwGiveFor', { band: word })} onClick={() => setOpen(true)}>
          <House size={16} aria-hidden="true" />{t('seasonPlan:hwGive')}
        </Button>
      </div>)}
    {open && <HomeworkSheet band={band} pick={pick} until={until} onClose={() => setOpen(false)} onSet={next => { onChange(next); setOpen(false) }} />}
  </>
}

function HomeworkSheet({ band, pick, until, onClose, onSet }: {
  band: Band; pick: HomeworkPick | undefined; until: string; onClose: () => void; onSet: (pick: HomeworkPick) => void
}) {
  const { t } = useTranslation()
  const [drill, setDrill] = useState<HomeworkId | null>(pick?.drill ?? null)
  const [times, setTimes] = useState<HomeworkPick['per_week']>(pick?.per_week ?? 2)
  return <BottomSheet className="arc" open onOpenChange={next => { if (!next) onClose() }} detents={[0.92]}
    title={t('seasonPlan:hwTitle', { band: t(AREA_WORD[band]) })} description={t('seasonPlan:hwUntil', { date: evalDay(until) })}>
    <div className="grid gap-5 pb-4">
      <RadioCards layout="list" aria-label={t('seasonPlan:hwDrill')} value={drill} onValueChange={value => setDrill(value as HomeworkId)}
        options={homeworkFor(band).map(h => ({
          value: h.id, label: t(`homework:${h.id}.name`),
          description: t('seasonPlan:hwMinutes', { minutes: h.minutes, step: t(`homework:${h.id}.steps`, { returnObjects: true })[0] }),
        }))} />
      <div className="grid gap-2">
        <p aria-hidden="true" className="text-sm text-ink-3">{t('seasonPlan:hwHowOften')}</p>
        <SegmentedControl label={t('seasonPlan:hwHowOften')} value={String(times)}
          options={TIMES.map(n => ({ value: String(n), label: t('seasonPlan:hwTimes', { times: n }) }))}
          onValueChange={value => setTimes(Number(value) as HomeworkPick['per_week'])} />
      </div>
      <div className="flex justify-end">
        <Button disabled={!drill} onClick={() => { if (drill) onSet({ drill, per_week: times }) }}>{t('seasonPlan:hwSet')}</Button>
      </div>
    </div>
  </BottomSheet>
}

/** Tasks › Homework: what the coach's players were given, the running ones first with this week's count, then the
 *  ended ones with how much was done. Nothing until some was given. */
export function SentHomework({ coachId, inSquad }: { coachId: string | undefined; inSquad: (squad: string | null) => boolean }) {
  const { t } = useTranslation()
  const homework = useCoachHomework(coachId)
  const zone = useAcademyTimeZone(coachId)
  const [now] = useState(() => new Date())
  const today = dayIn(zone.zone, now)
  const rows = homework.data?.filter(h => inSquad(h.squad))
  if (!homework.isError && !rows?.length) return null
  const running = (h: { ends_on: string }) => today < h.ends_on
  return <section aria-labelledby="sent-homework" className="grid gap-3">
    <h2 id="sent-homework" className="text-lg font-medium text-ink">{t('common:homework')}</h2>
    {homework.isError ? <LoadError what={t('seasonPlan:hwWhat')} onRetry={() => void homework.refetch()} retrying={homework.isFetching} />
      : <ul className="m-0 grid list-none divide-y divide-line rounded-2xl border border-line bg-surface px-4 py-1 laptop:px-5">
        {[...rows!.filter(running), ...rows!.filter(h => !running(h))].map(h => {
          const on = running(h), week = homeworkWeek(h, today)
          return <li key={h.id} className="flex items-center gap-3 py-3">
            <span className="grid min-w-0 flex-1">
              <span className="break-words text-sm text-ink-3">{t('seasonPlan:hwWho', { player: h.player, band: t(AREA_WORD[h.area]) })}</span>
              <span className="break-words text-[15px] font-medium text-ink">{drillName(h.drill)}</span>
              <span className="text-sm text-ink-3">{on ? t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) }) : t('seasonPlan:hwUntil', { date: evalDay(h.ends_on) })}</span>
            </span>
            <span className="shrink-0 text-right text-sm text-ink-2">{on
              ? t('seasonPlan:hwThisWeek', { done: h.weeks.filter(w => w === week).length, times: h.per_week })
              : t('seasonPlan:hwDoneOf', { done: h.weeks.length, total: homeworkTotal(h) })}</span>
          </li>
        })}
      </ul>}
  </section>
}
