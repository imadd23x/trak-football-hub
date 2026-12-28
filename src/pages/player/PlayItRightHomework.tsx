import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { Arriving } from '@/components/trak/Outline'
import { MomentOutline, PlayItRightHomeworkOutline } from '@/components/player/PlayerOutlines'
import { partById, shownOrder, type Moment } from '@/lib/library/play-it-right'
import { homeworkPath, useHomeworkMoments, usePlayed } from '@/lib/play-it-right-player'
import { useAnswerTask, useMyTasks } from '@/lib/tasks'
import { TaskCard } from '@/components/trak/TaskCard'
import { LoadError } from '@/components/trak/LoadError'
import { useOnline } from '@/lib/online'
import { toast } from 'sonner'
import { useTranslation } from '@/lib/i18n'
import { usePlayItRightWords } from '@/lib/library/play-it-right-words'
import { CARD, CARD_EDGE, RowButton } from '@/components/trak/standard'

/* TRAK-894 (B1, mockup 18 Dec): a coach's Play It Right homework, opened from its task: the part of the old code, the task
   with its Done (the player presses it; playing the five doesn't), and the five old moments the coach's send chose. A
   moment (TRAK-777): the captions and who says or thinks what, the question, the calls in a fixed shuffle; a pick shows
   Your call and The best call with their feedback, then What the coach saw, Why it matters and the Tip. Next goes through
   the five in order, and the last ends on Done, back to the homework. Only "played" is kept, never which call. It all
   shows in the reader's language (TRAK-787), so the page waits for the words.
   TRAK-1002: in the player frame, the only place an old moment still shows. It goes with the old content (TRAK-1007). */

type Words = ReturnType<typeof usePlayItRightWords>

const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** One line of the strip: a caption, or someone saying or thinking something. */
function StripLine({ panel }: { panel: Moment['panels'][number] }) {
  const { t } = useTranslation()
  if ('cap' in panel) return <li className="rounded-2xl bg-raised px-4 py-3 text-body leading-snug text-ink-2">{panel.cap}</li>
  const thinks = 'think' in panel
  return <li className={`${CARD_EDGE} rounded-bl-md px-4 py-2.5 text-body leading-snug text-ink ${thinks ? 'border-dashed italic' : ''}`}>
    <b className="block text-meta font-semibold not-italic text-ink-3">{thinks ? t('playItRight:thinks', { who: panel.who }) : panel.who}</b>
    {thinks ? panel.think : panel.say}
  </li>
}

/** A call: before a pick a button; after it, the best call and the player's call carry their tag and feedback. */
function Call({ moment, i, picked, onPick }: { moment: Moment; i: number; picked: number | null; onPick: (i: number) => void }) {
  const { t } = useTranslation()
  const best = i === 0
  const shown = picked !== null && (best || i === picked)
  const tag = !shown ? null : best ? t(picked === 0 ? 'playItRight:yourBestCall' : 'playItRight:bestCall') : t('playItRight:yourCall')
  const ring = picked === null ? '' : best ? '!border-success ring-1 ring-inset ring-success' : i === picked ? '!border-ink-3 ring-1 ring-inset ring-ink-3' : ''
  return <li>
    <RowButton disabled={picked !== null} onClick={() => onPick(i)} data-best={picked !== null && best ? '' : undefined}
      className={`grid min-h-12 w-full gap-1 ${CARD_EDGE} px-4 py-3 text-left text-body leading-snug text-ink enabled:hover:bg-raised ${ring}`}>
      {tag && <span className={`text-note font-semibold ${best ? 'text-success' : 'text-ink-3'}`}>{tag}</span>}
      <span>{moment.opts[i]}</span>
      {shown && <span className="text-caption text-ink-2">{moment.fb[i]}</span>}
    </RowButton>
  </li>
}

/** After a pick: what the coach saw, why it matters, the tip; then Next moment (to `next`) or Done (to `done`). */
function AfterPick({ moment, next, done }: { moment: Moment; next: string | null; done: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) }, [])
  const label = 'm-0 text-caption font-normal text-ink-3'
  return <div ref={ref} className="grid gap-4">
    <div className={`${CARD} grid gap-5`}>
      <div className="grid gap-1"><h3 className={label}>{t('playItRight:coachSaw')}</h3><p className="m-0 text-body text-ink">{moment.coach}</p></div>
      <div className="grid gap-2">
        <h3 className={label}>{t('playItRight:whyMatters')}</h3>
        <dl className="m-0 grid gap-2.5">{([['forYou', moment.why.you], ['forClub', moment.why.club], ['forGame', moment.why.game]] as const).map(([k, v]) =>
          <div key={k} className="grid gap-0.5"><dt className="text-meta text-ink-3">{t(`playItRight:${k}`)}</dt><dd className="m-0 text-body text-ink">{v}</dd></div>)}
        </dl>
      </div>
      <div className="grid gap-1 border-t border-line pt-4"><h3 className={label}>{t('playItRight:tip')}</h3><p className="m-0 text-body text-ink">{moment.tip}</p></div>
    </div>
    <div>{next
      ? <Button onClick={() => navigate(next)}>{t('playItRight:next')}</Button>
      : <Button onClick={() => navigate(done)}>{t('playItRight:done')}</Button>}</div>
  </div>
}

