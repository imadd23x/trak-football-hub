import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { CARD, CARD_EDGE, RowButton, SectionLabel } from '@/components/trak/standard'
import { Care, Scene } from '@/components/player/play-it-right/parts'
import { AREA_BAND, topicById, whyBeyondIdea, type AreaId, type Curriculum, type Round, type Topic } from '@/lib/library/curriculum'
import { STATIONS } from '@/lib/library/play-it-right-stations'
import { listed, whyNot, type Reader } from '@/lib/play-it-right-homework'
import { AREA_WORD } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1003 (Play It Right, new look 11/15): New task's two sheets for a topic. All topics: every topic that can be
   homework for them, an area at a time, by station (the mockup's allTopics()); one that can't go to them says why. Read
   the topic: all of it, as the coach reads it, every round with the answer Trak counts best. Nothing here shows what a
   player answered. */

const AREAS = Object.keys(STATIONS) as AreaId[]
const NOTE = 'm-0 text-caption text-ink-3'

/** Every topic they can be sent, by station; `onPick` with the one pressed. It opens on the chosen topic's area. */
function AllTopics({ curriculum, reader, onePlayer, sent, chosen, onPick }: {
  curriculum: Curriculum; reader: Reader; onePlayer: boolean; sent: (topic: string) => boolean; chosen?: Topic; onPick: (topic: Topic) => void
}) {
  const { t } = useTranslation()
  const [area, setArea] = useState<AreaId>(chosen?.area ?? 'tec')
  return <div className="grid gap-4 pb-4">
    <SegmentedControl className="justify-self-start" label={t('playItRight:area')} value={area} onValueChange={to => setArea(to as AreaId)}
      options={AREAS.map(a => ({ value: a, label: t(AREA_WORD[AREA_BAND[a]]) }))} />
    {STATIONS[area].map(station => {
      const topics = station.topics.map(id => topicById(curriculum, id)!).filter(topic => listed(topic, reader))
      return topics.length > 0 && <section key={station.id} aria-labelledby={`all-${station.id}`} className="grid gap-2">
        <h3 id={`all-${station.id}`} className={`${NOTE} font-normal`}>{t(`playItRight:station.${station.id}`)}</h3>
        <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
          {topics.map(topic => {
            const no = whyNot(topic, onePlayer, sent(topic.id))
            return <li key={topic.id}>
              <RowButton disabled={!!no} aria-current={topic.id === chosen?.id || undefined} onClick={() => onPick(topic)}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 text-left enabled:hover:bg-raised disabled:opacity-55">
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-body font-medium text-ink">{topic.name}</span>
                  <span className="text-caption text-ink-3">{no ? t(`coachTasks:${no}`) : topic.idea}</span>
                </span>
                {topic.id === chosen?.id && <Check size={18} aria-hidden="true" className="flex-none text-ink" />}
              </RowButton>
            </li>
          })}
        </ul>
      </section>
    })}
  </div>
}

export function AllTopicsSheet({ open, onOpenChange, ...props }: Parameters<typeof AllTopics>[0] & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  return <BottomSheet className="arc" narrow open={open} onOpenChange={onOpenChange} detents={[0.92]} title={t('playItRight:allTopics')}>
    <AllTopics {...props} onPick={topic => { props.onPick(topic); onOpenChange(false) }} />
  </BottomSheet>
}

/** The answer Trak counts best, under its label, and why. */
const Best = ({ label, children, why }: { label: string; children: ReactNode; why?: string }) =>
  <div className="grid gap-1 rounded-xl bg-raised px-3.5 py-3">
    <span className="text-meta font-medium text-success">{label}</span>
    <div className="text-body font-medium text-ink">{children}</div>
    {why && <span className="text-caption text-ink-2">{why}</span>}
  </div>

const Steps = ({ steps }: { steps: readonly string[] }) =>
  <ol className="m-0 grid list-decimal gap-1 pl-5">{steps.map(step => <li key={step}>{step}</li>)}</ol>

/** A round as the coach reads it: what the player sees, what they're asked, and the best answer. */
function RoundRead({ round }: { round: Round }) {
  const { t } = useTranslation()
  const best = t('playItRight:bestCall')
  const ask = 'ask' in round && <p className="m-0 text-body font-medium text-ink">{round.ask}</p>
  const scene = 'scene' in round && <Scene lines={round.scene} />
  const title = 'title' in round && <h4 className="m-0 text-body font-semibold text-ink">{round.title}</h4>
  let answer: ReactNode
  switch (round.type) {
    case 'call': case 'reply': case 'clock': case 'pitch':
      answer = <Best label={best} why={round.options[0].why}>{round.options[0].text}</Best>; break
    case 'swipe':
      answer = <ul className="m-0 grid list-none gap-2 p-0">{round.cards.map(card =>
        <li key={card.text}><Best label={round.labels[card.right ? 1 : 0]} why={card.why}>{card.text}</Best></li>)}</ul>; break
    case 'order':
      answer = <Best label={t('playItRight:rightOrder')} why={round.why}><Steps steps={round.steps} /></Best>; break
    case 'guess':
      answer = <Best label={best} why={round.why}>{t('playItRight:range', { from: round.answer[0], to: round.answer[1] })} {round.unit}</Best>; break
    case 'fill':
      answer = <Best label={best} why={round.why}>{round.line.replace('___', round.words[0])}</Best>; break
    case 'know':
      answer = <Best label={best} why={round.why}>{round.action}</Best>; break
    case 'do':
      return <li className="grid gap-2">
        <h4 className="m-0 text-body font-semibold text-ink">{t('coachTasks:practice', { count: round.minutes })}</h4>
        <div className="text-body text-ink"><Steps steps={round.steps} /></div>
        {round.harder && <p className="m-0 text-body text-ink-2">{t('playItRight:harder')} {round.harder}</p>}
      </li>
  }
  return <li className="grid gap-3">{title}{scene}{round.type === 'fill' ? <p className="m-0 text-body text-ink">{round.line}</p> : ask}{answer}</li>
}

/** All of a topic, before it's sent: the idea and why, what good looks like, what to be careful of, and every round. */
export function TopicReader({ topic, open, onOpenChange }: { topic: Topic; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const why = whyBeyondIdea(topic)
  return <BottomSheet className="arc" open={open} onOpenChange={onOpenChange} detents={[0.92]} title={topic.name}
    description={t(AREA_WORD[AREA_BAND[topic.area]])}>
    <div className="grid gap-6 pb-4">
      <div className="grid gap-2">
        <p className="m-0 text-heading font-medium leading-snug text-ink">{topic.idea}</p>
        {why && <p className="m-0 text-body leading-snug text-ink-2">{why}</p>}
      </div>
      <section aria-labelledby="read-good" className="grid gap-3">
        <SectionLabel as="h3" id="read-good">{t('playItRight:goodLooksLike')}</SectionLabel>
        <ul className={`${CARD} m-0 grid list-none gap-3`}>
          {topic.good.map(point => <li key={point} className="flex gap-3 text-body leading-snug text-ink">
            <Check size={18} aria-hidden="true" className="mt-0.5 flex-none text-success" /><span>{point[0].toUpperCase() + point.slice(1)}</span>
          </li>)}
        </ul>
      </section>
      <Care topic={topic} />
      <section aria-labelledby="read-rounds" className="grid gap-3">
        <SectionLabel as="h3" id="read-rounds">{t('coachTasks:theRounds')}</SectionLabel>
        <ol className={`${CARD} m-0 grid list-none gap-6 divide-y divide-line [&>li+li]:pt-6`}>
          {topic.rounds.map(round => <RoundRead key={round.id} round={round} />)}
        </ol>
      </section>
    </div>
  </BottomSheet>
}
