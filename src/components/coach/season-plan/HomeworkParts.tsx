import { useState } from 'react'
import { House, Pencil, Trash2 } from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Textarea } from '@/components/arc/textarea/textarea'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { evalDay } from '@/lib/evaluation'
import { dayIn } from '@/lib/watch-first'
import { LoadError } from '@/components/trak/LoadError'
import { Bone, BoneList } from '@/components/trak/Outline'
import { AREA_WORD } from '@/lib/rating-areas'
import { doneThisWeek, homeworkFor, homeworkName, homeworkRuns, homeworkTotal, type HomeworkPlayer } from '@/lib/training/library/homework'
import type { HomeworkPick } from '@/lib/objective-progress'
import type { Band } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'
import { useCoachHomework, type GivenHomework } from './useHomework'
import { useAcademyTimeZone } from './useWatching'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-826 (IDP 16/27, index TRAK-810; v7 mockup, review): under a rating band on report day. Last time's homework for
   that band and how much was done; on a band rated low (Developing or Difficult, Exploring in stages), Give homework:
   a drill from the band's list (TRAK-825) and 1 to 3 times a week, until the next report day. It goes with the report.
   On Tasks, the homework sent: this week's count while it runs, then how much was done. TRAK-841 (Imad, 15 Dec): or the
   coach's own, a name and what to do in their words, as the fourth choice.
   TRAK-1004 (Play It Right, new look 13/15): the band's list is its area's topic practices, those the
   player may see. */

const TIMES = [1, 2, 3] as const
/** TRAK-841: as the database limits them. */
const NAME_MAX = 60, STEPS_MAX = 500

export type LastHomework = { drill: string | null; title?: string | null; done: number; total: number }

