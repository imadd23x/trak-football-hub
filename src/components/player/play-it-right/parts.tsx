import { useEffect, useRef, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { useTranslation } from '@/lib/i18n'
import type { SceneLine, Topic } from '@/lib/library/curriculum'
import { Reveal } from './Reveal'
import { ROUND_TITLE, answerShape } from './round'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* The parts the rounds are made of (TRAK-998; in their own file since TRAK-1000). */

/** A round's name. The page moves the focus here when the round opens. */
export const Title = ({ children, describedBy }: { children: ReactNode; describedBy?: string }) =>
  <h2 id="round-title" tabIndex={-1} aria-describedby={describedBy} className={ROUND_TITLE}>{children}</h2>

/** What's happening: sentences, and what someone says as a chat message. */
export function Scene({ lines }: { lines: SceneLine[] }) {
  return <div className="grid justify-items-start gap-2">{lines.map((line, i) => typeof line === 'string'
    ? <p key={i} className="m-0 text-body leading-snug text-ink">{line}</p>
    : <p key={i} className={`m-0 max-w-[88%] ${CARD_EDGE} rounded-bl px-4 py-2.5 text-body leading-snug text-ink`}>
      <b className="block text-meta font-medium text-ink-3">{line.who}</b>{line.say}
    </p>)}</div>
}

export const Ask = ({ children }: { children: ReactNode }) => <h3 className="m-0 text-heading font-medium leading-snug text-ink">{children}</h3>

/** What to be careful of. On a safety topic it carries the warning mark. */
export function Care({ topic }: { topic: Topic }) {
  if (!topic.care) return null
  return <div className={`flex gap-3 ${CARD_EDGE} px-4 py-3 ${topic.alwaysOpen ? '!border-danger' : ''}`}>
    {topic.alwaysOpen && <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 flex-none text-danger" />}
    <p className="m-0 text-body leading-snug text-ink">{topic.care}</p>
  </div>
}

/** The button that moves on, brought into view: the answers' reasons can push it below a phone's screen. */
export function Onward({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }) }, [reduced])
  return <div ref={ref} className="scroll-mb-28"><Button onClick={onClick}>{children}</Button></div>
}

/** An answer once one is selected: whose call it is, in words, and what happens. `place` is its number on a pitch. */
export function Answered({ tag, best, place, text, why, chat = false }: { tag: string; best: boolean; place?: number; text: string; why: string; chat?: boolean }) {
  return <div className={`${answerShape(chat)} ring-1 ring-inset ${best ? 'border-success ring-success' : 'border-ink-3 ring-ink-3'}`}>
    <span className={`text-meta font-medium ${best ? 'text-success' : 'text-ink-3'}`}>{tag}</span>
    <span className="font-medium">{place && `${place}. `}{text}</span>
    <span className="text-ink-2">{why}</span>
  </div>
}

/** How a round ends: a tactical one on "follow your coach", then Next. */
export function End({ topic, tacticalNote, onNext }: { topic: Topic; tacticalNote: string; onNext: () => void }) {
  const { t } = useTranslation()
  return <Reveal className="grid gap-5">
    {topic.area === 'tac' && <p className="m-0 text-meta text-ink-3">{tacticalNote}</p>}
    <Onward onClick={onNext}>{t('playItRight:nextRound')}</Onward>
  </Reveal>
}
