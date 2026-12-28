import { useRef, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Arriving } from '@/components/trak/Outline'
import { LoadError } from '@/components/trak/LoadError'
import { CARD_EDGE, FOCUS, SectionLabel } from '@/components/trak/standard'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { PITCH_CARD, PlayItRightOutline, TOPIC_ART, TOPIC_CARD } from '@/components/player/PlayerOutlines'
import { BestTiles } from '@/components/player/play-it-right/BeatYourBest'
import { BallBar, PixelArt } from '@/components/player/play-it-right/PixelArt'
import { StationPitch } from '@/components/player/play-it-right/StationPitch'
import { NEVER_SAVED, ROUND_TITLE } from '@/components/player/play-it-right/round'
import { AREA_BAND, maySee, topicById, topicDone, type AreaId, type Curriculum, type Topic } from '@/lib/library/curriculum'
import { STATIONS } from '@/lib/library/play-it-right-stations'
import { PLAY_IT_RIGHT, ageOf, lessonPath, topicPath, unreadOf, usePlayItRight, useTopicHomework, type TopicHomework, type TopicPlayer } from '@/lib/play-it-right-player'
import { AREA_WORD } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'
import { fromCoach } from '@/lib/tasks'
import { TopicHomeworkRow } from '@/components/trak/TaskCard'
import { cn } from '@/lib/utils'

/* TRAK-1002 (Play It Right, new look 7/15, index TRAK-1011): Development › Play It Right on the new topics, for every
   player. This week: the next topic's art, how far they are on the ball bar, and the week's topics, the next one with
   Play. All topics: an area at a time, its stations on a pitch (TRAK-1018). Beat your best: the practices with a number (TRAK-1019). When you need it: the safety topics, always
   there, even when the player's own data can't be read. A topic is done when all its rounds but the practice are played.
   Private to the player: nothing here reaches a coach (Kostas, 5 Dec).
   TRAK-1003: first, the topics a coach sent that wait for them, under From Coach, as on Home. */

type Played = ReadonlySet<string>
const AREAS = Object.keys(STATIONS) as AreaId[]

