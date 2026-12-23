import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { useTranslation } from '@/lib/i18n'
import type { RoundOf, SceneLine, Topic } from '@/lib/library/curriculum'
import { Reveal } from './Reveal'
import { RoundClock } from './RoundClock'

/* TRAK-998 (Play It Right, new content 3/12, index TRAK-995): the first six kinds of round. Each says when it is
   finished (`onFinish`) and then moves on (`onNext`). No round has a score, and no answer or time leaves the screen. */

export const ROUND_TITLE = 'm-0 font-kit text-[44px] leading-none text-balance text-ink focus:outline-none'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
const BODY = 'm-0 text-[15px] leading-snug text-ink-2'

type Choice = RoundOf<'call'> | RoundOf<'clock'>
interface RoundProps<R> { round: R; topic: Topic; tacticalNote: string; onFinish: () => void; onNext: () => void }

/** A round's name. The page moves the focus here when the round opens. */
const Title = ({ children }: { children: ReactNode }) =>
  <h2 id="round-title" tabIndex={-1} className={ROUND_TITLE}>{children}</h2>

/** What's happening: sentences, and what someone says as a chat message. */
function Scene({ lines }: { lines: SceneLine[] }) {
  return <div className="grid justify-items-start gap-2">{lines.map((line, i) => typeof line === 'string'
    ? <p key={i} className="m-0 text-[15px] leading-snug text-ink">{line}</p>
    : <p key={i} className="m-0 max-w-[88%] rounded-2xl rounded-bl border border-line bg-surface px-4 py-2.5 text-[15px] leading-snug text-ink">
      <b className="block text-[13px] font-medium text-ink-3">{line.who}</b>{line.say}
    </p>)}</div>
}

/** The button that moves on, brought into view: the answers' reasons can push it below a phone's screen. */
function Onward({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }) }, [reduced])
  return <div ref={ref} className="scroll-mb-28"><Button onClick={onClick}>{children}</Button></div>
}

/** The order the answers show in: new on each visit, the same for as long as the round is open. */
function useShuffled(length: number) {
  const [order] = useState(() => {
    const places = Array.from({ length }, (_, i) => i)
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [places[i], places[j]] = [places[j], places[i]]
    }
    return places
  })
  return order
}

/** The three answers. Once one is selected, theirs and the best one say so in words, with what happens. */
function Answers({ round, topic, tacticalNote, onAnswer, onNext, chat = false }: {
  round: Choice; topic: Topic; tacticalNote: string; onAnswer: () => void; onNext: () => void; chat?: boolean
}) {
  const { t } = useTranslation()
  const order = useShuffled(round.options.length)
  const [mine, setMine] = useState<number | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const answered = mine !== null
  // The button that was pressed is gone, so the focus goes to the answers, just before Next.
  useEffect(() => { if (answered) list.current?.focus({ preventScroll: true }) }, [answered])
  const tag = (i: number) => i === 0 ? t(mine === 0 ? 'playItRight:yourBestCall' : 'playItRight:bestCall') : t('playItRight:yourCall')
  const spoken = !answered ? '' : [...new Set([mine, 0])].map(i => `${tag(i)}: ${round.options[i].text}. ${round.options[i].why}`).join(' ')
  const shape = `grid min-h-12 gap-1 border bg-surface px-4 py-3 text-left text-[15px] leading-snug text-ink
    ${chat ? 'max-w-[90%] rounded-2xl rounded-br' : 'w-full rounded-2xl'}`
  return <>
    <ul ref={list} tabIndex={-1} aria-label={round.ask} data-chat={chat ? '' : undefined}
      className={`m-0 grid list-none gap-2 p-0 focus:outline-none ${chat ? 'justify-items-end' : ''}`}>
      {order.map(i => <li key={i} className={chat ? 'grid w-full justify-items-end' : undefined}>{!answered
        ? <button type="button" onClick={() => { setMine(i); onAnswer() }} className={`${shape} border-line hover:bg-raised active:bg-raised ${FOCUS}`}>{round.options[i].text}</button>
        : i === 0 || i === mine
          ? <div className={`${shape} ring-1 ring-inset ${i === 0 ? 'border-success ring-success' : 'border-ink-3 ring-ink-3'}`}>
            <span className={`text-[13px] font-medium ${i === 0 ? 'text-success' : 'text-ink-3'}`}>{tag(i)}</span>
            <span className="font-medium">{round.options[i].text}</span>
            <span className="text-ink-2">{round.options[i].why}</span>
          </div>
          : <div className={`${shape} border-line !text-ink-3`}>{round.options[i].text}</div>}
      </li>)}
    </ul>
    <p role="status" className="sr-only">{spoken}</p>
    {answered && <Reveal className="grid gap-5">
      {topic.area === 'tac' && <p className="m-0 text-[13px] text-ink-3">{tacticalNote}</p>}
      <Onward onClick={onNext}>{t('playItRight:nextRound')}</Onward>
    </Reveal>}
  </>
}

