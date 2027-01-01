import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ArrowRight, Check, Play, RotateCcw, Star } from 'lucide-react'
import { PINE_BANDS } from '@/lib/types'
import { Crest, Patch, Poster, Scribble, Tactics } from './art'
import { playerName, shirtNumber, type Band, type Report, type Game } from './season'

export function Kicker({ children }: { children: React.ReactNode }) {
  return <div className="kicker"><i aria-hidden="true"/>{children}</div>
}

export function Cover({ report }: { report: Report }) {
  return <>
    <div className="intro">
      <Kicker>{report.period}</Kicker>
      <h1>Your game,<br/><span>Alex.<Scribble/></span></h1>
      <p className="deck">{report.lead}</p>
    </div>
    <Poster/>
  </>
}

const height: Record<Band, number> = { Developing: 98, Steady: 76, Good: 54, Exceptional: 32 }
export function BandLabel({ word }: { word: Band }) {
  return <span className="band"><i style={{ background: PINE_BANDS[word].color }}/>{word}</span>
}
function Timeline({ area, days }: { area: Report['areas'][number], days: string[] }) {
  const xs = days.length === 3 ? [53, 191, 329] : [60, 322]
  const line = area.marks.map((m,i) => xs[i] + ',' + height[m]).join(' ')
  return <svg className="timeline" viewBox="0 0 382 148" role="img" aria-label={area.name + ' ' + area.marks.map((m,i) => days[i] + ' ' + m).join(', ')}>
    <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#51b891" stopOpacity=".3"/><stop offset="1" stopColor="#51b891" stopOpacity=".01"/></linearGradient></defs>
    {[32,54,76,98].map(y=><path key={y} d={'M15 '+y+'h352'} stroke="var(--pine)" opacity=".14" strokeDasharray="3 5"/>)}
    <polygon points={xs[0]+',121 '+line+' '+xs.at(-1)+',121'} fill="url(#fade)"/>
    <polyline points={line} stroke="var(--pine)" strokeWidth="3" fill="none"/>
    {area.marks.map((m,i) => <g key={i} transform={'translate('+xs[i]+','+height[m]+')'}>
      <text y="-16" fontWeight="700">{m}</text>
      <circle r="7" fill={PINE_BANDS[m].color} stroke="white" strokeWidth="3"/>
      <text y={140-height[m]}>{days[i]}</text>
    </g>)}
  </svg>
}

export function Progress({ report }: { report: Report }) {
  const [active, select] = useState(0)
  const skill = report.areas[active]
  return <>
    <div className="intro">
      <Kicker>How you’re growing</Kicker>
      <div key={active} className="reveal" aria-live="polite"><h1>{skill.line}</h1><p className="deck">{skill.cue}</p></div>
      <div className="overall">Overall <span>{report.previous}</span><ArrowRight size={17}/><strong>{report.overall}</strong></div>
    </div>
    <div className="insight">
      <div className="chartTitle"><b>{skill.name} progress</b><Patch n={1}/></div>
      <Timeline key={active} area={skill} days={report.days}/>
      <div className="skills" role="group" aria-label="Choose a skill to explore">
        {report.areas.map((a,i) => {
          const current = a.marks.at(-1)!
          const delta = height[a.marks.at(-2)!] - height[current]
          const Trend = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : ArrowRight
          return <button key={a.name} aria-pressed={active === i} onClick={()=>select(i)}>
            <span>{a.name}<Trend size={17} aria-label={delta > 0 ? 'up' : delta < 0 ? 'down' : 'steady'}/></span>
            <BandLabel word={current}/>
          </button>
        })}
      </div>
    </div>
  </>
}

function result(g: Game) {
  return g.score[0] > g.score[1] ? 'Win' : g.score[0] < g.score[1] ? 'Loss' : 'Draw'
}
function Score({ game }: { game: Game }) {
  return <div className="score">
    <div><Crest/>Riverside</div>
    <div className="digits"><b>{game.score[0]}<span>–</span>{game.score[1]}</b><small>{result(game)}</small></div>
    <div><Crest team={game.team}/>{game.team}</div>
  </div>
}

export function Matches({ report }: { report: Report }) {
  const [gameIndex, select] = useState(0)
  const [run, replay] = useState(0)
  const game = report.games[gameIndex]
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return <>
    <div className="intro">
      <Kicker>Matchdays</Kicker>
      <h1>On the pitch.</h1>
      <div className="fixtures" role="group" aria-label="Select a fixture">
        {report.games.map((g,i) => <button key={g.team} aria-pressed={i===gameIndex} onClick={()=>{ select(i); replay(0) }}>
          <span>{g.date}</span><strong>{g.team}</strong>
        </button>)}
      </div>
      <div className="matchCopy reveal" key={gameIndex} aria-live="polite">
        <h2>{game.task ?? 'From the sidelines'}</h2>
        <p>{game.moment}</p>
        {game.outcome && <div className="outcome"><strong>{game.outcome}</strong><span>{game.performance}</span></div>}
      </div>
    </div>
    <div className="matchTicket" key={game.team}>
      <div className="ticketMeta"><span>{game.date} 2026</span><span>{game.at} match</span></div>
      <Score game={game}/>
      {game.move ? <>
        <Tactics move={game.move} run={run} reduced={reduced}/>
        <button className="play" onClick={()=>replay(run+1)}>
          {reduced ? <><ArrowRight size={16}/>{run ? 'Move step ' + ((run-1)%4+1) + ' of 4' : 'Step through the move'}</>
            : run ? <><RotateCcw size={16}/>Replay the move</> : <><Play size={16} fill="currentColor"/>Watch the move</>}
        </button>
      </> : <div className="bench"><Patch n={2}/><b>Didn’t play</b><span>No individual rating</span></div>}
    </div>
  </>
}

