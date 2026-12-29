import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/arc/button/button'
import { useFamilyFeature } from '@/components/trak/parked'
import { useMarkHomeworkDone, useMyHomework, type MyHomework } from '@/lib/my-homework'
import { useAcademyZone } from '@/lib/my-season'
import { refusalText } from '@/lib/refusal-words'
import { doneThisWeek, homeworkName, homeworkRuns, homeworkWeek, practiceById } from '@/lib/training/library/homework'
import { topicPath } from '@/lib/play-it-right-player'
import { useOnline } from '@/lib/online'
import { dayIn } from '@/lib/watch-first'
import { useTranslation } from '@/lib/i18n'

/* TRAK-827 (IDP 17/27, index TRAK-810): the homework a player was given with a report, in their tasks on Home (From
   Coach in the new look, My tasks in the old) and on its own page with the drill's steps. Done counts up to the weekly
   number, then says "Done for this week"; it runs until the next report day, in the academy's days.
   TRAK-1004: a topic's practice opens its topic, which has the practice in it. */

export const homeworkPath = (id: string) => `/player/home/homework/${encodeURIComponent(id)}`

/** The academy's today, and the homework running on it; none with idp off. */
export function useRunningHomework() {
  const idp = useFamilyFeature('idp')
  const read = useMyHomework(idp)
  const today = dayIn(useAcademyZone(), new Date())
  return { read, today, running: idp ? (read.data ?? []).filter(h => homeworkRuns(h, today)) : [] }
}

/** Done, until this week's number is done; then "Done for this week". */
export function HomeworkDone({ homework, today, wide = false }: { homework: MyHomework; today: string; wide?: boolean }) {
  const { t } = useTranslation()
  const mark = useMarkHomeworkDone()
  const online = useOnline()
  if (doneThisWeek(homework, today) >= homework.per_week) {
    return <span className={`flex items-center gap-1.5 text-caption font-medium text-ink ${wide ? 'justify-center' : ''}`}>
      <Check size={16} aria-hidden="true" />{t('common:homeworkWeekDone')}
    </span>
  }
  const done = () => mark.mutate({ id: homework.id, week: homeworkWeek(homework, today) }, {
    onError: (error: { code?: string; message?: string }) =>
      toast(error.code === 'P0001' || error.code === '42501' ? refusalText(error.message ?? '') : t('common:taskDidntSave')),
  })
  return <Button size={wide ? 'lg' : 'sm'} className={wide ? 'w-full' : undefined} disabled={!online} loading={mark.isPending}
    aria-label={`${t('common:taskDone')}: ${homeworkName(homework)}`} onClick={done}>{t('common:taskDone')}</Button>
}

/** One homework in the player's tasks: the drill (it opens its page, or a practice its topic), this week's count, and Done. */
export function HomeworkRow({ homework, today, line = true }: { homework: MyHomework; today: string; line?: boolean }) {
  return <HomeworkLook line={line} done={doneThisWeek(homework, today)} times={homework.per_week}
    name={<Link to={practiceById(homework.drill) ? topicPath(homework.drill!) : homeworkPath(homework.id)} className="rounded-md underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-brand">
      {homeworkName(homework)}
    </Link>}><HomeworkDone homework={homework} today={today} /></HomeworkLook>
}

/** The row as it is drawn, from what it is given: the welcome's preview shows an invented one in it (TRAK-1051). */
export function HomeworkLook({ name, done, times, line, children }: { name: ReactNode; done: number; times: number; line?: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  return <article className="grid gap-3 px-5 py-4" style={line ? { borderTop: '1px solid var(--border-subtle)' } : undefined}>
    <div className="grid min-w-0 gap-1.5">
      <h3 className="break-words text-body font-medium text-ink">{name}</h3>
      <p className="text-caption text-ink-3">{t('common:homeworkWeekLine', { done, times })}</p>
    </div>
    <div>{children}</div>
  </article>
}
