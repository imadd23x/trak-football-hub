import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Button } from '@/components/arc/button/button'
import type { HelpContacts } from '@/lib/help-contacts'
import { topicDone, type Round, type Topic } from '@/lib/library/curriculum'
import { minuteStarted } from '@/lib/play-it-right-best'
import { useTranslation } from '@/lib/i18n'
import { useLessonBadges } from '@/components/player/Badges'
import { Foot, LessonBar, LessonBody, LessonTop } from './LessonScreen'
import { BallBar, PixelArt } from './PixelArt'
import { Reveal } from './Reveal'
import { WhoToCall } from './WhoToCall'
import { PlayRound } from './rounds'
import { ART, NEVER_SAVED, ROUND_TITLE, playableRounds, toTitle } from './round'

/** How long the last round stays while the ball rolls into the goal (pixel-art.ts: it is in after one second). */
const GOAL = 1100
const SCREEN = 'flex min-h-0 flex-1 flex-col'

/** TRAK-1016: a topic's rounds, one at a time over the whole screen, then the end. It opens on the first round not
 *  played yet, or the first one when the topic is done (Play again); a minute they are counting in comes before both (TRAK-1000).
 *  `practice` (TRAK-1019): only the practice with a number to beat. Its number says it all, so there is an end only when it won a badge.
 *  TRAK-1003: `onEnd` when the topic's last round is finished, before the ball rolls in, so leaving then still counts. A practice alone is not the topic. */
export function Lesson({ topic, practice, tacticalNote, contacts, played, week = [], markPlayed, onLeave, onEnd }: {
  topic: Topic; practice?: Round; tacticalNote: string; contacts: HelpContacts; played: ReadonlySet<string>; week?: Topic[]; markPlayed: (id: string) => void; onLeave: () => void
  onEnd?: () => void
}) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const rounds = practice ? [practice] : playableRounds(topic)
  // rounds.length is the end. Chosen once, so saving a round doesn't move them on.
  const [at, setAt] = useState(() => {
    const counting = rounds.findIndex(r => minuteStarted(r.id) !== null)
    return counting >= 0 ? counting : practice || topicDone(topic, played) ? 0 : rounds.findIndex(r => !played.has(r.id))
  })
  const [scoring, setScoring] = useState(false)
  // TRAK-1002: when this lesson finishes a topic of their week, its end shows the week's bar moving on.
  const [had] = useState(played)
  const [was, n] = [had, played].map(plays => week.filter(t => topicDone(t, plays)).length)
  // A safety topic counts for no badge, and nothing of Ask for help is asked for.
  const badges = useLessonBadges(!topic.alwaysOpen)
  // Each screen is a new one: its name has the focus.
  useEffect(toTitle, [at])
  useEffect(() => {
    if (!scoring) return
    const goal = setTimeout(() => { setAt(rounds.length); setScoring(false) }, GOAL)
    return () => clearTimeout(goal)
  }, [scoring, rounds.length])
  // The new best is saved as its number shows, so the badge is known by the end; one that comes later waits on Home.
  // Chosen once: a badge that comes as they leave shows no end for a blink.
  const [over, setOver] = useState(false)
  if (practice && at === rounds.length && !badges && !over) setOver(true)
  useEffect(() => { if (over) onLeave() }, [over, onLeave])
  const next = () => {
    if (scoring || at === rounds.length) return
    if (!practice && at + 1 === rounds.length) onEnd?.()
    if (at + 1 === rounds.length && !reduced) setScoring(true)
    else setAt(at + 1)
  }
  // Over, the practice stays in view until its page is back.
  const round = rounds[over ? 0 : at]
  const call = topic.alwaysOpen && <WhoToCall contacts={contacts} askForHelp={topic.id === NEVER_SAVED} />

  if (!round) return <article aria-labelledby="round-title" className={SCREEN}>
    <LessonBody middle>
      <Reveal className="grid gap-5">
        <PixelArt move="cheer" label={t('playItRight:artCheer')} className={ART} />
        <h2 id="round-title" tabIndex={-1} className={ROUND_TITLE}>{t(n > was && n === week.length ? 'playItRight:fullWeek' : 'playItRight:done')}</h2>
        <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
        {n > was && <div className="grid gap-2">
          <BallBar from={was} at={n} of={week.length} label={t('playItRight:topicsThisWeek')} text={t('playItRight:ofTotal', { n, total: week.length })} />
          <p className="m-0 text-caption text-ink-3">{t('playItRight:ofThisWeek', { n, total: week.length })}</p>
        </div>}
      </Reveal>
      {badges}
      {call}
    </LessonBody>
    <Foot><Button size="lg" onClick={onLeave}>{t('playItRight:done')}</Button></Foot>
  </article>

  return <article aria-labelledby="round-title" className={SCREEN}>
    <LessonTop name={topic.name} onLeave={onLeave} />
    <LessonBar><BallBar at={scoring || over ? rounds.length : at} of={rounds.length} label={topic.name}
      text={t('playItRight:roundOf', { n: Math.min(at + 1, rounds.length), total: rounds.length })} /></LessonBar>
    <LessonBody key={round.id}>
      <Reveal className="flex flex-[1_0_auto] flex-col gap-5">
        <PlayRound round={round} topic={topic} tacticalNote={tacticalNote} onNext={next} onFinish={() => markPlayed(round.id)} />
      </Reveal>
      {call}
    </LessonBody>
  </article>
}