export function Effort({ report }: { report: Report }) {
  return <div className="effort">
    {([['Training sessions', report.sessions], ['Home practices', report.practices]] as const).map(([label, [done, total]]) =>
      <div key={label}><b>{done}<small> / {total}</small></b><span>{label}</span>
        <div className="marks" aria-hidden="true">{Array.from({length: total}, (_, i)=><i key={i} data-hit={i<done}/>)}</div>
      </div>)}
  </div>
}

export function Perspectives({ objective }: { objective: Report['objectives'][number] }) {
  return <div className="voices">
    <span><small>Coach Maya</small><strong>{objective.coach}</strong></span>
    <span><small>You</small><strong>{objective.you}</strong></span>
  </div>
}

export function Training({ report }: { report: Report }) {
  const [selected, select] = useState(0)
  return <>
    <div className="intro">
      <Kicker>Training &amp; practice</Kicker>
      <h1>Putting in the work.</h1>
      <Effort report={report}/>
      <p className="trainingLine"><strong>{report.drill}.</strong> {report.training}</p>
    </div>
    <div className="goals">
      <div className="chartTitle"><b>Your two goals</b><Patch n={3}/></div>
      {report.objectives.map((o,i) => <div className="goal" key={o.title}>
        <button aria-expanded={selected===i} onClick={()=>select(selected === i ? 1-i : i)}>
          <span>0{i+1}</span>{o.title}<span className="expand">{i===selected?'−':'+'}</span>
        </button>
        {selected === i && <div className="reveal"><Perspectives objective={o}/><p>{o.tip}</p></div>}
      </div>)}
    </div>
  </>
}

export function Note({ report }: { report: Report }) {
  return <>
    <div className="intro">
      <Kicker>A note from your coach</Kicker>
      <h1 className="quote">“{report.quote}”</h1>
      <div className="signed"><svg viewBox="0 0 182 60" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 46C11 14 29-2 24 20S20 49 34 25Q55-15 48 17T49 46Q54 42 58 34M70 30Q64 23 57 38T68 36L74 28Q65 54 85 33T89 37Q81 48 100 30C104 23 92 55 80 57S95 34 114 29Q97 49 116 35L122 28Q108 53 142 30M45 53Q115 41 176 40"/>
      </svg><span>Maya Reed<br/><small>Head coach, Riverside U16</small></span></div>
    </div>
    <Poster coach/>
  </>
}

export function Next({ report, choice, choose }: { report: Report, choice: number | null, choose: (n: number) => void }) {
  return <>
    <div className="intro">
      <Kicker>{report.next}</Kicker>
      <h1>What’s next, Alex?</h1>
      <p className="deck">Both goals are yours. Choose one to put on your card for the next session.</p>
      <div className="homework"><Patch n={3}/><div><strong>Practice at home</strong><p>{report.homework}</p></div></div>
    </div>
    <div className="focuses">
      <div className="chartTitle"><b>My first focus</b><Patch n={5}/></div>
      {report.focuses.map((f,i)=><button key={i} aria-pressed={choice===i} onClick={()=>choose(i)}>
        <span className="tick">{choice===i && <Check size={16}/>}</span>
        <span><strong>{f.title}</strong><span>{f.tip}</span></span>
      </button>)}
      <div className="saved" role="status">{choice!==null && <><Star size={17} fill="currentColor"/> Added to your player card</>}</div>
    </div>
  </>
}

export function FullReport({ report, jump }: { report: Report, jump: (n: number) => void }) {
  return <div className="summary">
    <div className="summaryHead"><div><Kicker>{report.period}</Kicker><h1>{playerName}</h1><p>Riverside FC · U16 · Midfielder · #{shirtNumber}</p></div><Poster/></div>
    <div className="statement"><Patch n={4}/><div><q>{report.quote}</q><p>Coach Maya Reed</p></div></div>
    <div className="sheetGrid">
      <section><h2>Progress <button onClick={()=>jump(1)}>Explore <ArrowUpRight size={16}/></button></h2>
        <div className="summaryRow"><b>Overall</b><span>{report.previous} →</span><BandLabel word={report.overall}/></div>
        {report.areas.map(a=><div key={a.name} className="summaryRow"><b>{a.name}</b><span>{a.marks.at(-2)} →</span><BandLabel word={a.marks.at(-1)!}/></div>)}
      </section>
      <section><h2>Training <button onClick={()=>jump(3)}>Your goals <ArrowUpRight size={16}/></button></h2>
        <Effort report={report}/><p><b>{report.drill}.</b> {report.training}</p>
      </section>
      <section><h2>Matchdays <button onClick={()=>jump(2)}>See matches <ArrowUpRight size={16}/></button></h2>
        <p>You played in {report.games.filter(g=>g.task).length} of {report.games.length} matches.</p>
        {report.games.map(g=><div key={g.team} className="summaryGame">
          <div><Crest team={g.team}/><div><b>{g.team}</b><small>{g.date} · {g.at}</small></div><b>{g.score.join(' – ')}</b></div>
          <p>{g.moment}</p>
          {g.performance && <small>Coach’s verdict · {g.performance}</small>}
        </div>)}
      </section>
      <section><h2>What you worked on</h2>
        {report.objectives.map(o=><div key={o.title} className="summaryGoal"><strong>{o.title}</strong><Perspectives objective={o}/><p>{o.tip}</p></div>)}
      </section>
      <section><h2>Next up <button onClick={()=>jump(5)}>Choose a focus <ArrowUpRight size={16}/></button></h2><p>{report.next}</p>
        {report.focuses.map(f => <p key={f.title}><strong>{f.title}.</strong> {f.tip}</p>)}<p><b>At home</b> · {report.homework}</p>
      </section>
    </div>
  </div>
}