export function BandHomework({ band, player, low, pick, until, last, onChange }: {
  band: Band
  /** Who it's for: only practices they may see are offered. */
  player: HomeworkPlayer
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
    {last && <p className="text-caption text-ink-3">{t('seasonPlan:hwLast', { drill: homeworkName(last), done: last.done, total: last.total })}</p>}
    {low && (pick
      ? <div className="flex items-center gap-2 rounded-xl border border-line bg-raised py-2 pl-4 pr-1">
        <span className="grid min-w-0 flex-1">
          <span className="break-words text-body font-medium text-ink">{homeworkName(pick)}</span>
          <span className="text-caption text-ink-3">{t('common:homeworkOften', { times: pick.per_week, date: evalDay(until) })}</span>
        </span>
        <Button size="sm" variant="ghost" aria-label={t('seasonPlan:hwChange', { band: word })} onClick={() => setOpen(true)}><Pencil size={16} aria-hidden="true" /></Button>
        <Button size="sm" variant="ghost" aria-label={t('seasonPlan:hwRemove', { band: word })} onClick={() => onChange(undefined)}><Trash2 size={16} aria-hidden="true" /></Button>
      </div>
      : <div className="flex justify-end">
        <Button size="sm" variant="secondary" aria-label={t('seasonPlan:hwGiveFor', { band: word })} onClick={() => setOpen(true)}>
          <House size={16} aria-hidden="true" />{t('seasonPlan:hwGive')}
        </Button>
      </div>)}
    {open && <HomeworkSheet band={band} player={player} pick={pick} until={until} onClose={() => setOpen(false)} onSet={next => { onChange(next); setOpen(false) }} />}
  </>
}

function HomeworkSheet({ band, player, pick, until, onClose, onSet }: {
  band: Band; player: HomeworkPlayer; pick: HomeworkPick | undefined; until: string; onClose: () => void; onSet: (pick: HomeworkPick) => void
}) {
  const { t } = useTranslation()
  const practices = homeworkFor(band, player)
  // A draft from before TRAK-1004 can hold a drill that is no longer offered: nothing is selected then.
  const [choice, setChoice] = useState<string | null>(!pick ? null : !('drill' in pick) ? 'own' : practices.some(p => p.id === pick.drill) ? pick.drill : null)
  const [title, setTitle] = useState(pick && 'title' in pick ? pick.title : '')
  const [steps, setSteps] = useState(pick && 'steps' in pick ? pick.steps : '')
  const [times, setTimes] = useState<HomeworkPick['per_week']>(pick?.per_week ?? 2)
  const own = choice === 'own'
  const ready = own ? !!title.trim() && !!steps.trim() : !!choice
  return <BottomSheet className="arc" open onOpenChange={next => { if (!next) onClose() }} detents={[0.92]}
    title={t('seasonPlan:hwTitle', { band: t(AREA_WORD[band]) })} description={t('seasonPlan:hwUntil', { date: evalDay(until) })}>
    <div className="grid gap-5 pb-4">
      {/* TRAK-1004: the band's practices, each its topic's name over its minutes and first step. */}
      <RadioCards layout="list" aria-label={t('seasonPlan:hwDrill')} value={choice} onValueChange={setChoice}
        options={[...practices.map(p => ({ value: p.id, label: p.name, description: t('seasonPlan:hwMinutes', { minutes: p.minutes, step: p.step }) })),
          { value: 'own', label: t('seasonPlan:hwOwn'), description: t('seasonPlan:hwOwnHint') }]} />
      {own && <div className="grid gap-3">
        <Input label={t('seasonPlan:hwOwnName')} value={title} maxLength={NAME_MAX} placeholder={t('seasonPlan:hwOwnNameExample')}
          onChange={e => setTitle(e.target.value)} />
        <Textarea label={t('seasonPlan:hwOwnSteps')} value={steps} maxLength={STEPS_MAX} rows={4}
          onChange={e => setSteps(e.target.value)} />
      </div>}
      <div className="grid gap-2">
        <p aria-hidden="true" className="text-caption text-ink-3">{t('seasonPlan:hwHowOften')}</p>
        <SegmentedControl label={t('seasonPlan:hwHowOften')} value={String(times)}
          options={TIMES.map(n => ({ value: String(n), label: t('seasonPlan:hwTimes', { times: n }) }))}
          onValueChange={value => setTimes(Number(value) as HomeworkPick['per_week'])} />
      </div>
      <div className="flex justify-end">
        <Button disabled={!ready} onClick={() => {
          if (own) onSet({ title: title.trim(), steps: steps.trim(), per_week: times })
          else if (choice) onSet({ drill: choice, per_week: times })
        }}>{t('seasonPlan:hwSet')}</Button>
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
  // TRAK-884: its outline while it loads, so Sent under it doesn't move when the homework comes (Sent's outline speaks).
  if (homework.isPending) return <div aria-hidden="true" className="grid gap-3"><Bone className="h-7 w-28" /><BoneList rows={6} /></div>
  if (!homework.isError && !rows?.length) return null
  const running = (h: GivenHomework) => homeworkRuns(h, today)
  return <section aria-labelledby="sent-homework" className="grid gap-3">
    <h2 id="sent-homework" className={SECTION_LABEL}>{t('common:homework')}</h2>
    {homework.isError ? <LoadError what={t('seasonPlan:hwWhat')} onRetry={() => void homework.refetch()} retrying={homework.isFetching} />
      : <ul className={`m-0 grid list-none divide-y divide-line ${CARD_EDGE} px-4 py-1 laptop:px-5`}>
        {[...rows!.filter(running), ...rows!.filter(h => !running(h))].map(h => {
          const on = running(h)
          return <li key={h.id} className="flex items-center gap-3 py-3">
            <span className="grid min-w-0 flex-1">
              <span className="break-words text-caption text-ink-3">{t('seasonPlan:hwWho', { player: h.player, band: t(AREA_WORD[h.area]) })}</span>
              <span className="break-words text-body font-medium text-ink">{homeworkName(h)}</span>
              <span className="text-caption text-ink-3">{on ? t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) }) : t('seasonPlan:hwUntil', { date: evalDay(h.ends_on) })}</span>
            </span>
            <span className="shrink-0 text-right text-caption text-ink-2">{on
              ? t('seasonPlan:hwThisWeek', { done: doneThisWeek(h, today), times: h.per_week })
              : t('seasonPlan:hwDoneOf', { done: h.weeks.length, total: homeworkTotal(h) })}</span>
          </li>
        })}
      </ul>}
  </section>
}