/** A topic's row: ticked when it's done, its name over `line`, leading to its page. `end` takes the arrow's place. */
function TopicRow({ topic, done, next = false, line, end }: { topic: Topic; done: boolean; next?: boolean; line: string; end?: ReactNode }) {
  const { t } = useTranslation()
  return <li className="flex items-center gap-3 px-5 laptop:px-6">
    <Link to={topicPath(topic.id)} className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg py-2.5 underline-offset-4 hover:underline ${FOCUS}`}>
      <span aria-hidden="true" className={cn('grid size-6 flex-none place-items-center rounded-full border-2',
        done ? 'border-success bg-success text-on-brand' : next ? 'border-you' : 'border-line')}>{done && <Check size={14} />}</span>
      <span className="grid min-w-0 flex-1">
        <span className="text-body font-medium text-ink">{topic.name}</span>
        <span className="text-caption text-ink-3">{line}</span>
        {done && <span className="sr-only">{t('playItRight:done')}</span>}
      </span>
      {!end && <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />}
    </Link>
    {end}
  </li>
}

/** The topics a coach sent, not played to their end yet. */
function FromCoach({ sent, topics }: { sent: TopicHomework[]; topics: Curriculum }) {
  const { t } = useTranslation()
  const rows = sent.flatMap(h => { const topic = topicById(topics, h.topic); return topic ? [{ ...h, topic }] : [] })
  if (!rows.length) return null
  const names = [...new Set(rows.map(h => h.task.coach_name?.trim()).filter(Boolean))]
  return <section aria-labelledby="pir-from-coach" className="grid gap-3">
    <SectionLabel id="pir-from-coach">{names.length > 1 ? t('common:fromYourCoaches') : fromCoach(names[0])}</SectionLabel>
    <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
      {rows.map(h => <li key={h.task.task_id}><TopicHomeworkRow task={h.task} topic={h.topic} why={h.why} line={false} /></li>)}
    </ul>
  </section>
}

function ThisWeek({ week, played }: { week: Topic[]; played: Played }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const next = week.find(topic => !topicDone(topic, played))
  const count = { n: week.filter(topic => topicDone(topic, played)).length, total: week.length }
  return <section aria-labelledby="pir-week" className={`${CARD_EDGE} ${TOPIC_CARD}`}>
    <div className={`relative ${TOPIC_ART}`}>
      <PixelArt move={next?.id ?? 'cheer'} label={next ? t('playItRight:artOf', { name: next.name }) : t('playItRight:artCheer')} className="absolute inset-0 h-full" />
    </div>
    <div className="grid min-w-0 content-center gap-4 pb-2 pt-5 laptop:py-6">
      <div className="flex items-end justify-between gap-3 px-5 laptop:px-6">
        <h2 id="pir-week" className={ROUND_TITLE}>{t('playItRight:thisWeek')}</h2>
        <span className="flex-none text-caption text-ink-3">{t('playItRight:ofTotal', count)}</span>
      </div>
      <div className="px-5 laptop:px-6"><BallBar at={count.n} of={count.total} label={t('playItRight:topicsThisWeek')} text={t('playItRight:ofTotal', count)} /></div>
      <ul className="m-0 list-none divide-y divide-line p-0">
        {week.map(topic => <TopicRow key={topic.id} topic={topic} done={topicDone(topic, played)} next={topic === next} line={t(AREA_WORD[AREA_BAND[topic.area]])}
          end={topic === next && <Button size="sm" aria-label={`${t('playItRight:playTopic')}: ${topic.name}`} onClick={() => navigate(lessonPath(topic.id))}>{t('playItRight:playTopic')}</Button>} />)}
      </ul>
    </div>
  </section>
}

/** Down the pitch row by row, then left to right, as the eye goes: Tab goes the same way. */
const reading = (a: { at: readonly [number, number] }, b: { at: readonly [number, number] }) =>
  Math.round(a.at[1] / 10) - Math.round(b.at[1] / 10) || a.at[0] - b.at[0]

/** TRAK-1018: every topic this player may see, an area at a time: its stations on a pitch, and the chosen one's topics
 *  beside it on a laptop, under it on a phone. It opens on the address's station, else on the one with this week's
 *  `next` topic, else on the first not finished. A station with nothing for this player isn't there. */
function AllTopics({ topics, player, played, next }: { topics: Curriculum; player: TopicPlayer; played: Played; next?: Topic }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const area = AREAS.find(a => a === params.get('area')) ?? next?.area ?? 'tec'
  const me = ageOf(player)
  const stations = [...STATIONS[area]].sort(reading).map(station => {
    const open = station.topics.map(id => topicById(topics, id)!).filter(topic => maySee(topic, me))
    const counted = open.filter(topic => !topic.alwaysOpen)
    return { station, topics: open, done: counted.filter(topic => topicDone(topic, played)).length, of: counted.length }
  }).filter(s => s.topics.length > 0)
  const now = stations.find(s => next && s.topics.includes(next))
  const panel = useRef<HTMLElement>(null)
  // Under the pitch on a phone the station's topics can be off the screen, and the tap would seem to do nothing.
  const choose = (station: string) => {
    setParams({ area, station }, { replace: true })
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }
  const shown = stations.find(s => s.station.id === params.get('station')) ?? now ?? stations.find(s => s.done < s.of) ?? stations[0]
  return <section aria-labelledby="pir-all" className="grid gap-3">
    <SectionLabel id="pir-all">{t('playItRight:allTopics')}</SectionLabel>
    <SegmentedControl className="justify-self-start" label={t('playItRight:area')} value={area} onValueChange={to => setParams({ area: to }, { replace: true })}
      options={AREAS.map(a => ({ value: a, label: t(AREA_WORD[AREA_BAND[a]]) }))} />
    <div className={`${CARD_EDGE} ${PITCH_CARD}`}>
      <StationPitch label={t('playItRight:stationsOf', { area: t(AREA_WORD[AREA_BAND[area]]) })} stations={stations} chosen={shown.station.id}
        now={now?.station.id} panel="pir-station" onChoose={choose} />
      <section ref={panel} id="pir-station" aria-labelledby="pir-station-name" className="scroll-mb-28 self-start pb-2 pt-5 laptop:scroll-mb-0 laptop:pt-6">
        <div className="px-5 pb-1 laptop:px-6"><SectionLabel as="h3" id="pir-station-name">{t(`playItRight:station.${shown.station.id}`)}</SectionLabel></div>
        <ul className="m-0 list-none divide-y divide-line p-0">
          {shown.topics.map(topic => <TopicRow key={topic.id} topic={topic} done={topicDone(topic, played)} line={topic.idea} />)}
        </ul>
      </section>
    </div>
  </section>
}

/** The safety topics, Ask for help first. They are never in a week and never ticked here. */
function WhenYouNeedIt({ topics }: { topics: Curriculum }) {
  const { t } = useTranslation()
  const safety = topics.topics.filter(topic => topic.alwaysOpen).sort((a, b) => Number(b.id === NEVER_SAVED) - Number(a.id === NEVER_SAVED))
  return <section aria-labelledby="pir-need" className="grid gap-3">
    <SectionLabel id="pir-need">{t('playItRight:whenYouNeedIt')}</SectionLabel>
    <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
      {safety.map(topic => <li key={topic.id}>
        <Link to={topicPath(topic.id)} className={`flex min-h-14 items-center gap-3 px-5 py-3.5 text-body font-medium text-ink hover:bg-raised laptop:px-6 ${FOCUS}`}>
          <span className="min-w-0 flex-1">{topic.name}</span>
          <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
        </Link>
      </li>)}
    </ul>
  </section>
}

export default function PlayItRight() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { momentId } = useParams()
  const { curriculum, player, played, week, saved } = usePlayItRight(user)
  const sent = useTopicHomework(user?.id)
  const unread = unreadOf(curriculum, player, saved)
  if (!user) return null
  // An old moment's address, saved or shared before the new topics.
  if (momentId) return <Navigate to={PLAY_IT_RIGHT} replace />
  return <MobileShell>
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      <DevelopmentTabs active="play-it-right" />
      <Arriving outline={<PlayItRightOutline />}>{!unread && !week ? <PlayItRightOutline /> : <div className="grid gap-6 laptop:gap-8">
        {unread ? <LoadError what={t('playItRight:tab')} onRetry={() => void unread.refetch()} retrying={unread.isFetching} /> : <>
          <FromCoach sent={sent} topics={curriculum.data!} />
          <ThisWeek week={week!} played={played} />
          <AllTopics topics={curriculum.data!} player={player.data!} played={played} next={week!.find(topic => !topicDone(topic, played))} />
          <BestTiles topics={curriculum.data!} player={player.data!} />
        </>}
        {curriculum.data && <WhenYouNeedIt topics={curriculum.data} />}
      </div>}</Arriving>
    </div>
  </MobileShell>
}
