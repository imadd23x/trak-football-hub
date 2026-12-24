import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { Button } from '@/components/arc/button/button'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { WhoToCall } from '@/components/player/play-it-right/WhoToCall'
import { ROUND_TITLE, playableRounds } from '@/components/player/play-it-right/round'
import { PlayRound } from '@/components/player/play-it-right/rounds'
import { useHelpContacts, type HelpContacts } from '@/lib/help-contacts'
import { topicById, type Topic } from '@/lib/library/curriculum'
import { minuteStarted } from '@/lib/play-it-right-best'
import { PLAY_IT_RIGHT, useCurriculum, usePlayed } from '@/lib/play-it-right-player'
import { useTranslation } from '@/lib/i18n'
import { TextButton } from '@/components/trak/standard'

/* TRAK-998 (Play It Right, new content 3/12, index TRAK-995; look: play-it-right-rounds.html there): one topic, from
   start to end. Start says what it's about; the rounds come one at a time under a bar of how far they are; the end says
   the idea again. A finished round is saved by its id, once; no answer and no time. Coming back opens the first round
   not played yet. A safety topic says who to call on each of its screens (TRAK-1001). Private to the player. Nothing links here until TRAK-1002. */

/** Ask for help: nothing of it is ever saved, not even that it was opened, and what was played is never asked for. */
const NEVER_SAVED = 'att17'
const NOTHING: ReadonlySet<string> = new Set()

const NAV = `inline-flex min-h-11 items-center gap-1 rounded-md text-body font-medium text-brand
  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`

/** How far they are: a piece per round, with "Round 2 of 5" for a screen reader. */
function HowFar({ at, total, name }: { at: number; total: number; name: string }) {
  const { t } = useTranslation()
  return <div role="progressbar" aria-label={name} aria-valuemin={1} aria-valuemax={total} aria-valuenow={at + 1}
    aria-valuetext={t('playItRight:roundOf', { n: at + 1, total })} className="flex gap-1">
    {Array.from({ length: total }, (_, i) =>
      <span key={i} className={`h-1.5 flex-1 rounded-full ${i < at ? 'bg-success' : i === at ? 'bg-ink' : 'bg-line'}`} />)}
  </div>
}

interface TopicProps { topic: Topic; tacticalNote: string; contacts: HelpContacts }

function PlayTopic({ topic, tacticalNote, contacts, played, markPlayed }: TopicProps & {
  played: ReadonlySet<string>; markPlayed?: (id: string) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const rounds = playableRounds(topic)
  // -1 is the start and rounds.length the end. Chosen once, so saving a round doesn't move them on.
  // A minute they are counting in comes first (TRAK-1000).
  const [at, setAt] = useState(() => {
    const counting = rounds.findIndex(r => minuteStarted(r.id) !== null)
    if (counting >= 0) return counting
    return rounds.some(r => played.has(r.id)) ? rounds.findIndex(r => !played.has(r.id)) : -1
  })
  const article = useRef<HTMLElement>(null)
  const opened = useRef(at)
  useEffect(() => {
    if (opened.current === at) return
    opened.current = at
    window.scrollTo({ top: 0 })
    article.current?.querySelector<HTMLElement>('#round-title')?.focus({ preventScroll: true })
  }, [at])
  const round = rounds[at]

  return <article ref={article} aria-labelledby="round-title" className="grid w-full max-w-[640px] gap-5">
    {round ? <>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-4">
          <TextButton onClick={() => setAt(at - 1)} className="inline-flex min-h-11 items-center gap-1 text-body"><ChevronLeft size={18} aria-hidden="true" />{t('common:back')}</TextButton>
          <span className="text-meta text-ink-3">{topic.name}</span>
        </div>
        <HowFar at={at} total={rounds.length} name={topic.name} />
      </div>
      <Reveal key={round.id} className="grid gap-5">
        <PlayRound round={round} topic={topic} tacticalNote={tacticalNote} onNext={() => setAt(at + 1)}
          onFinish={() => markPlayed?.(round.id)} />
      </Reveal>
    </> : <>
      <Link to={PLAY_IT_RIGHT} className={`${NAV} justify-self-start`}><ChevronLeft size={18} aria-hidden="true" />{t('playItRight:tab')}</Link>
      {at < 0 ? <Reveal key="start" className="grid gap-5">
        <h2 id="round-title" tabIndex={-1} className={ROUND_TITLE}>{topic.name}</h2>
        <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
        <p className="m-0 text-body leading-snug text-ink-2">{topic.why}</p>
        <div><Button onClick={() => setAt(0)}>{t('playItRight:start')}</Button></div>
      </Reveal> : <Reveal key="end" className="grid gap-5">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-success text-on-brand"><Check size={24} /></span>
        <h2 id="round-title" tabIndex={-1} className={ROUND_TITLE}>{t('playItRight:done')}</h2>
        <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
        <div><Button onClick={() => navigate(PLAY_IT_RIGHT)}>{t('playItRight:done')}</Button></div>
      </Reveal>}
    </>}
    {topic.alwaysOpen && <WhoToCall contacts={contacts} askForHelp={topic.id === NEVER_SAVED} />}
  </article>
}

const Loading = () => {
  const { t } = useTranslation()
  return <div className="max-w-[640px] pt-11"><Skeleton lines={4} label={t('common:loading')} /></div>
}

/** Every topic but Ask for help: opens where they left off, and saves each round played. */
function SavedTopic({ userId, ...props }: TopicProps & { userId: string }) {
  const { played, markPlayed, ready } = usePlayed(userId)
  return ready ? <PlayTopic {...props} played={played} markPlayed={markPlayed} /> : <Loading />
}

export default function PlayItRightTopic() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { topicId } = useParams()
  const contacts = useHelpContacts(user?.id)
  const curriculum = useCurriculum()
  if (!user) return null
  const topic = curriculum.data && topicById(curriculum.data, topicId)

  let body
  if (curriculum.isError) body = <LoadError what={t('playItRight:topic')} onRetry={() => void curriculum.refetch()} retrying={curriculum.isFetching} />
  else if (!curriculum.data) body = <Loading />
  else if (!topic) body = <p className="m-0 text-body text-ink-2">{t('playItRight:notFound')}</p>
  else {
    const props = { topic, tacticalNote: curriculum.data.tacticalNote, contacts }
    body = topic.id === NEVER_SAVED ? <PlayTopic key={topic.id} {...props} played={NOTHING} /> : <SavedTopic key={topic.id} {...props} userId={user.id} />
  }

  return <MobileShell>
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      <DevelopmentTabs active="play-it-right" />
      {body}
    </div>
  </MobileShell>
}
