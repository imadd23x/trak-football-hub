import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { useArrived } from '@/components/trak/Outline'
import { FOCUS, SectionLabel } from '@/components/trak/standard'
import { headLink } from '@/components/player/HomeLook'
import { HOME_PLAY, HOME_PLAY_ART, HOME_PLAY_WORDS, HomePlayOutline } from '@/components/player/PlayerOutlines'
import { BallBar, PixelArt } from '@/components/player/play-it-right/PixelArt'
import { topicDone } from '@/lib/library/curriculum'
import { PLAY_IT_RIGHT, lessonPath, topicPath, unreadOf, usePlayItRight } from '@/lib/play-it-right-player'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-1020 (Play It Right, new look 10/15, index TRAK-1011): this week's next topic on Home, one tap from playing it. The
   week and what's done are Play It Right's own (usePlayItRight), so the two never disagree. `picture`: without its art, under homework
   that has a picture already (TRAK-1087). Its content is large, so
   nothing here is asked for until the rest of Home shows: until then, a space of the same height. */
export function HomePlayItRight({ picture = true }: { picture?: boolean }) {
  const { t } = useTranslation()
  const arrived = useArrived()
  return <section data-home-play="" aria-labelledby="home-play" className="arc grid gap-3">
    <SectionLabel id="home-play" action={<Link to={PLAY_IT_RIGHT} className={headLink}>{t('playItRight:allTopics')}</Link>}>{t('playItRight:tab')}</SectionLabel>
    {arrived ? <NextTopic picture={picture} /> : <HomePlayOutline picture={picture} />}
  </section>
}

/** The next topic: its art (to its page), how far the week is, its name, the ball bar and Play. The week finished, the cheer. */
function NextTopic({ picture }: { picture: boolean }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { curriculum, player, played, week, saved } = usePlayItRight(user)
  const unread = unreadOf(curriculum, player, saved)
  if (unread) return <LoadError what={t('playItRight:tab')} onRetry={() => void unread.refetch()} retrying={unread.isFetching} />
  if (!week) return <HomePlayOutline picture={picture} />
  const next = week.find(topic => !topicDone(topic, played))
  const count = { n: week.filter(topic => topicDone(topic, played)).length, total: week.length }
  const art = <PixelArt move={next?.id ?? 'cheer'} label={next ? t('playItRight:artOf', { name: next.name }) : t('playItRight:artCheer')} className="absolute inset-0 h-full" />
  return <div className={cn(HOME_PLAY, !picture && 'laptop:grid-cols-1')}>
    {picture && (next ? <Link to={topicPath(next.id)} aria-label={next.name} className={`${HOME_PLAY_ART} ${FOCUS} focus-visible:ring-inset`}>{art}</Link>
      : <div className={HOME_PLAY_ART}>{art}</div>)}
    <div className={HOME_PLAY_WORDS}>
      <div className="grid gap-1">
        {next && <p className="m-0 text-caption text-ink-3">{t('playItRight:weekSoFar', count)}</p>}
        <SectionLabel as="h3">{next?.name ?? t('playItRight:allDone', count)}</SectionLabel>
      </div>
      <BallBar at={count.n} of={count.total} label={t('playItRight:topicsThisWeek')} text={t('playItRight:ofTotal', count)} />
      {next ? <Button className="justify-self-start" aria-label={`${t('playItRight:playTopic')}: ${next.name}`} onClick={() => navigate(lessonPath(next.id))}>{t('playItRight:playTopic')}</Button>
        : <Button className="justify-self-start" variant="secondary" onClick={() => navigate(PLAY_IT_RIGHT)}>{t('playItRight:openPitch')}</Button>}
    </div>
  </div>
}
