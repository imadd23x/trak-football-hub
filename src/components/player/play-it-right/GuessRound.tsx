import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/arc/button/button'
import { ElasticSlider } from '@/components/arc/elastic-slider/elastic-slider'
import { useTranslation } from '@/lib/i18n'
import type { RoundOf } from '@/lib/library/curriculum'
import { Reveal } from './Reveal'
import { Ask, End, Scene, Title } from './parts'
import type { RoundProps } from './round'

/** TRAK-1000: take a guess. A slider, locked in; then where the real answer sits, beside theirs, and why. It opens at the
 *  lowest number, which is never the answer. */
export function GuessRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'guess'>>) {
  const { t } = useTranslation()
  const { min, max, unit, answer: [from, to] } = round
  const [guess, setGuess] = useState(min)
  const [locked, setLocked] = useState(false)
  const said = useRef<HTMLParagraphElement>(null)
  // Lock it in is gone: the focus goes to the answer, just before Next.
  useEffect(() => { if (locked) said.current?.focus({ preventScroll: true }) }, [locked])
  const answer = from === to ? String(from) : t('playItRight:range', { from, to })
  const at = (n: number) => `${(n - min) / (max - min) * 100}%`

  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <Ask>{round.ask}</Ask>
    <p aria-hidden="true" className="m-0 grid justify-items-center gap-1 text-[15px] text-ink-2">
      <span className="font-kit text-[88px] leading-none tabular-nums text-ink">{guess}</span>{unit}</p>
    {!locked ? <>
      <ElasticSlider label={t('playItRight:yourGuess')} showValue={false} showBubble={false} value={guess} onValueChange={setGuess} min={min} max={max} format={n => `${n} ${unit}`} />
      <div><Button onClick={() => { setLocked(true); onFinish() }}>{t('playItRight:lockIn')}</Button></div>
    </> : <Reveal className="grid gap-5">
      <div className="grid gap-3">
        {/* The line they slid along: the answer's part of it, and their guess. The words under it say the same. */}
        <div aria-hidden="true" className="relative mx-3 my-1 h-3.5 rounded-full bg-line">
          <span className="absolute inset-y-0 min-w-3.5 rounded-full bg-success" style={from === to ? { left: at(from), translate: '-50%' } : { left: at(from), right: `calc(100% - ${at(to)})` }} />
          <span className="absolute -top-1 size-[22px] -translate-x-1/2 rounded-full border-4 border-ink bg-surface" style={{ left: at(guess) }} />
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-ink-2">
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-3.5 rounded-full border-[3px] border-ink bg-surface" />{t('playItRight:guessWas', { n: guess })}</li>
          <li className="flex items-center gap-1.5"><span aria-hidden="true" className="h-2.5 w-4 rounded-full bg-success" />{t('playItRight:answerIs', { answer })}</li>
        </ul>
      </div>
      <p ref={said} tabIndex={-1} className="m-0 text-[15px] leading-snug text-ink focus:outline-none">
        <b className="font-medium">{guess >= from && guess <= to ? t('playItRight:spotOn') : t('playItRight:itIs', { answer })}</b> {round.why}</p>
      <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} />
    </Reveal>}
  </>
}
