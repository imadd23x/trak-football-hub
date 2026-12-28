import { useMemo, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { CardStack } from '@/components/arc/card-stack/card-stack'
import { ReorderableList } from '@/components/arc/reorderable-list/reorderable-list'
import { useLanguage, useTranslation } from '@/lib/i18n'
import type { RoundOf } from '@/lib/library/curriculum'
import { cn } from '@/lib/utils'
import { DoRound } from './DoRound'
import { GuessRound } from './GuessRound'
import { Foot } from './LessonScreen'
import { Reveal } from './Reveal'
import { RoundClock } from './RoundClock'
import { SpotRound } from './SpotRound'
import { Answered, Ask, Care, End, Scene, Title } from './parts'
import { BODY, answerShape, useShown, useShuffled, type PlayableRound, type RoundProps } from './round'
import { RowButton } from '@/components/trak/standard'

/* TRAK-998 (Play It Right, new content 3/12, index TRAK-995): the first six kinds of round. Each says when it is
   finished (`onFinish`) and then moves on (`onNext`). No answer or time leaves the screen, and nothing is scored: a pile
   of cards says how many were right first time, there and then, and forgets it.
   TRAK-999 (4/12): swipe cards, and put it in order. TRAK-1000 (5/12): find the spot (SpotRound), take a guess
   (GuessRound) and beat your best (DoRound). TRAK-1016: a round's buttons sit in the lesson's bottom row (Foot). */

type Choice = RoundOf<'call'> | RoundOf<'clock'>
type Topic = RoundProps<Choice>['topic']

/** The three answers. Once one is selected, theirs and the best one say so in words, with what happens. */
function Answers({ round, topic, tacticalNote, onAnswer, onNext, chat = false }: {
  round: Choice; topic: Topic; tacticalNote: string; onAnswer: () => void; onNext: () => void; chat?: boolean
}) {
  const { t } = useTranslation()
  const order = useShuffled(round.options.length)
  const [mine, setMine] = useState<number | null>(null)
  const answered = mine !== null
  const list = useShown<HTMLUListElement>(answered)
  const tag = (i: number) => i === 0 ? t(mine === 0 ? 'playItRight:yourBestCall' : 'playItRight:bestCall') : t('playItRight:yourCall')
  const spoken = !answered ? '' : [...new Set([mine, 0])].map(i => `${tag(i)}: ${round.options[i].text}. ${round.options[i].why}`).join(' ')
  const shape = answerShape(chat)
  return <>
    <ul ref={list} tabIndex={-1} aria-label={round.ask} data-chat={chat ? '' : undefined}
      className={`m-0 grid list-none gap-2 p-0 focus:outline-none ${chat ? 'justify-items-end' : ''}`}>
      {order.map(i => <li key={i} className={chat ? 'grid w-full justify-items-end' : undefined}>{!answered
        ? <RowButton onClick={() => { setMine(i); onAnswer() }} className={`${shape} border-line hover:bg-raised active:bg-raised`}>{round.options[i].text}</RowButton>
        : i === 0 || i === mine
          ? <Answered tag={tag(i)} best={i === 0} text={round.options[i].text} why={round.options[i].why} mine={i === mine} chat={chat} />
          : <div className={`${shape} border-line !text-ink-3`}>{round.options[i].text}</div>}
      </li>)}
    </ul>
    <p role="status" className="sr-only">{spoken}</p>
    {answered && <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} />}
  </>
}

/** Make the call; and Answer back, where the answers are their own chat messages. */
function CallRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'call'>>) {
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <Ask>{round.ask}</Ask>
    <Answers round={round} topic={topic} tacticalNote={tacticalNote} onAnswer={onFinish} onNext={onNext} chat={round.type === 'reply'} />
  </>
}

/** Beat the clock: it starts on Ready, and stops on an answer. When it runs out they still answer. */
function ClockRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'clock'>>) {
  const { t } = useTranslation()
  const [clock, setClock] = useState<'waiting' | 'running' | 'over' | 'stopped'>('waiting')
  const started = clock !== 'waiting'
  // The question has the focus, and the answers come into view with it.
  const ask = useShown<HTMLDivElement>(started)
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    {!started ? <Foot><Button size="lg" onClick={() => setClock('running')}>{t('playItRight:ready')}</Button></Foot>
      : <Reveal><div ref={ask} tabIndex={-1} className="grid gap-5 focus:outline-none">
        <div className="flex min-h-12 items-center justify-between gap-4">
          <div aria-live="polite"><Ask>{clock === 'over' ? t('playItRight:timesUp') : round.ask}</Ask></div>
          {clock === 'running' && <RoundClock seconds={round.seconds} onOver={() => setClock('over')} />}
        </div>
        <Answers round={round} topic={topic} tacticalNote={tacticalNote} onNext={onNext}
          onAnswer={() => { setClock(now => now === 'over' ? now : 'stopped'); onFinish() }} />
      </div></Reveal>}
  </>
}

