import { useId } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { MOMENT_PITCH as C } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import type { MomentPitch as Pitch } from '@/lib/match-moments'
import { usePlayerShirt } from '@/lib/player-shirt'
import { cn } from '@/lib/utils'

/** The mown stripes, also over the grass beside the pitch where the box is wider than the drawing. */
const STRIPES = Array.from({ length: 12 }, (_, i) => (i - 3) * 70)

const Player = ({ at: [x, y], fill }: { at: [number, number]; fill: string }) => <g transform={`translate(${x} ${y})`}>
  <circle cy={3} r={10} fill={C.shadow} /><circle r={9} fill={fill} stroke={C.edge} strokeWidth={1.6} /></g>

/** TRAK-1048: a match moment's half of a pitch, the goal at the top: you with your shirt number, both teams and the ball.
 *  Its words name the colours; the question under it says what is happening. `answered` adds the good choice's way.
 *  Never so high that a choice under it is off a phone or a laptop; `choices` under it: on the smallest phone its words
 *  stand beside it. TRAK-1104: also a ready-made job's drawing. */
export function MomentPitch({ pitch, answered, choices = false }: { pitch: Pitch; answered: boolean; choices?: boolean }) {
  const { t } = useTranslation()
  const shirt = usePlayerShirt(useAuth().user?.id).data?.shirt
  const { you: [x, y], opponents, mates, ball, pass, move } = pitch
  const tip = `moment-tip-${useId().replace(/:/g, '')}`
  const way = { fill: 'none', stroke: C.edge, strokeWidth: 2.5, strokeDasharray: '6 4', markerEnd: `url(#${tip})` }
  const who = [[t('playItRight:you'), C.you], [t('playItRight:yourTeam'), C.mate], [t('playItRight:otherTeam'), C.opponent]]
  return <div className={cn('grid gap-2', choices && '[@media(max-height:600px)]:grid-cols-[auto_1fr] [@media(max-height:600px)]:items-center [@media(max-height:600px)]:gap-3')}>
    <svg viewBox="0 0 344 190" role="img" aria-label={t('reflection:momentPitch')} className={cn('block max-h-[36vh] w-full rounded-2xl [@media(max-height:700px)]:max-h-[max(26vh,160px)]', choices && '[@media(max-height:600px)]:h-[112px] [@media(max-height:600px)]:w-auto')} style={{ background: C.grass }}>
      <defs><marker id={tip} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={5} markerHeight={5} orient="auto"><path d="M0 0L10 5L0 10Z" fill={C.edge} /></marker></defs>
      {STRIPES.map(left => <rect key={left} x={left} width={35} height={190} fill={C.stripe} />)}
      <g fill="none" stroke={C.line} strokeWidth={1.4}>
        <path d="M13 190V10H331V190M13 180H331M82 10V56H262V10M128 10V26H216V10M136 56Q172 92 208 56" />
        <circle cx={172} cy={180} r={39} /><circle cx={172} cy={42} r={1.5} />
      </g>
      {mates.map((at, i) => <Player key={i} at={at} fill={C.mate} />)}
      {opponents.map((at, i) => <Player key={i} at={at} fill={C.opponent} />)}
      {pass && <path d={pass} {...way} strokeWidth={2} strokeDasharray="5 4" />}
      {answered && <path data-move="" d={move} {...way} className="motion-safe:animate-arrive" />}
      <circle cx={x} cy={y} r={19} fill={C.youGlow} />
      <circle cx={x} cy={y} r={13.5} fill={C.you} stroke={C.youEdge} strokeWidth={1.8} />
      {shirt != null && <text x={x} y={y + 7} textAnchor="middle" fontSize={20} fill={C.youInk} className="font-kit">{shirt}</text>}
      <g transform={`translate(${ball.join(' ')})`}><circle r={5.8} fill={C.edge} stroke={C.ballInk} strokeWidth={1.6} /><path d="M-3 0L0-3L3-1L2 2L-2 2Z" fill={C.ballInk} /></g>
    </svg>
    {/* The picture's own words say the same. */}
    <ul aria-hidden="true" className={cn('m-0 flex list-none flex-wrap justify-center gap-x-4 gap-y-1 p-0 text-meta text-ink-2', choices && '[@media(max-height:600px)]:grid [@media(max-height:600px)]:justify-start')}>
      {who.map(([word, colour]) => <li key={word} className="flex items-center gap-1.5">
        <span className="size-2.5 rounded-full ring-1 ring-inset ring-ink-3" style={{ background: colour }} />{word}</li>)}
    </ul>
  </div>
}
