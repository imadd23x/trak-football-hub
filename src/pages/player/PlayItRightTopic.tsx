import { useEffect, useRef } from 'react'
import { Link, useLocation, useMatch, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { Button } from '@/components/arc/button/button'
import { Arriving } from '@/components/trak/Outline'
import { LessonOutline, TopicOutline } from '@/components/player/PlayerOutlines'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { Lesson } from '@/components/player/play-it-right/Lesson'
import { LessonBody, LessonScreen, LessonTop } from '@/components/player/play-it-right/LessonScreen'
import { PixelArt } from '@/components/player/play-it-right/PixelArt'
import { WhoToCall } from '@/components/player/play-it-right/WhoToCall'
import { ART, NEVER_SAVED, ROUND_TITLE } from '@/components/player/play-it-right/round'
import { useHelpContacts, type HelpContacts } from '@/lib/help-contacts'
import { historyIndex } from '@/lib/history-index'
import { topicById, type Topic } from '@/lib/library/curriculum'
import { LESSON, PLAY_IT_RIGHT, lessonPath, topicPath, useCurriculum, usePlayed } from '@/lib/play-it-right-player'
import { useTranslation } from '@/lib/i18n'

/* TRAK-998 (Play It Right, new content 3/12, index TRAK-995; look: play-it-right-rounds.html there): one topic, from
   start to end. This page says what it's about; the rounds come one at a time under a bar of how far they are; the end
   says the idea again. A finished round is saved by its id, once; no answer and no time. Coming back opens the first
   round not played yet. A safety topic says who to call on each of its screens (TRAK-1001). Private to the player.
   Nothing links here until TRAK-1002. TRAK-1013: the pixel player, the ball rolling to the goal, the cheer.
   TRAK-1016: the rounds and the end are the lesson, over the whole screen, at an address of its own under this one's. */

const NAV = `inline-flex min-h-11 items-center gap-1 rounded-md text-body font-medium text-brand
  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`

/** What the topic is about, and Start. `playing`: its lesson is open over it, so the pixel player rests. */
function TopicStart({ topic, contacts, playing }: { topic: Topic; contacts: HelpContacts; playing: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <article aria-labelledby="topic-title" className="grid w-full max-w-[640px] gap-5">
    <Link to={PLAY_IT_RIGHT} className={`${NAV} justify-self-start`}><ChevronLeft size={18} aria-hidden="true" />{t('playItRight:tab')}</Link>
    {playing ? <div className={ART} /> : <PixelArt move={topic.id} label={t('playItRight:artOf', { name: topic.name })} className={ART} />}
    <h2 id="topic-title" className={ROUND_TITLE}>{topic.name}</h2>
    <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
    <p className="m-0 text-body leading-snug text-ink-2">{topic.why}</p>
    <div><Button onClick={() => navigate(lessonPath(topic.id))}>{t('playItRight:start')}</Button></div>
    {topic.alwaysOpen && <WhoToCall contacts={contacts} askForHelp={topic.id === NEVER_SAVED} />}
  </article>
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
  const leave = useLeave(topicId)
  const contacts = useHelpContacts(user?.id)
  const curriculum = useCurriculum()
  // Nothing of Ask for help is ever saved, not even that it was opened, and what was played is never asked for.
  const saves = topicId !== NEVER_SAVED
  const { played, markPlayed, ready } = usePlayed(saves ? user?.id : undefined)
  if (!user) return null
  const topic = curriculum.data && topicById(curriculum.data, topicId)

  const missing = curriculum.isError ? <LoadError what={t('playItRight:topic')} onRetry={() => void curriculum.refetch()} retrying={curriculum.isFetching} />
    : curriculum.data && !topic ? <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p> : null

  return <>
    <MobileShell>
      <div className="arc grid gap-6 pb-4 laptop:gap-8">
        <DevelopmentTabs active="play-it-right" />
        <Arriving outline={<TopicOutline />}>
          {missing ?? (topic ? <TopicStart topic={topic} contacts={contacts} playing={playing} /> : <TopicOutline />)}
        </Arriving>
      </div>
    </MobileShell>
    <LessonScreen open={playing} title={topic?.name ?? t('playItRight:tab')} onLeave={leave}>
      {topic && (ready || !saves)
        ? <Lesson key={topic.id} topic={topic} tacticalNote={curriculum.data!.tacticalNote} contacts={contacts} played={played} markPlayed={markPlayed} onLeave={leave} />
        : <>
          <LessonTop name={topic?.name} onLeave={leave} />
          {missing ? <LessonBody>{missing}</LessonBody> : <LessonOutline />}
        </>}
    </LessonScreen>
  </>
}