/** Finish the line: a word that doesn't fit can't be selected again; the right one fills the gap. */
function FillRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'fill'>>) {
  const { t } = useTranslation()
  const order = useShuffled(round.words.length)
  const [tried, setTried] = useState<number[]>([])
  const words = useRef<HTMLDivElement>(null)
  const solved = tried.includes(0)
  const why = useShown<HTMLParagraphElement>(solved, { focus: false })
  const [before, after] = round.line.split('___')
  const select = (i: number) => {
    setTried([...tried, i])
    // The word pressed is off now: the focus stays with the words, not lost.
    words.current?.focus({ preventScroll: true })
    if (i === 0) onFinish()
  }
  return <>
    <p className="m-0 text-meta text-ink-3">{t('playItRight:finishLine')}</p>
    <Title>{before}{solved ? <span className="text-success">{round.words[0]}</span>
      : <span className="inline-block w-[3em] border-b-4 border-ink-3"><span className="sr-only">{t('playItRight:missingWord')}</span>&nbsp;</span>}{after}</Title>
    <div ref={words} tabIndex={-1} role="group" aria-label={t('playItRight:finishLine')} className="flex flex-wrap gap-2 focus:outline-none">
      {order.map(i => <Button key={i} variant="secondary" disabled={solved || tried.includes(i)} onClick={() => select(i)}>{round.words[i]}</Button>)}
    </div>
    <p ref={why} role="status" className="m-0 min-h-6 text-body leading-snug text-ink">
      {solved ? round.why : tried.length > 0 ? t('playItRight:tryAnother') : ''}</p>
    {solved && <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} />}
  </>
}

/** Swipe cards: a situation, a question, and five cards that each have one of its two answers (TRAK-1012). A card says its
 *  answer and why straight away. One sorted wrong goes to the bottom of the pile until it is right. */
function SwipeRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'swipe'>>) {
  const { t } = useTranslation()
  const [left, right] = round.labels
  // TRAK-1006: on a phone the big letters are for English only. Greek has more and longer words, and they ran off the card.
  const big = useLanguage().language === 'en'
  // The pile, top first; a card that comes back joins the end as a new one.
  const [pile, setPile] = useState(() => round.cards.map((_, card) => ({ card, again: false })))
  const [sorted, setSorted] = useState(0)
  const [firstTime, setFirstTime] = useState(0)
  const [last, setLast] = useState<{ card: number; correct: boolean } | null>(null)
  const done = sorted === pile.length
  const note = useShown<HTMLDivElement>(done)
  const decide = ({ card, again }: { card: number; again: boolean }, side: 'left' | 'right') => {
    const correct = round.cards[card].right === (side === 'right')
    setLast({ card, correct })
    setSorted(sorted + 1)
    if (!correct) setPile([...pile, { card, again: true }])
    else if (!again) setFirstTime(firstTime + 1)
    if (correct && sorted + 1 === pile.length) onFinish()
  }
  const result = t('playItRight:ofTotal', { n: firstTime, total: round.cards.length })
  const said = <div ref={note} tabIndex={-1} role="status" className="grid min-h-[82px] flex-none content-start focus:outline-none">
    {!last ? <p className="m-0 text-meta text-ink-3">{t('playItRight:swipeHint')}</p>
      : <p className="m-0 flex gap-2 text-body leading-snug text-ink">
        {last.correct ? <Check size={18} aria-hidden="true" className="mt-0.5 flex-none text-success" />
          : <X size={18} aria-hidden="true" className="mt-0.5 flex-none text-ink-3" />}
        <span>
          <span className="sr-only">{t(last.correct ? 'playItRight:youWereRight' : 'playItRight:notThisTime')} </span>
          <span className="block text-meta text-ink-3">{round.cards[last.card].text}</span>{' '}
          <b className="font-medium">{round.labels[round.cards[last.card].right ? 1 : 0]}.</b> {round.cards[last.card].why}
        </span></p>}
    {last && <span className="sr-only"> {done ? `${result} ${t('playItRight:firstTime')}`
      : t('playItRight:nextCard', { text: round.cards[pile[sorted].card].text })}</span>}
  </div>
  return <>
    {/* The situation comes before its question. The focus lands on the question, so it is read with the situation. */}
    <div className="flex flex-[1_0_auto] flex-col gap-3 [@media(max-height:700px)]:gap-2">
      <div className="grid flex-none gap-1">
        <div id="round-scene"><Scene lines={round.scene} /></div>
        <Title describedBy="round-scene">{round.ask}</Title>
      </div>
      <CardStack items={pile} getKey={item => String(pile.indexOf(item))} getLabel={({ card }) => round.cards[card].text}
        labels={{ left, right }} placeButtons={buttons => <Foot>{buttons}</Foot>} label={t('playItRight:swipeHow', { right, left })} onDecide={decide}
        renderCard={({ card }, up) => <div className={cn('grid h-full content-center bg-brand p-5 font-kit kit-row leading-[1.05] text-balance text-on-brand', big ? '[@media(min-height:760px)]:kit-card' : 'tablet:[@media(min-height:760px)]:kit-card')}>
          {up && round.cards[card].text}</div>}
        empty={<Reveal className="grid h-full content-center justify-items-center gap-1 text-center">
          <span className="font-kit kit-card leading-none tabular-nums text-ink">{result}</span>
          <span className={BODY}>{t('playItRight:firstTime')}</span>
        </Reveal>} note={said} />
    </div>
    {done && <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} />}
  </>
}

