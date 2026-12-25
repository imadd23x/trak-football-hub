import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { Arriving } from '@/components/trak/Outline'
import { MomentOutline, PlayItRightHomeworkOutline, PlayItRightOutline } from '@/components/player/PlayerOutlines'
import { PARTS, partById, shownOrder, type Moment } from '@/lib/library/play-it-right'
import { CALLS, PLAY_IT_RIGHT, homeworkPath, nextAfter, partCalls, partOfWeek, planWeek, playMomentPath, runOf, toPlay, useHomeworkMoments,
  usePlayed, weekCalls } from '@/lib/play-it-right-player'
import { useAnswerTask, useMyTasks } from '@/lib/tasks'
import { TaskCard } from '@/components/trak/TaskCard'
import { LoadError } from '@/components/trak/LoadError'
import { useOnline } from '@/lib/online'
import { toast } from 'sonner'
import { useTranslation } from '@/lib/i18n'
import { usePlayItRightWords } from '@/lib/library/play-it-right-words'
import { RowButton } from '@/components/trak/standard'

/* TRAK-776 (Stats and Development 3/6, index TRAK-773; mockup Dsj7R9UmG1NQJPHjk77jdN): Development › Play It Right, the
   player's own practice, any time. This week's part of the code in kit lettering with the code's line for it; a bar per
   moment of the week and "N of M moments this week"; all six parts with "This week" on this week's; the line on who to
   talk to. The moments themselves open in TRAK-777; progress is kept in TRAK-778. Private to the player: nothing here
   reaches a coach (Kostas, 5 Dec). The content is the academy's code (as the coach's Play It Right).
   TRAK-777: Play a moment opens the week's next moment, and a part's row its next. A moment: the strip of captions and
   who says or thinks what, the question, the calls in the old page's fixed shuffle; a pick shows Your call and The best
   call with their feedback, then What the coach saw, Why it matters and the Tip; Next moment through the week (or the
   part), Done at its end. Only "played" is kept, never which call (no scores).
   TRAK-787 (Play It Right in Greek 1/4, index TRAK-786): the content shows in the reader's language where it has it
   (play-it-right-words.ts), part by part; the rest stays English until its step. The page waits for the words, so it
   never shows English first. Ids, order and Next stay the content's own.
   TRAK-894 (B1, mockup 18 Dec): a coach's Play It Right homework, opened from its task: the part, the task with its
   Done (the player presses it; playing the five doesn't), and the five moments the coach's send chose. Each moment
   plays as any other, Next goes through the five in order, and the last ends on Done, back to the homework. */

type Words = ReturnType<typeof usePlayItRightWords>

const card = 'rounded-2xl border border-line bg-surface'
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** This week: the part, its line, the week's bars and count. */
function ThisWeek({ week, played, words }: { week: number; played: ReadonlySet<string>; words: Words }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const part = words.part(partOfWeek(week))
  const calls = weekCalls(week)
  const total = calls.length
  const done = calls.filter(m => played.has(m.id)).length
  return <section aria-labelledby="pir-week" className={`${card} grid gap-4 p-5 laptop:p-6`}>
    <p className="m-0 text-caption text-ink-3">{t('playItRight:thisWeekPart', { n: part.n })}</p>
    <h2 id="pir-week" className="m-0 font-kit kit-card leading-none text-ink">{part.name}</h2>
    <p className="m-0 text-body text-ink-2">{part.line}</p>
    <div className="grid gap-2">
      <div aria-hidden="true" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, i) => <span key={i} data-done={i < done ? '' : undefined}
          className={`h-1.5 rounded-full ${i < done ? 'bg-success' : 'bg-line'}`} />)}
      </div>
      <p className="m-0 text-caption text-ink-3">{t('playItRight:weekCount', { done: Math.min(done, total), total })}</p>
    </div>
    <div><Button onClick={() => navigate(playMomentPath(toPlay(calls, played)))}>{t('playItRight:play')}</Button></div>
    <p className="m-0 text-caption text-ink-3">{t('playItRight:howLong')}</p>
  </section>
}