const Ask = ({ children }: { children: ReactNode }) => <h3 className="m-0 text-lg font-medium leading-snug text-ink">{children}</h3>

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
  const ask = useRef<HTMLDivElement>(null)
  const started = clock !== 'waiting'
  useEffect(() => { if (started) ask.current?.focus({ preventScroll: true }) }, [started])
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    {!started ? <div><Button onClick={() => setClock('running')}>{t('playItRight:ready')}</Button></div>
      : <Reveal className="grid gap-5">
        <div ref={ask} tabIndex={-1} className="flex min-h-12 items-center justify-between gap-4 focus:outline-none">
          <div aria-live="polite"><Ask>{clock === 'over' ? t('playItRight:timesUp') : round.ask}</Ask></div>
          {clock === 'running' && <RoundClock seconds={round.seconds} onOver={() => setClock('over')} />}
        </div>
        <Answers round={round} topic={topic} tacticalNote={tacticalNote} onNext={onNext}
          onAnswer={() => { setClock(now => now === 'over' ? now : 'stopped'); onFinish() }} />
      </Reveal>}
  </>
}

/** Finish the line: a word that doesn't fit can't be selected again; the right one fills the gap. */
function FillRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'fill'>>) {
  const { t } = useTranslation()
  const order = useShuffled(round.words.length)
  const [tried, setTried] = useState<number[]>([])
  const words = useRef<HTMLDivElement>(null)
  const solved = tried.includes(0)
  const [before, after] = round.line.split('___')
  const select = (i: number) => {
    setTried([...tried, i])
    // The word pressed is off now: the focus stays with the words, not lost.
    words.current?.focus({ preventScroll: true })
    if (i === 0) onFinish()
  }
  return <>
    <p className="m-0 text-[13px] text-ink-3">{t('playItRight:finishLine')}</p>
    <Title>{before}{solved ? <span className="text-success">{round.words[0]}</span>
      : <span className="inline-block w-[3em] border-b-4 border-ink-3"><span className="sr-only">{t('playItRight:missingWord')}</span>&nbsp;</span>}{after}</Title>
    <div ref={words} tabIndex={-1} role="group" aria-label={t('playItRight:finishLine')} className="flex flex-wrap gap-2 focus:outline-none">
      {order.map(i => <Button key={i} variant="secondary" disabled={solved || tried.includes(i)} onClick={() => select(i)}>{round.words[i]}</Button>)}
    </div>
    <p role="status" className="m-0 min-h-6 text-[15px] leading-snug text-ink">
      {solved ? round.why : tried.length > 0 ? t('playItRight:tryAnother') : ''}</p>
    {solved && <Reveal className="grid gap-5">
      {topic.area === 'tac' && <p className="m-0 text-[13px] text-ink-3">{tacticalNote}</p>}
      <Onward onClick={onNext}>{t('playItRight:nextRound')}</Onward>
    </Reveal>}
  </>
}

/** What to be careful of. On a safety topic it carries the warning mark. */
function Care({ topic }: { topic: Topic }) {
  if (!topic.care) return null
  return <div className={`flex gap-3 rounded-2xl border bg-surface px-4 py-3 ${topic.alwaysOpen ? 'border-danger' : 'border-line'}`}>
    {topic.alwaysOpen && <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none text-danger" />}
    <p className="m-0 text-[15px] leading-snug text-ink">{topic.care}</p>
  </div>
}

/** Know this: what to do in a safety moment. There is nothing to get wrong. */
function KnowRound({ round, topic, onFinish, onNext }: RoundProps<RoundOf<'know'>>) {
  const { t } = useTranslation()
  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <Ask>{round.ask}</Ask>
    <div className="grid gap-2 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
      <p className="m-0 text-lg font-medium leading-snug">{round.action}</p>
      <p className="m-0 text-[15px] leading-snug">{round.why}</p>
    </div>
    <Care topic={topic} />
    <div><Button onClick={() => { onFinish(); onNext() }}>{t('playItRight:iKnow')}</Button></div>
  </>
}

/** Now try it: the practice, as steps. Beating their own best (`count`) comes with TRAK-1000. */
function DoRound({ round, topic, onFinish, onNext }: RoundProps<RoundOf<'do'>>) {
  const { t } = useTranslation()
  return <>
    <Title>{t('playItRight:nowTry')}</Title>
    <ol className="m-0 grid list-none gap-3 p-0">{round.steps.map((step, i) => <li key={i} className="grid grid-cols-[32px_1fr] items-start gap-3">
      <span className="grid size-8 place-items-center rounded-full bg-raised text-[15px] font-medium tabular-nums text-ink">{i + 1}</span>
      <span className="pt-1 text-[15px] leading-snug text-ink">{step}</span>
    </li>)}</ol>
    {round.harder && <p className={BODY}><b className="font-medium text-ink">{t('playItRight:harder')}</b> {round.harder}</p>}
    <Care topic={topic} />
    <div><Button onClick={() => { onFinish(); onNext() }}>{t('playItRight:done')}</Button></div>
  </>
}

/** The kinds that play today. TRAK-999 and TRAK-1000 add the other four; until then a topic goes past them. */
const PLAYABLE = ['call', 'reply', 'clock', 'fill', 'know', 'do'] as const
export type PlayableRound = RoundOf<(typeof PLAYABLE)[number]>
export const playableRounds = (topic: Topic) =>
  topic.rounds.filter((r): r is PlayableRound => (PLAYABLE as readonly string[]).includes(r.type))

export function PlayRound({ round, ...rest }: RoundProps<PlayableRound>) {
  switch (round.type) {
    case 'call': case 'reply': return <CallRound round={round} {...rest} />
    case 'clock': return <ClockRound round={round} {...rest} />
    case 'fill': return <FillRound round={round} {...rest} />
    case 'know': return <KnowRound round={round} {...rest} />
    case 'do': return <DoRound round={round} {...rest} />
  }
}