/** Put it in order: Check, one more go with the ones in place marked, and then the right order shows. */
function OrderRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'order'>>) {
  const { t } = useTranslation()
  const shuffled = useShuffled(round.steps.length)
  const inOrder = (places: number[]) => places.every((step, i) => step === i)
  // Never handed over already in order.
  const [places, setPlaces] = useState(() => inOrder(shuffled) ? [...shuffled].reverse() : shuffled)
  const [state, setState] = useState<'first' | 'checked' | 'second' | 'right' | 'shown'>('first')
  const over = state === 'right' || state === 'shown'
  const kept = places.filter((step, i) => step === i)
  const rows = useMemo(() => places.map(step => ({ id: String(step), title: round.steps[step] })), [places, round])
  const total = places.length
  const check = () => {
    if (!inOrder(places) && state === 'first') return setState('checked')
    setState(inOrder(places) ? 'right' : 'shown')
    setPlaces(round.steps.map((_, i) => i))
    onFinish()
  }
  const said = useShown<HTMLParagraphElement>(state === 'checked' || over ? state : false, { focus: false })
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <ReorderableList items={rows} label={round.title} locked={over}
      onReorder={next => { setPlaces(next.map(row => Number(row.id))); if (state === 'checked') setState('second') }}
      marked={state === 'checked' ? new Set(kept.map(String)) : undefined} markLabel={t('playItRight:rightPlace')}
      placeLabel={n => t('playItRight:placeOf', { n, total })}
      handleLabel={(row, n) => t('playItRight:moveStep', { step: row.title, n, total })} />
    <p ref={said} role="status" className="m-0 min-h-6 text-body leading-snug text-ink">
      {state === 'checked' && (kept.length ? t('playItRight:inPlace', { count: kept.length }) : t('playItRight:noneInPlace'))}
      {over && <><b className="font-medium">{t(state === 'right' ? 'playItRight:right' : 'playItRight:rightOrder')}</b> {round.why}</>}</p>
    {over ? <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} /> : <Foot><Button size="lg" onClick={check}>{t('playItRight:check')}</Button></Foot>}
  </>
}

/** Know this: what to do in a safety moment. There is nothing to get wrong. */
function KnowRound({ round, topic, onFinish, onNext }: RoundProps<RoundOf<'know'>>) {
  const { t } = useTranslation()
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <Ask>{round.ask}</Ask>
    <div className="grid gap-2 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
      <p className="m-0 text-heading font-medium leading-snug">{round.action}</p>
      <p className="m-0 text-body leading-snug">{round.why}</p>
    </div>
    <Care topic={topic} />
    <Foot><Button size="lg" onClick={() => { onFinish(); onNext() }}>{t('playItRight:iKnow')}</Button></Foot>
  </>
}

export function PlayRound({ round, ...rest }: RoundProps<PlayableRound>) {
  switch (round.type) {
    case 'call': case 'reply': return <CallRound round={round} {...rest} />
    case 'clock': return <ClockRound round={round} {...rest} />
    case 'fill': return <FillRound round={round} {...rest} />
    case 'swipe': return <SwipeRound round={round} {...rest} />
    case 'order': return <OrderRound round={round} {...rest} />
    case 'know': return <KnowRound round={round} {...rest} />
    case 'pitch': return <SpotRound round={round} {...rest} />
    case 'guess': return <GuessRound round={round} {...rest} />
    case 'do': return <DoRound round={round} {...rest} />
  }
}
