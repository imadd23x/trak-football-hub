import { playerLastName, shirtNumber, type Game } from './season'
import jersey from '@/components/player/art/jersey.webp'
import board from '@/components/player/art/clipboard.webp'

export function Mark() {
  return <span className="wordmark" aria-label="Trak">
    <svg viewBox="0 0 36 30" aria-hidden="true"><path fill="var(--orange)" d="M0 2h35l-4 7H0zm8 10h20l-4 7H8zm8 10h6l-4 7h-2z"/></svg>TRAK
  </span>
}

// A set of small, outlined football stickers, one per chapter.
export function Patch({ n }: { n: number }) {
  const ink = 'var(--pine)'
  const light = 'var(--paper)'
  return <svg viewBox="0 0 64 64" className="patch" aria-hidden="true" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    {[
      <g key="ball" transform="rotate(-16 32 32)">
        <circle cx="32" cy="32" r="24" fill={light}/>
        <path d="m32 20 12 9-5 13H25l-5-13zM24 10l8 4 8-4m14 12-4 9 5 5M45 51l-1-6-8 10M19 51l1-6 8 10M10 22l4 9-5 5" fill={ink}/>
        <path d="M32 21v-7m11 15 7 2m-11 9 5 5m-18-5-6 5m1-16-7 2"/>
        <path strokeWidth="3.4" stroke="var(--orange)" d="M20 7c-5 1-11 7-13 11m50 26-5 7"/>
      </g>,
      <g key="up">
        <path fill="#83dfbc" d="M8 53V40h11v13zm18 0V29h11v24zm18 0V18h11v35z"/>
        <path fill="#ffb668" d="M4 29 24 9l6 6L48 4l-2 12-5-3-12 10-6-6L9 34Z"/>
        <path d="M5 54h54"/>
      </g>,
      <g key="ticket" transform="rotate(-19 32 32)">
        <path fill="#a5caff" d="M5 14h54v13c-7 0-7 10 0 10v13H5V37c7 0 7-10 0-10z"/>
        <path d="M41 16v32" strokeDasharray="3 5"/>
        <path fill={light} d="m25 21 3 7 8 1-6 6 1 8-6-4-7 4 2-8-6-6 8-1z"/>
        <path d="M48 21v4m0 14v4"/>
      </g>,
      <g key="cone" transform="rotate(9 32 32)">
        <path d="m7 46 14-6h23l13 6v7l-25 5-25-5z" fill="#ff8556"/>
        <path d="M17 45 28 9q4-3 8 0l11 36q-14 6-30 0z" fill="#ff8548"/>
        <path fill={light} d="M25 19q7 3 14 0l3 9q-10 4-20 0zM20 36q12 4 24 0l2 5q-14 5-28 0z"/>
        <path d="M8 46q21 11 48 1M11 21v-8m-4 4h8M48 10l4-5m-2 12 7-1"/>
      </g>,
      <g key="note" transform="rotate(-12 32 32)">
        <path fill="#c7b3ff" d="M33 8C14 8 7 17 7 30q0 12 12 17l-3 10 14-7c16 1 27-7 27-21S47 8 33 8z"/>
        <path fill={ink} d="M19 22h9v9l-6 6-2-2 3-5h-4zm15 0h9v9l-6 6-2-2 3-5h-4z"/>
      </g>,
      <g key="flag">
        <path d="M4 56q22-8 43 1M22 53 15 8" strokeWidth="3.5"/>
        <path d="M16 12C27 2 43 22 55 10l-2 22C38 43 31 24 19 33z" fill="#ffe46f"/>
        <path d="m20 12 9-1 1 10-9 1zm10 10 10 2v9l-9-3zm10-7 10 1v9l-10-1z" strokeWidth="1" fill={ink}/>
        <circle cx="15" cy="7" r="3" fill="var(--orange)"/>
      </g>,
    ][n]}
  </svg>
}

export function Crest({ team = 'Riverside' }: { team?: Game['team'] | 'Riverside' }) {
  const home = team === 'Riverside'
  const base = home ? 'var(--pine)' : team === 'Hill Park' ? '#711f46' : team === 'Vale City' ? '#2347a0' : '#692d98'
  return <svg viewBox="0 0 80 90" aria-hidden="true" className="crest">
    <path d="M5 8 40 2l35 6v38Q73 73 40 87 7 73 5 46Z" fill={base} stroke="var(--paper)" strokeWidth="4"/>
    <path d="M11 14 40 9l29 5v31Q68 67 40 80 12 67 11 45Z" fill="none" stroke={home ? 'var(--orange)' : '#fff'} strokeWidth="2"/>
    <g fill="var(--paper)">
      <path d="m40 15 2 5 6 1-5 4 1 5-4-3-5 3 2-5-5-4 6-1z"/>
      {home ? <>
        <path d="M19 49q10-4 21 1t21 0v5q-10 5-21 0t-21-1zm6 10q6-3 15 1t15 1l-5 6q-5 1-12-2t-8-1zM21 45l14-14 6 6 7-8 12 15-13-6-6 6-7-6z"/>
      </> : <text x="40" y="61" fontFamily="Kit" fontSize="34" textAnchor="middle">{team.split(' ').map(w => w[0]).join('')}</text>}
    </g>
  </svg>
}

export function Scribble() {
  return <svg viewBox="0 0 315 26" preserveAspectRatio="none" aria-hidden="true" className="scribble"><path fill="currentColor" d="M3 18Q142-5 306 5L267 8l46 2Q155 9 13 26l20-6-31 3 8-4zM87 21Q174 8 255 13Z"/></svg>
}