/** All six parts, any time: the part's number, name, and "This week" or how many moments it has. */
function AllParts({ week, played, words }: { week: number; played: ReadonlySet<string>; words: Words }) {
  const { t } = useTranslation()
  const now = partOfWeek(week)
  return <section aria-labelledby="pir-parts" className="grid gap-3">
    <SectionLabel id="pir-parts">{t('playItRight:allParts')}</SectionLabel>
    <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${card}`}>
      {PARTS.map(p => {
        // This week's part goes on with the week; any other with its own next moment.
        const next = toPlay(p.id === now.id ? weekCalls(week) : partCalls(p), played)
        return <li key={p.id}>
          <Link to={playMomentPath(next)} className={`flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-raised laptop:px-6 ${focus}`}>
            <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-raised text-caption font-medium text-ink-2">{p.n}</span>
            <span className="grid min-w-0 flex-1">
              <span className="text-body font-medium text-ink">{words.part(p).name}</span>
              <span className="text-caption text-ink-3">{p.id === now.id ? t('playItRight:thisWeek') : t('playItRight:moments', { count: partCalls(p).length })}</span>
            </span>
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </Link>
        </li>
      })}
    </ul>
  </section>
}

/** One line of the strip: a caption, or someone saying or thinking something. */
function StripLine({ panel }: { panel: Moment['panels'][number] }) {
  const { t } = useTranslation()
  if ('cap' in panel) return <li className="rounded-2xl bg-raised px-4 py-3 text-body leading-snug text-ink-2">{panel.cap}</li>
  const thinks = 'think' in panel
  return <li className={`rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2.5 text-body leading-snug text-ink ${thinks ? 'border-dashed italic' : ''}`}>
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
  const ring = picked === null ? 'border-line' : best ? 'border-success ring-1 ring-inset ring-success' : i === picked ? 'border-ink-3 ring-1 ring-inset ring-ink-3' : 'border-line'
  return <li>
    <RowButton disabled={picked !== null} onClick={() => onPick(i)} data-best={picked !== null && best ? '' : undefined}
      className={`grid min-h-12 w-full gap-1 rounded-2xl border bg-surface px-4 py-3 text-left text-body leading-snug text-ink enabled:hover:bg-raised ${ring}`}>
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
    <div className={`${card} grid gap-5 p-5 laptop:p-6`}>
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

/** A moment: the strip, the question and the calls; a pick marks it played and shows the rest. In `homework`, Next goes
 *  through its five in order, played before or not, and Back and Done go to the homework. */
function PlayMoment({ moment, week, played, markPlayed, words, homework }: {
  moment: Moment; week: number; played: ReadonlySet<string>; markPlayed: (id: string) => void; words: Words
  homework?: { taskId: string; run: Moment[] }
}) {
  const { t } = useTranslation()
  // What the moment says, in the reader's language; `moment` itself still leads (id, shuffle, Next).
  const shown = words.moment(moment)
  const part = partById(moment.sec)
  const [picked, setPicked] = useState<number | null>(null)
  // Next is fixed when the call is made, so marking this one played doesn't move it.
  const [next, setNext] = useState<string | null>(null)
  const back = homework ? homeworkPath(homework.taskId) : PLAY_IT_RIGHT
  const pick = (i: number) => {
    const after = homework ? homework.run[homework.run.findIndex(m => m.id === moment.id) + 1] ?? null : nextAfter(runOf(moment, week), moment, played)
    setNext(after && (homework ? homeworkPath(homework.taskId, after) : playMomentPath(after)))
    setPicked(i)
    markPlayed(moment.id)
  }
  return <article aria-labelledby="pir-moment" className="grid gap-5">
    <Link to={back} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-body font-medium text-brand ${focus}`}>
      <ChevronLeft size={18} aria-hidden="true" />{homework ? t('common:homework') : t('playItRight:tab')}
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
    {picked !== null && <AfterPick moment={shown} next={next} done={back} />}
  </article>
}

export default function PlayerFramePlayItRight() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { momentId } = useParams()
  const { played, markPlayed } = usePlayed(user?.id)
  const words = usePlayItRightWords()
  if (!user) return null
  const week = planWeek(user.created_at ? new Date(user.created_at) : null)
  const moment = momentId ? CALLS.find(m => m.id === momentId) : undefined
  return <MobileShell>
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      <DevelopmentTabs active="play-it-right" />
      {/* TRAK-990: a moment comes with the app, so it waits for nothing but its words in Greek. A new one starts fresh
          (no call made yet). */}
      {momentId ? !words.ready ? <MomentOutline /> : moment
        ? <PlayMoment key={moment.id} moment={moment} week={week} played={played} markPlayed={markPlayed} words={words} />
        : <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p>
        : <Arriving outline={<PlayItRightOutline />} waiting={!words.ready}>{!words.ready ? <PlayItRightOutline /> : <div className="grid gap-6 laptop:gap-8">
          <ThisWeek week={week} played={played} words={words} />
          <AllParts week={week} played={played} words={words} />
          <p className="m-0 text-caption text-ink-3">{t('playItRight:talk')}</p>
        </div>}</Arriving>}
    </div>
  </MobileShell>
}

/** TRAK-894: a coach's homework, by its task: the part, the task with its Done, the five moments; or one of them. */
export function PlayItRightHomework() {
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
  const week = planWeek(user.created_at ? new Date(user.created_at) : null)
  const task = tasks.data?.find(row => row.task_id === taskId)
  const data = homework.data
  const moment = momentId ? data?.run.find(m => m.id === momentId) : undefined

  let body
  if (homework.isError) body = <LoadError what={t('common:homework')} onRetry={() => void homework.refetch()} retrying={homework.isFetching} />
  else if (homework.isPending || !words.ready) body = outline
  else if (!data || (momentId && !moment)) body = <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p>
  else if (moment) body = <PlayMoment key={moment.id} moment={moment} week={week} played={played} markPlayed={markPlayed} words={words}
    homework={{ taskId: taskId!, run: data.run }} />
  else body = <>
    <section aria-labelledby="pir-homework" className={`${card} grid gap-3 p-5 laptop:p-6`}>
      <p className="m-0 text-caption text-ink-3">{t('playItRight:homeworkPart', { n: data.part.n })}</p>
      <h2 id="pir-homework" className="m-0 font-kit kit-card leading-none text-ink">{words.part(data.part).name}</h2>
      <p className="m-0 text-body text-ink-2">{words.part(data.part).line}</p>
    </section>
    {/* The task as Home shows it: Done is the player's to press, with Undo until it's due. */}
    {task && <div className={`${card} overflow-hidden`}>
      <TaskCard task={task} offline={!online} line={false} opens={false}
        onAnswer={undo => answer.mutate({ taskId: task.task_id, undo }, { onError: () => toast(t('common:taskDidntSave')) })} />
    </div>}
    <section aria-labelledby="pir-five" className="grid gap-3">
      <SectionLabel id="pir-five">{t('playItRight:theFive')}</SectionLabel>
      <ol className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${card}`}>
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
