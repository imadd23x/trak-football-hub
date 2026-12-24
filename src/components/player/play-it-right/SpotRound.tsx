import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PITCH } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import type { RoundOf } from '@/lib/library/curriculum'
import { PitchKey, PitchPicture } from './PitchPicture'
import { Reveal } from './Reveal'
import { Answered, Ask, End, Scene, Title } from './parts'
import { HIGH, NUMBER, RING, WIDE, numberPlaces, runTo } from './pitch'
import { useShuffled, type RoundProps } from './round'
import { RowButton } from '@/components/trak/standard'

/** TRAK-1000: find the spot. Three numbered places on the pitch; the one selected draws the run or the pass, then theirs
 *  and the best one say why. The places are real buttons over the drawing, each at least 44 px, named by their words. */
export function SpotRound({ round, topic, tacticalNote, onFinish, onNext }: RoundProps<RoundOf<'pitch'>>) {
  const { t } = useTranslation()
  const { pitch, options } = round
  const order = useShuffled(options.length)
  const numbers = useMemo(() => numberPlaces(pitch), [pitch])
  const [mine, setMine] = useState<number | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const answered = mine !== null
  // The place that was pressed is gone, so the focus goes to the answers, just before Next.
  useEffect(() => { if (answered) list.current?.focus({ preventScroll: true }) }, [answered])
  const shown = answered ? [...new Set([mine, 0])] : []
  const place = (i: number) => order.indexOf(i) + 1
  const tag = (i: number) => i === 0 ? t(mine === 0 ? 'playItRight:yourBestCall' : 'playItRight:bestCall') : t('playItRight:yourCall')

  return <>
    <Title>{round.title}</Title>
    <Scene lines={round.scene} />
    <Ask>{round.ask}</Ask>
    <div className="grid gap-2">
      <div className="relative">
        <PitchPicture pitch={pitch} run={answered ? runTo(pitch.moves === 'ball' ? pitch.ball : pitch.me, pitch.spots[mine]) : undefined}>
          {order.map(i => {
            const [x, y] = pitch.spots[i], [nx, ny] = numbers[i]
            // The best one is filled in, theirs has a whole ring, the third steps back.
            return <g key={i} data-place={place(i)} opacity={answered && !shown.includes(i) ? .4 : 1}>
              <circle cx={x} cy={y} r={RING} fill={answered && i === 0 ? PITCH.edge : PITCH.zone} stroke={PITCH.main} strokeWidth={.7}
                strokeDasharray={shown.includes(i) ? undefined : '2 1.4'} />
              <circle cx={nx} cy={ny} r={NUMBER} fill={PITCH.main} />
              <text x={nx} y={ny} dy="1.45" textAnchor="middle" fontSize={4.2} fontWeight={600} fill={PITCH.edge} style={{ fontFamily: 'inherit' }}>{place(i)}</text>
            </g>
          })}
        </PitchPicture>
        {!answered && order.map(i => <RowButton key={i} label={`${place(i)}. ${options[i].text}`} onClick={() => { setMine(i); onFinish() }}
          style={{ left: `${pitch.spots[i][0] / WIDE * 100}%`, top: `${pitch.spots[i][1] / HIGH * 100}%`, '--spot-focus': PITCH.main } as CSSProperties}
          className="absolute aspect-square w-[13.8%] min-w-11 -translate-x-1/2 -translate-y-1/2 rounded-full focus-visible:ring-4 focus-visible:ring-[var(--spot-focus)]" />)}
      </div>
      <PitchKey />
    </div>
    {answered && <Reveal className="grid gap-5">
      <ul ref={list} tabIndex={-1} aria-label={round.ask} className="m-0 grid list-none gap-2 p-0 focus:outline-none">
        {shown.map(i => <li key={i}><Answered tag={tag(i)} best={i === 0} place={place(i)} text={options[i].text} why={options[i].why} /></li>)}
      </ul>
      <End topic={topic} tacticalNote={tacticalNote} onNext={onNext} />
    </Reveal>}
    <p role="status" className="sr-only">{shown.map(i => `${tag(i)}: ${options[i].text}. ${options[i].why}`).join(' ')}</p>
  </>
}
