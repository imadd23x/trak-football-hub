import { useId, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { PITCH } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import type { Spot } from '@/lib/library/curriculum'
import { HIGH, WIDE, type Pitch } from './pitch'

/* TRAK-1000: the small pitch of Find the spot, in the Library's pitch colours (fixed: a pitch is green in every theme).
   Everyone differs in shape as well as colour: you a diamond, your team circles, the other team crosses, the ball small. */

const Me = () => <path d="M0-3.7L3.7 0L0 3.7L-3.7 0Z" fill={PITCH.extra} stroke={PITCH.edge} strokeWidth={.6} />
const Mate = () => <circle r={2.5} fill={PITCH.main} stroke={PITCH.edge} strokeWidth={.6} />
const Opponent = () => <><path d="M-2-2L2 2M2-2L-2 2" stroke={PITCH.edge} strokeWidth={2.4} strokeLinecap="round" />
  <path d="M-2-2L2 2M2-2L-2 2" stroke={PITCH.other} strokeWidth={1.4} strokeLinecap="round" /></>
const Ball = () => <><circle r={1.5} fill={PITCH.main} stroke={PITCH.edge} strokeWidth={.5} /><circle r={.55} fill={PITCH.edge} /></>
const At = ({ spot: [x, y], children }: { spot: Spot; children: ReactNode }) => <g transform={`translate(${x} ${y})`}>{children}</g>

/** The lines: the goal they attack is at the top, their own at the bottom; the middle of the pitch shows both. */
function Lines({ view }: { view: string }) {
  const box = (y: number, w: number, h: number) => <rect x={50 - w / 2} y={y} width={w} height={h} />
  return <g fill="none" stroke={PITCH.faint} strokeWidth={.5}>
    <rect x={2} y={2} width={96} height={76} />
    {view === 'attack' && <>{box(2, 48, 18)}{box(2, 24, 7)}<path d="M40 78a10 10 0 0 1 20 0" /></>}
    {view === 'defend' && <>{box(60, 48, 18)}{box(71, 24, 7)}<path d="M40 2a10 10 0 0 0 20 0" /></>}
    {view === 'mid' && <>{box(2, 48, 12)}{box(66, 48, 12)}<path d="M2 40H98" /><circle cx={50} cy={40} r={8} /></>}
    <g fill={PITCH.main} stroke="none">
      {view !== 'defend' && <rect x={44} y={.5} width={12} height={1.5} />}
      {view !== 'attack' && <rect x={44} y={78} width={12} height={1.5} />}
    </g>
  </g>
}

/** `run` draws the way they went: from you, or from the ball. `children` are the three places, under the players. */
export function PitchPicture({ pitch, run, children }: { pitch: Pitch; run?: [Spot, Spot]; children: ReactNode }) {
  const { t } = useTranslation()
  const reduced = useReducedMotion()
  const head = `spot-run-${useId().replace(/:/g, '')}`
  return <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label={t('playItRight:pitch')} className="block w-full rounded-2xl" style={{ background: PITCH.grass }}>
    <defs><marker id={head} markerWidth={5} markerHeight={5} refX={3} refY={2} orient="auto"><path d="M0 0L4 2L0 4Z" fill={PITCH.main} /></marker></defs>
    <Lines view={pitch.view} />
    {children}
    {run && <motion.path data-run="" d={`M${run[0].join(' ')}L${run[1].join(' ')}`} fill="none" stroke={PITCH.main} strokeWidth={1} markerEnd={`url(#${head})`}
      initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: motionTokens.duration.considered, ease: [...motionTokens.ease.enter] }} />}
    {pitch.mates.map((spot, i) => <At key={i} spot={spot}><Mate /></At>)}
    {pitch.opponents.map((spot, i) => <At key={i} spot={spot}><Opponent /></At>)}
    <At spot={pitch.me}><Me /></At>
    <At spot={pitch.ball}><Ball /></At>
  </svg>
}

/** Who is who, under the pitch. */
export function PitchKey() {
  const { t } = useTranslation()
  const who = [[t('playItRight:you'), <Me />], [t('playItRight:yourTeam'), <Mate />], [t('playItRight:otherTeam'), <Opponent />], [t('playItRight:ball'), <Ball />]] as const
  return <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px] text-ink-2">
    {who.map(([word, mark]) => <li key={word} className="flex items-center gap-1.5">
      <svg viewBox="-4.5 -4.5 9 9" aria-hidden="true" className="size-5 rounded-md" style={{ background: PITCH.grass }}>{mark}</svg>{word}</li>)}
  </ul>
}
