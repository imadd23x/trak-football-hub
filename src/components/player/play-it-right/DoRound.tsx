import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import { NumberField } from '@/components/arc/number-field/number-field'
import { useTranslation } from '@/lib/i18n'
import type { RoundOf } from '@/lib/library/curriculum'
import { endMinute, minuteStarted, startMinute, useBest } from '@/lib/play-it-right-best'
import { Care, Title } from './parts'
import { BODY, type RoundProps } from './round'

type Practice = RoundProps<RoundOf<'do'>>
const NUMBER = 'font-kit leading-none tabular-nums text-ink'

/** The practice, as steps. */
function Steps({ round, topic }: Pick<Practice, 'round' | 'topic'>) {
  const { t } = useTranslation()
  return <>
    <ol className="m-0 grid list-none gap-3 p-0">{round.steps.map((step, i) => <li key={i} className="grid grid-cols-[32px_1fr] items-start gap-3">
      <span className="grid size-8 place-items-center rounded-full bg-raised text-[15px] font-medium tabular-nums text-ink">{i + 1}</span>
      <span className="pt-1 text-[15px] leading-snug text-ink">{step}</span>
    </li>)}</ol>
    {round.harder && <p className={BODY}><b className="font-medium text-ink">{t('playItRight:harder')}</b> {round.harder}</p>}
    <Care topic={topic} />
  </>
}

/** Now try it: the practice. Where there is something to count, they beat their own best at it (TRAK-1000). */
export function DoRound(props: Practice) {
  const { t } = useTranslation()
  const { round, topic, onFinish, onNext } = props
  if (round.count) return <BestRound {...props} count={round.count} seconds={round.seconds ?? 60} />
  return <>
    <Title>{t('playItRight:nowTry')}</Title>
    <Steps round={round} topic={topic} />
    <div><Button onClick={() => { onFinish(); onNext() }}>{t('playItRight:done')}</Button></div>
  </>
}

/** The minute, by the time it started: a dozing phone and a page loaded again both come back to the right second. */
function Minute({ startedAt, seconds, onOver }: { startedAt: number; seconds: number; onOver: () => void }) {
  const { t } = useTranslation()
  const remaining = () => Math.max(0, Math.ceil((startedAt + seconds * 1000 - Date.now()) / 1000))
  const [left, setLeft] = useState(remaining)
  const tick = useRef(() => {})
  useEffect(() => { tick.current = () => { const now = remaining(); setLeft(now); if (now === 0) onOver() } })
  useEffect(() => {
    const look = () => tick.current()
    const timer = setInterval(look, 200)
    // Unlocked: right at once, not at the next tick.
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [])
  return <div role="timer" aria-label={t('playItRight:secondsLeft')} className={`${NUMBER} py-6 text-center text-[144px]`}>{left}</div>
}

/** Beat your best: a minute, the number they counted, and their own best and nothing else. Less is never a loss. */
function BestRound({ round, topic, onFinish, onNext, count, seconds }: Practice & { count: string; seconds: number }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { best, save, failed, saving } = useBest(user?.id, round.id)
  const [startedAt, setStartedAt] = useState(() => minuteStarted(round.id))
  const [step, setStep] = useState<'steps' | 'minute' | 'count' | 'result'>(() => startedAt === null ? 'steps' : 'minute')
  const [number, setNumber] = useState(0)
  /** Their best before this number; undefined when it isn't known (no signal). */
  const [before, setBefore] = useState<number | null | undefined>(null)
  const opened = useRef(step)
  // Each step is a new screen: its name has the focus, as when a round opens.
  useEffect(() => {
    if (opened.current === step) return
    opened.current = step
    window.scrollTo({ top: 0 })
    document.getElementById('round-title')?.focus({ preventScroll: true })
  }, [step])
  const toCount = () => { setNumber(best ?? 0); setStep('count') }

  if (step === 'minute' && startedAt !== null) return <>
    <Title>{t('playItRight:countYour', { count })}</Title>
    <Minute startedAt={startedAt} seconds={seconds} onOver={toCount} />
    <div><Button variant="secondary" onClick={() => { endMinute(); toCount() }}>{t('playItRight:stop')}</Button></div>
  </>

  if (step === 'count') return <>
    <Title>{t('playItRight:howMany', { count })}</Title>
    <NumberField label={t('playItRight:yourNumber')} value={number} onValueChange={setNumber} min={0} max={999} size="lg" limitHint={false}
      stepLabel={more => t(more ? 'playItRight:oneMore' : 'playItRight:oneLess')} />
    <p className={BODY}>{best == null ? t('playItRight:firstNumber') : t('playItRight:yourBest', { best })}</p>
    <div><Button onClick={() => { endMinute(); setBefore(best); save(number); onFinish(); setStep('result') }}>{t('playItRight:save')}</Button></div>
  </>

  if (step === 'result') {
    // The account can know a better one, from another phone.
    const top = Math.max(best ?? 0, before ?? 0)
    const words = top > number ? t('playItRight:bestStill', { best: top })
      : before === undefined ? t('playItRight:yourBest', { best: number })
        : before === null ? t('playItRight:yourMark') : t(number > before ? 'playItRight:newBest' : 'playItRight:levelBest')
    return <>
      <p className="m-0 grid justify-items-start gap-1 text-[15px] text-ink-2"><span className={`${NUMBER} text-[120px]`}>{number}</span>{count}</p>
      <Title>{words}</Title>
      <div role="status">{failed && <div className="flex flex-wrap items-center gap-3">
        <p className={BODY}>{t('playItRight:notSaved')}</p>
        <Button size="sm" variant="secondary" loading={saving} onClick={() => save(number)}>{t('playItRight:tryAgain')}</Button></div>}</div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={onNext}>{t('playItRight:done')}</Button>
        <Button variant="secondary" onClick={() => setStep('steps')}>{t('playItRight:goAgain')}</Button>
      </div>
    </>
  }

  return <>
    <Title>{t('playItRight:nowTry')}</Title>
    <Steps round={round} topic={topic} />
    {best != null && <p className="m-0 text-lg font-medium text-ink">{t('playItRight:yourBest', { best })}</p>}
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => { setStartedAt(startMinute(round.id)); setStep('minute') }}>{t('playItRight:startMinute')}</Button>
      <Button variant="secondary" onClick={toCount}>{t('playItRight:counted')}</Button>
    </div>
  </>
}
