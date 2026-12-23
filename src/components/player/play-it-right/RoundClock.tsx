import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/lib/i18n'

const R = 21
const AROUND = 2 * Math.PI * R

/** TRAK-998: Beat the clock's ring. It starts when it appears and calls `onOver` once at zero. It reads the time, so a
 *  phone that dozed off is still right; nothing about the time is kept or sent. */
export function RoundClock({ seconds, onOver }: { seconds: number; onOver: () => void }) {
  const { t } = useTranslation()
  const [left, setLeft] = useState(seconds)
  const over = useRef(onOver)
  useEffect(() => { over.current = onOver })
  useEffect(() => {
    const end = Date.now() + seconds * 1000
    const timer = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(now)
      if (now === 0) { clearInterval(timer); over.current() }
    }, 200)
    return () => clearInterval(timer)
  }, [seconds])
  return <div role="timer" aria-label={t('playItRight:secondsLeft')} className="relative grid size-12 flex-none place-items-center">
    <svg viewBox="0 0 48 48" aria-hidden="true" className="absolute inset-0 -rotate-90 fill-none stroke-[5]">
      <circle cx="24" cy="24" r={R} className="stroke-line" />
      <circle cx="24" cy="24" r={R} strokeLinecap="round" strokeDasharray={AROUND} strokeDashoffset={AROUND * (1 - left / seconds)}
        className="stroke-brand motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-linear" />
    </svg>
    <span className="font-kit text-[22px] leading-none tabular-nums text-ink">{left}</span>
  </div>
}
