import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Navigate, useLocation, useMatch, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { Button } from '@/components/arc/button/button'
import { Arriving } from '@/components/trak/Outline'
import { useFrameTrail } from '@/components/trak/FamilyFrame'
import { CARD, CARD_EDGE, SectionLabel, StatusPill } from '@/components/trak/standard'
import { LessonOutline, TOPIC_ART, TOPIC_CARD, TopicOutline } from '@/components/player/PlayerOutlines'
import { BestCard } from '@/components/player/play-it-right/BeatYourBest'
import { Lesson } from '@/components/player/play-it-right/Lesson'
import { LessonBody, LessonScreen, LessonTop } from '@/components/player/play-it-right/LessonScreen'
import { PixelArt } from '@/components/player/play-it-right/PixelArt'
import { WhoToCall } from '@/components/player/play-it-right/WhoToCall'
import { Care } from '@/components/player/play-it-right/parts'
import { NEVER_SAVED, ROUND_TITLE } from '@/components/player/play-it-right/round'
import { useHelpContacts, type HelpContacts } from '@/lib/help-contacts'
import { historyIndex } from '@/lib/history-index'
import { AREA_BAND, bestRound, maySee, topicById, topicDone, whyBeyondIdea, type Topic } from '@/lib/library/curriculum'
import { stationOf } from '@/lib/library/play-it-right-stations'
import { LESSON, PLAY_IT_RIGHT, PRACTICE, ageOf, lessonPath, topicPath, unreadOf, usePlayItRight, useTopicHomework, type TopicHomework } from '@/lib/play-it-right-player'
import { AREA_WORD } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'
import { dueLabel, fromCoach, useAnswerTask } from '@/lib/tasks'
import { listLine } from '@/lib/list-line'

/* TRAK-1017 (Play It Right, new look 6/15, index TRAK-1011): a topic's own page, before it's played: its art, its area, its
   name, the idea, why it matters, and Play; then what good looks like and what to be careful of. Finished, it says Done
   and Play again. A topic this player may not see (their age, or Goalkeeping for an outfield player), and one that isn't
   there, open Play It Right instead. A safety topic says who to call here too (TRAK-1001).
   TRAK-998: a finished round is saved by its id, once; no answer and no time. Private to the player.
   TRAK-1016: the rounds and the end are the lesson, over the whole screen, at an address of its own under this one's.
   TRAK-1003: a topic a coach sent says who from, when it's due and the coach's line; playing it to its end, on this visit,
   answers the homework (one played before it was sent is played again). */

/** Someone nothing is known about: what they may see, everyone may. */
const ANYONE = { age: null, position: null }

/** The topic and Play. `playing`: its lesson is open over the page, so the pixel player rests. `sent`: homework from a coach. */
function TopicCard({ topic, done, playing, sent }: { topic: Topic; done: boolean; playing: boolean; sent?: TopicHomework }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const why = whyBeyondIdea(topic)
  return <article aria-labelledby="topic-title" className={`${CARD_EDGE} ${TOPIC_CARD}`}>
    <div className={`relative ${TOPIC_ART}`}>
      {!playing && <PixelArt move={topic.id} label={t('playItRight:artOf', { name: topic.name })} className="absolute inset-0 h-full" />}
    </div>
    <div className="grid content-center gap-4 p-5 laptop:p-6">
      <div className="grid gap-2">
        <p className="m-0 flex min-h-[22px] items-center gap-2 text-caption text-ink-3">{t(AREA_WORD[AREA_BAND[topic.area]])}
          {done && <StatusPill tone="done" size="sm">{t('playItRight:done')}</StatusPill>}</p>
        <h2 id="topic-title" className={ROUND_TITLE}>{topic.name}</h2>
      </div>
      <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
      {why && <p className="m-0 text-body leading-snug text-ink-2">{why}</p>}
      {sent && <p className="m-0 grid gap-1 rounded-xl bg-raised px-3.5 py-3 text-caption text-ink-2">
        {listLine([fromCoach(sent.task.coach_name), sent.task.due_at && dueLabel(sent.task.due_at, sent.task.time_zone)])}
        {sent.why && <b className="text-body font-medium text-ink">{sent.why}</b>}
      </p>}
      <Button size="lg" className="w-full laptop:w-fit laptop:min-w-40" onClick={() => navigate(lessonPath(topic.id))}>
        {t(done ? 'playItRight:playAgain' : 'playItRight:playTopic')}</Button>
    </div>
  </article>
}