/** A moment: the strip, the question and the calls; a pick marks it played and shows the rest. Next goes through the
 *  homework's five in order, played before or not; Back and Done go to the homework. */
function PlayMoment({ moment, markPlayed, words, taskId, run }: {
  moment: Moment; markPlayed: (id: string) => void; words: Words; taskId: string; run: Moment[]
}) {
  const { t } = useTranslation()
  // What the moment says, in the reader's language; `moment` itself still leads (id, shuffle, Next).
  const shown = words.moment(moment)
  const part = partById(moment.sec)
  const [picked, setPicked] = useState<number | null>(null)
  const back = homeworkPath(taskId)
  const after = run[run.findIndex(m => m.id === moment.id) + 1]
  const pick = (i: number) => { setPicked(i); markPlayed(moment.id) }
  return <article aria-labelledby="pir-moment" className="grid gap-5">
    <Link to={back} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-body font-medium text-brand ${focus}`}>
      <ChevronLeft size={18} aria-hidden="true" />{t('common:homework')}
    </Link>
    <div className="grid gap-1">
      <p className="m-0 text-caption text-ink-3">{t('playItRight:matchMoment', { part: part ? words.part(part).name : '' })}</p>
      <h2 id="pir-moment" className="m-0 text-card font-medium leading-tight text-ink">{shown.title}</h2>
    </div>
    <ol className="m-0 grid list-none gap-2 p-0">{shown.panels.map((p, i) => <StripLine key={i} panel={p} />)}</ol>
    <h3 className="m-0 text-heading font-medium text-ink">{shown.q}</h3>
    <ul aria-label={shown.q} className="m-0 grid list-none gap-2 p-0">
      {shownOrder(moment.id, moment.opts.length).map(i => <Call key={i} moment={shown} i={i} picked={picked} onPick={pick} />)}
    </ul>
    {picked !== null && <AfterPick moment={shown} next={after ? homeworkPath(taskId, after) : null} done={back} />}
  </article>
}

/** TRAK-894: a coach's homework, by its task: the part, the task with its Done, the five moments; or one of them. */
export default function PlayItRightHomework() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { taskId, momentId } = useParams()
  const { played, markPlayed } = usePlayed(user?.id)
  const words = usePlayItRightWords()
  const homework = useHomeworkMoments(user?.id, taskId)
  const tasks = useMyTasks()
  const answer = useAnswerTask()
  const online = useOnline()
  if (!user) return null
  const outline = momentId ? <MomentOutline /> : <PlayItRightHomeworkOutline />
  const task = tasks.data?.find(row => row.task_id === taskId)
  const data = homework.data
  const moment = momentId ? data?.run.find(m => m.id === momentId) : undefined

  let body
  if (homework.isError) body = <LoadError what={t('common:homework')} onRetry={() => void homework.refetch()} retrying={homework.isFetching} />
  else if (homework.isPending || !words.ready) body = outline
  else if (!data || (momentId && !moment)) body = <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p>
  else if (moment) body = <PlayMoment key={moment.id} moment={moment} markPlayed={markPlayed} words={words} taskId={taskId!} run={data.run} />
  else body = <>
    <section aria-labelledby="pir-homework" className={`${CARD} grid gap-3`}>
      <p className="m-0 text-caption text-ink-3">{t('playItRight:homeworkPart', { n: data.part.n })}</p>
      <h2 id="pir-homework" className="m-0 font-kit kit-card leading-none text-ink">{words.part(data.part).name}</h2>
      <p className="m-0 text-body text-ink-2">{words.part(data.part).line}</p>
    </section>
    {/* The task as Home shows it: Done is the player's to press, with Undo until it's due. */}
    {task && <div className={`${CARD_EDGE} overflow-hidden`}>
      <TaskCard task={task} offline={!online} line={false} opens={false}
        onAnswer={undo => answer.mutate({ taskId: task.task_id, undo }, { onError: () => toast(t('common:taskDidntSave')) })} />
    </div>}
    <section aria-labelledby="pir-five" className="grid gap-3">
      <SectionLabel id="pir-five">{t('playItRight:theFive')}</SectionLabel>
      <ol className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
        {data.run.map((m, i) => <li key={m.id}>
          <Link to={homeworkPath(taskId!, m)} className={`flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-raised laptop:px-6 ${focus}`}>
            <span aria-hidden="true" className={`grid size-8 flex-none place-items-center rounded-full text-caption font-medium ${played.has(m.id) ? 'bg-success text-on-brand' : 'bg-raised text-ink-2'}`}>
              {played.has(m.id) ? <Check size={15} /> : i + 1}</span>
            <span className="min-w-0 flex-1 text-body font-medium text-ink">{words.moment(m).title}
              {played.has(m.id) && <span className="sr-only">, {t('playItRight:played')}</span>}</span>
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </Link>
        </li>)}
      </ol>
    </section>
  </>

  return <MobileShell>
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      <DevelopmentTabs active="play-it-right" />
      <Arriving outline={outline} waiting={!words.ready}><div className="grid gap-6 laptop:gap-8">{body}</div></Arriving>
    </div>
  </MobileShell>
}