export function Jersey() {
  return <svg className="jersey" viewBox="0 0 1254 1254" role="img" aria-label={`Riverside jersey, ${playerLastName}, number ${shirtNumber}`}>
    <image href={jersey} width="1254" height="1254" />
    <g textAnchor="middle" fontFamily="var(--kit)" fontWeight="800"
      fill="var(--paper)" stroke="var(--deep)" paintOrder="stroke">
      <text x="624" y="364" fontSize="168" letterSpacing="14" strokeWidth="11">
        {playerLastName.toUpperCase()}
      </text>
      <text transform={`translate(617 903) scale(${shirtNumber < 10 ? 1.22 : 0.9} 1)`} fontSize="610" strokeWidth="18">
        {shirtNumber}
      </text>
    </g>
  </svg>
}

export function Poster({ coach = false }: { coach?: boolean }) {
  return <div className="poster" aria-hidden="true">
    <svg viewBox="0 0 600 600" className="backprint" overflow="visible">
      <defs><pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><circle cx="3" cy="3" r="2.1" fill="currentColor"/></pattern></defs>
      <g stroke="currentColor" strokeWidth="2.4" opacity=".18" fill="none" transform="rotate(-25 300 300)">
        <path d="M-72 300h1012M315-150v970M-55 150v300h135V150zM-55 240v120H5V240z"/>
        <circle cx="315" cy="300" r="118"/><circle cx="315" cy="300" r="5" fill="currentColor"/>
      </g>
      <path d="m80 635 510-750h65L170 653zm125-12 471-714h60L250 621Z" className="print-stripes" opacity=".3"/>
      <circle cx="304" cy="301" r="219" className="print-sun"/>
      <path d="M32 368a254 250 0 0 1 364-275L269 234zm272 244a254 250 0 0 0 272-280z" fill="url(#dots)" opacity=".43"/>
      <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M43 472Q11 340 76 278T292 178Q474 96 522 154T485 346" strokeDasharray="10 14"/>
        <path d="m25 456 19 21 9-32M93 101l31 32m-1-34-30 37M513 426l24 27m3-28-32 28"/>
        <path d="M425 104q-10-23 10-26t14 16q-4 15-22 10M20 317q244-79 365-268" strokeWidth="3" opacity=".65"/>
      </g>
      <g fill="currentColor"><path d="m152 41 4 14 14 5-14 3-4 15-4-15-14-4 14-4zM551 237l5 18 18 4-18 5-5 20-5-20-20-5 20-4z"/></g>
    </svg>
    {coach ? <img draggable="false" alt="" src={board} /> : <Jersey/>}
  </div>
}

const moves = {
  switch: [[92,184], [170,119], [196,99], [303,47]],
  press: [[287,62], [226,128], [259,96], [287,62]],
  pass: [[65,159], [137,140], [151,127], [250,88]],
  turn: [[66,171], [145,121], [167,100], [222,51]],
} as const

export function Tactics({ move, reduced, run }: { move: NonNullable<Game['move']>, reduced: boolean, run: number }) {
  const coords = moves[move]
  const pressing = move === 'press'
  const path = 'M' + coords.map(p => p.join(',')).join(' L')
  const runner = pressing ? [[158,155],[174,144],[209,131],[233,107]] :
    [[coords[1][0]-24,coords[1][1]+10], [coords[1][0]-12,coords[1][1]-10],
     [coords[2][0]-12,coords[2][1]-10], [coords[2][0]+8,coords[2][1]-12]]
  const runPath = 'M' + runner.map(p=>p.join(',')).join(' L')
  const step = run ? (run-1)%4 : 3
  const moving = run>0 && !reduced
  const still = (point: readonly number[]) => moving ? undefined : 'translate(' + point.join(' ') + ')'
  const others = pressing ? [[62,97],[141,66],[287,62],[118,144],[226,128],[276,165]] :
    [coords[0],[90,88],[248,171],[214,136],[116,50],[193,54],coords[3]]
  return <svg key={run} viewBox="0 0 360 216" className="field" aria-label={`Illustration of the move. You’re number ${shirtNumber} in orange.`} role="img">
    <defs>
      <pattern id="grass" width="360" height="72" patternUnits="userSpaceOnUse"><rect width="360" height="36" fill="#ffffff" opacity=".045"/></pattern>
      <marker id="end" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto"><path fill="var(--lime)" d="M0 0 6 2.5 0 5Z"/></marker>
    </defs>
    <rect width="360" height="216" fill="url(#grass)"/>
    <path stroke="var(--paper)" strokeWidth="1.4" opacity=".48" fill="none" d="M12 10h336v196H12zM100 10v56h160V10m-120 0v21h80V10m-69 56q29 32 58 0m-74 140a45 45 0 0 1 90 0"/>
    <path d={path} fill="none" stroke="var(--lime)" strokeWidth="2" strokeDasharray="5 4" markerEnd="url(#end)"/>
    {others.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="7" stroke="#143d30" strokeWidth="1.4" fill={(pressing ? i===2 || i===4 || i===1 : i===1||i===3||i===5) ? '#95baff':'#ff905d'}/>)}
    <g transform={still(runner[step])}>
      <circle r="13" fill="var(--orange)" stroke="white" strokeWidth="2"/>
      <text fontSize="16" fontWeight="700" y="5" textAnchor="middle" fill="var(--pine)">{shirtNumber}</text>
      {moving && <animateMotion path={runPath} dur="3.2s" fill="freeze" calcMode="linear" keyTimes="0;0.36;0.62;1"/>}
    </g>
    <circle transform={still(coords[step])} r="4.5" fill="white" stroke="var(--pine)" strokeWidth="1.5">
      {moving && <animateMotion path={path} dur="3.2s" fill="freeze" calcMode="linear" keyTimes="0;0.36;0.62;1"/>}
    </circle>
  </svg>
}