function TopicPage({ topic, contacts, done, playing, sent }: { topic: Topic; contacts: HelpContacts; done: boolean; playing: boolean; sent?: TopicHomework }) {
  const { t } = useTranslation()
  return <div className="grid gap-6">
    <TopicCard topic={topic} done={done} playing={playing} sent={sent} />
    {topic.alwaysOpen && <WhoToCall section contacts={contacts} askForHelp={topic.id === NEVER_SAVED} />}
    <section aria-labelledby="topic-good" className="grid gap-3">
      <SectionLabel id="topic-good">{t('playItRight:goodLooksLike')}</SectionLabel>
      <ul className={`${CARD} m-0 grid list-none gap-3`}>
        {topic.good.map(point => <li key={point} className="flex gap-3 text-body leading-snug text-ink">
          <Check size={18} aria-hidden="true" className="mt-0.5 flex-none text-success" /><span>{point[0].toUpperCase() + point.slice(1)}</span>
        </li>)}
      </ul>
    </section>
    <Care topic={topic} />
    <BestCard topic={topic} />
  </div>
}

/** Out of the lesson, to where the player came from; to the topic's page when the lesson was the first thing opened. */
function useLeave(topicId = '') {
  const navigate = useNavigate()
  const { key } = useLocation()
  // Going back takes a moment: a second press in it would go back twice.
  const left = useRef(false)
  useEffect(() => { left.current = false }, [key])
  return () => {
    if (left.current) return
    left.current = true
    if (historyIndex()) navigate(-1)
    else navigate(topicPath(topicId), { replace: true })
  }
}

export default function PlayItRightTopic() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { topicId } = useParams()
  const playing = !!useMatch(LESSON)
  // TRAK-1019: only its practice, to beat their best.
  const [params] = useSearchParams()
  const leave = useLeave(topicId)
  const contacts = useHelpContacts(user?.id)
  // Nothing of Ask for help is ever saved, not even that it was opened, and what was played is never asked for.
  const saves = topicId !== NEVER_SAVED
  const { curriculum, player, played, markPlayed, ready, week } = usePlayItRight(saves ? user : null)
  const topic = curriculum.data && topicById(curriculum.data, topicId)
  const sent = useTopicHomework(saves ? user?.id : undefined).filter(h => h.topic === topicId)
  const answer = useAnswerTask()
  const handIn = () => sent.forEach(h => answer.mutate({ taskId: h.task.task_id, undo: false }, { onError: () => toast(t('common:taskDidntSave')) }))
  // A topic for everyone opens without knowing who they are; undefined while that's not known and it matters.
  const open = topic && (maySee(topic, ANYONE) || (player.data && maySee(topic, ageOf(player.data))))
  // What they played decides Play or Play again, so nothing says one and then the other.
  const known = open && (ready || !saves)
  // Back to its own station on the pitch.
  useFrameTrail(open ? topic.name : '', open ? `${PLAY_IT_RIGHT}?area=${topic.area}&station=${stationOf(topic)}` : PLAY_IT_RIGHT, t('playItRight:tab'))
  if (!user) return null
  if (curriculum.data && (!topic || open === false)) return <Navigate to={PLAY_IT_RIGHT} replace />

  const unread = open ? undefined : unreadOf(curriculum.data ? player : curriculum)
  const missing = unread && <LoadError what={t('playItRight:topic')} onRetry={() => void unread.refetch()} retrying={unread.isFetching} />

  return <>
    <MobileShell>
      <div className="arc pb-4 laptop:pt-6">
        <Arriving outline={<TopicOutline topic={topic} />}>
          {missing ?? (topic && known ? <TopicPage topic={topic} contacts={contacts} done={topicDone(topic, played)} playing={playing} sent={sent[0]} /> : <TopicOutline topic={topic} />)}
        </Arriving>
      </div>
    </MobileShell>
    <LessonScreen open={playing} title={open ? topic.name : t('playItRight:tab')} onLeave={leave}>
      {topic && known
        ? <Lesson key={topic.id} topic={topic} practice={params.has(PRACTICE) ? bestRound(topic) : undefined} tacticalNote={curriculum.data!.tacticalNote} contacts={contacts} played={played} week={week} markPlayed={markPlayed} onLeave={leave} onEnd={handIn} />
        : <>
          <LessonTop name={open ? topic.name : undefined} onLeave={leave} />
          {missing ? <LessonBody>{missing}</LessonBody> : <LessonOutline />}
        </>}
    </LessonScreen>
  </>
}
