import { Navigate, useParams } from 'react-router-dom'
import { Clock, Repeat } from 'lucide-react'
import { MobileShell } from '@/components/trak'
import { FamilyPage } from '@/components/trak/FamilyPage'
import { LoadError } from '@/components/trak/LoadError'
import { Arriving } from '@/components/trak/Outline'
import { HomeworkOutline } from '@/components/player/PlayerOutlines'
import { HomeworkDone, useRunningHomework } from '@/components/player/Homework'
import { evalDay } from '@/lib/evaluation'
import { AREA_WORD } from '@/lib/rating-areas'
import { doneThisWeek, homeworkById, homeworkName, homeworkRuns } from '@/lib/training/library/homework'
import { useTranslation } from '@/lib/i18n'
import { CARD_EDGE } from '@/components/trak/standard'

const HOME = '/player/home'

/** TRAK-827: one homework: its band, the drill and its steps, how often until when, this week's count, and Done.
 *  TRAK-841: the coach's own shows its name and the coach's words in place of the drill's. TRAK-982: its name and way back
 *  are the header every opened page has. */
export default function PlayerHomework() {
  const { t } = useTranslation()
  const from = { label: t('nav:home'), href: HOME }
  return <MobileShell>
    <div className="arc pb-4">
      <Arriving outline={<HomeworkOutline from={from} />}><OneHomework from={from} /></Arriving>
    </div>
  </MobileShell>
}

function OneHomework({ from }: { from: { label: string; href: string } }) {
  const { t } = useTranslation()
  const { id } = useParams()
  const { read, today } = useRunningHomework()
  if (read.isError && !read.data) return <FamilyPage title={t('common:homework')} from={from}>
    <LoadError what={t('common:homework')} onRetry={() => { void read.refetch() }} retrying={read.isFetching} /></FamilyPage>
  if (!read.data) return <HomeworkOutline from={from} />
  const homework = read.data.find(h => h.id === id)
  if (!homework) return <Navigate to={HOME} replace />
  const drill = homeworkById(homework.drill ?? undefined)
  const steps = drill ? t(`homework:${drill.id}.steps`, { returnObjects: true }) as string[] : []
  const done = doneThisWeek(homework, today)
  return <FamilyPage title={homeworkName(homework)} from={from} details={<>
    <span>{t('common:homeworkBand', { band: t(AREA_WORD[homework.area]) })}</span>
    {drill && <span><Clock size={14} strokeWidth={1.75} aria-hidden="true" />{t('common:homeworkMinutes', { minutes: drill.minutes })}</span>}
    <span><Repeat size={14} strokeWidth={1.75} aria-hidden="true" />{t('common:homeworkOften', { times: homework.per_week, date: evalDay(homework.ends_on) })}</span>
  </>}><div className="grid gap-6">
    {homework.steps && <p className={`m-0 whitespace-pre-line break-words px-5 py-4 text-body font-medium text-ink ${CARD_EDGE}`}>{homework.steps}</p>}
    {steps.length > 0 && <ol className={`m-0 grid list-none divide-y divide-line p-0 ${CARD_EDGE}`}>
      {steps.map((step, i) => <li key={step} className="flex items-start gap-3 px-5 py-4">
        <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-raised text-caption font-semibold text-ink">{i + 1}</span>
        <span className="pt-0.5 text-body font-medium text-ink">{step}</span>
      </li>)}
    </ol>}
    {homeworkRuns(homework, today) && <>
      <section aria-labelledby="homework-week" className={`grid gap-3 p-5 ${CARD_EDGE}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="homework-week" className="m-0 text-body font-medium text-ink">{t('common:homeworkThisWeek')}</h2>
          <span className="text-caption text-ink-3">{t('common:homeworkOfTimes', { done, times: homework.per_week })}</span>
        </div>
        <div aria-hidden="true" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${homework.per_week}, minmax(0, 1fr))` }}>
          {Array.from({ length: homework.per_week }, (_, i) => <span key={i} className={`h-1.5 rounded-full ${i < done ? 'bg-success' : 'bg-line'}`} />)}
        </div>
      </section>
      <HomeworkDone homework={homework} today={today} wide />
    </>}
  </div></FamilyPage>
}
