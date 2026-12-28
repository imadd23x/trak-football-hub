import { useEffect, useRef, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { NavBar, ONE_COLUMN } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { PostsOutline } from '@/components/trak/Outline'
import { SquadBadge } from '@/components/trak/standard'
import { PageTop } from '@/components/coach/PageTop'
import { WhoAnswered } from '@/components/coach/WhoAnswered'
import { useCreateSaved } from '@/components/coach/coach-frame-context'
import { useCoachSquad } from '@/lib/coach-squad'
import { squadName } from '@/lib/coach-week'
import { sentLine, useSentTasks, type SentTask } from '@/lib/task-answers'
import { useLanguage, useTranslation } from '@/lib/i18n'
import { CoachTaskCompose } from '@/pages/coach/CoachTaskCompose'
import { SentHomework } from '@/components/coach/season-plan/HomeworkParts'
import { useFeature } from '@/components/trak/parked'
import { usePlayItRightWords } from '@/lib/library/play-it-right-words'
import { PREFIX, homeworkTitle, topicTitle } from '@/lib/play-it-right-homework'
import { useCurriculum } from '@/lib/play-it-right-player'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-670 board 3 (Tarek's mockup, 1 Dec; Kostas, 2 Dec): Sent tasks, its own row in the coach's menu. Every task
   the coach sent from "+", newest first, past ones included, each with who answered (WhoAnswered). It shows the squad
   picked in the menu, as every coach page does (TRAK-305), rather than squad buttons of its own. A task sent
   from "+" while this page is open joins the list. Behind the academy's tasks switch (App.tsx).
   TRAK-793 (Kostas, 10 Dec; mockup 49w5zUqeDLPQhyfLLMiBxe): called Tasks, at /coach/tasks. The New task form sits on
   top, the same form as "+" › Send a task, as Announcements has its New announcement form; what was sent is below,
   under Sent. On a phone, "+" › Send a task comes here.
   TRAK-826: with idp, the homework given on report day sits between them, under Homework.
   TRAK-893: Squad average's Send Play It Right homework opens the form on Play It Right, for that squad. */

export default function CoachSentTasks() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  const sent = useSentTasks(user?.id)
  const idp = useFeature('idp')
  useCreateSaved(() => void sent.refetch())
  const [now] = useState(() => Date.now())
  const title = t('coachTasks:sentTasks')
  const shown = sent.data?.filter(task => coachSquad.inSquad(task.squad))
  // "+" › Send a task on a phone while this page is open: back to the form.
  const state = location.state as { write?: boolean; playItRight?: string } | null
  const fromCreate = state?.write === true
  const words = usePlayItRightWords()
  // TRAK-1006: a title is stored in English, so only another language needs the topics here.
  const { language } = useLanguage()
  const topics = useCurriculum(language !== 'en' && !!shown?.some(task => task.title.startsWith(PREFIX))).data
  const firstVisit = useRef(location.key)
  useEffect(() => {
    if (fromCreate && location.key !== firstVisit.current) document.getElementById('new-task')?.scrollIntoView?.({ block: 'nearest' })
  }, [fromCreate, location.key])

  let list
  if (sent.isError) list = <LoadError what={t('coachTasks:yourSentTasks')} onRetry={() => void sent.refetch()} retrying={sent.isFetching} />
  else if (!shown) list = <PostsOutline label={t('coachTasks:loadingSent')} />
  else if (!shown.length) list = <EmptyState className="arc" icon={<ClipboardList size={24} strokeWidth={1.5} />} title={t('coachTasks:noneSent')} />
  else list = shown.map(task => <SentCard key={task.task_id} task={task} title={topicTitle(homeworkTitle(task.title, words.part), topics)} showSquad={coachSquad.everySquad} now={now} />)

  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className={ONE_COLUMN}>
        {/* A menu page, as Matches and Training: no trail, and the squad in view beside the title. */}
        <PageTop title={title} pill={<SquadBadge>{coachSquad.everySquad ? t('coachHome:allSquads') : squadName(coachSquad.squad)}</SquadBadge>} />
        <div className="grid gap-6">
          <section aria-labelledby="new-task" className={`grid gap-4 ${CARD}`}>
            <h2 id="new-task" className={`${SECTION_LABEL} laptop:scroll-mt-[148px]`}>{t('coachTasks:newTask')}</h2>
            <CoachTaskCompose className="grid gap-4" onSent={() => void sent.refetch()} start={state?.playItRight ? { squad: state.playItRight } : undefined} />
          </section>
          {idp && <SentHomework coachId={user?.id} inSquad={coachSquad.inSquad} />}
          <section aria-labelledby="sent-tasks" className="grid gap-3">
            <h2 id="sent-tasks" className={SECTION_LABEL}>{t('coachTasks:sent')}</h2>
            {list}
          </section>
        </div>
      </div>
      <NavBar role="coach" activeTab={location.pathname} onNavigate={navigate} />
    </div>
  )
}

function SentCard({ task, title, showSquad, now }: { task: SentTask; title: string; showSquad: boolean; now: number }) {
  return (
    <article className={`grid gap-3 ${CARD_EDGE} px-5 pt-5 pb-3 laptop:px-6 laptop:pt-6 laptop:pb-4`}>
      <p className="text-caption text-ink-3">{sentLine(task, showSquad, now)}</p>
      <p className="whitespace-pre-wrap break-words text-body text-ink">{title}</p>
      <WhoAnswered about={task.task_id} name={title} />
    </article>
  )
}
