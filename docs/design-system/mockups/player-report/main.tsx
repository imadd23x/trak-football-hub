import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Maximize2, Minimize2, Monitor, RotateCcw, Smartphone, X, IdCard, List } from 'lucide-react'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { Cover, Progress, Matches, Training, Note, Next, FullReport, BandLabel } from './chapters'
import { Mark, Patch, Crest, Jersey } from './art'
import { chapters, playerName, reports, shirtNumber, type Report } from './season'
import './story.css'

type Sheet = 'archive' | 'contents' | 'card'
const pad = (value: number) => String(value + 1).padStart(2, '0')

function Modal({ title, close, children }: { title: string, close: () => void, children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const node = dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog ref={dialog} aria-label={title} onCancel={close} onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div className="modalInner">
      <header><h2>{title}</h2><button className="round" aria-label="Close" onClick={close}><X size={20}/></button></header>
      {children}
    </div>
  </dialog>
}

function Card({ report, choice }: { report: Report, choice: number | null }) {
  return <div className="playerCard">
    <div className="cardTop"><Crest/><Jersey/></div>
    <div className="cardInfo"><h2>{playerName}</h2><p>Midfielder · Riverside U16</p>
      <div className="cardBands">{report.areas.map(a=><div key={a.name}><small>{a.name}</small><BandLabel word={a.marks.at(-1)!}/></div>)}</div>
      {choice!==null && <div className="cardTarget"><Patch n={5}/><div><small>My next focus</small><b>{report.focuses[choice].title}</b></div></div>}
    </div>
  </div>
}

export function App() {
  const [reportIndex, setReport] = useState(0)
  const [chapter, setChapter] = useState(0)
  const [modal, showModal] = useState<Sheet | null>(null)
  const [isFull, setFull] = useState(false)
  const [preview, setPreview] = useState(location.hash === '#phone')
  const [viewport, setViewport] = useState(window.innerHeight)
  useEffect(() => {
    const resize = () => setViewport(window.innerHeight)
    window.addEventListener('resize',resize)
    return () => window.removeEventListener('resize',resize)
  }, [])
  const [focuses, setFocuses] = useState<(number|null)[]>(reports.map(()=>null))
  const [expanded, setExpanded] = useState(false)
  const report = reports[reportIndex]
  const scroll = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const swipe = useRef<{ x: number, y: number } | null>(null)
  const last = chapter === chapters.length-1
  function go(index: number) {
    if(index<0 || index>=chapters.length) return
    showModal(null)
    setFull(false)
    setChapter(index)
  }
  function open(index: number) {
    setReport(index)
    go(0)
  }
  useEffect(()=>{
    scroll.current?.scrollTo({top:0})
    window.scrollTo({top:0})
    if (isFull || chapter) frame.current?.focus({ preventScroll:true })
    document.title = 'TRAK · ' + report.month + ' · ' + (isFull ? 'Full report' : chapters[chapter])
  }, [chapter, isFull, report, preview])
  useEffect(()=>{
    function keys(e: KeyboardEvent) {
      if(modal || e.metaKey || e.ctrlKey || e.altKey) return
      if(e.key==='Escape'){
        if (isFull) setFull(false)
        else if (expanded) setExpanded(false)
        else if (preview) setPreview(false)
      } else if(!isFull && ['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault()
        go(chapter+(e.key==='ArrowRight'?1:-1))
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>window.removeEventListener('keydown',keys)
  })
  const slides = [
    <Cover report={report}/>, <Progress report={report}/>, <Matches report={report}/>,
    <Training report={report}/>, <Note report={report}/>,
    <Next report={report} choice={focuses[reportIndex]} choose={i=>setFocuses(focuses.map((x,n)=>n===reportIndex ? i : x))}/>,
  ]
  const nextLabel = ['Start my story','Matchdays','Training','Coach’s note','Up next','See my card'][chapter]
  const nav = <>{chapters.map((name, i)=>
    <button key={name} onClick={()=>go(i)} aria-current={i===chapter?'step':undefined} data-read={i < chapter}>
      <Patch n={i}/><span><small>{pad(i)}</small>{name}</span>
    </button>)}</>
  return <div className={'studio' + (preview?' phone':'') + (expanded?' expanded':'')}>
    {preview && <button className="return" onClick={()=>setPreview(false)}><Monitor size={17}/> Desktop view</button>}
    <div className="device" style={{ '--scale': Math.min(1, (viewport-74)/858) } as React.CSSProperties}><div className="scroll" ref={scroll}>
      <div className={'app' + (isFull?' full':'')}>
        <header className="masthead">
          <Mark/>
          <button className="archive" aria-haspopup="dialog" onClick={()=>showModal('archive')}>{report.month} report <ChevronDown size={16}/></button>
          <div className="tools">
            <button className="iconOnly preview" title="Phone preview" aria-label="Phone preview" onClick={()=>{setPreview(true);setExpanded(false)}}><Smartphone size={19}/></button>
            <button className="iconOnly expandView" title={expanded?'Exit focus mode':'Focus mode'} aria-label={expanded?'Exit focus mode':'Focus mode'} onClick={()=>setExpanded(!expanded)}>
              {expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}
            </button>
            <button className="paperButton" onClick={()=>setFull(!isFull)}>
              {isFull?<ArrowLeft size={17}/>:<BookOpen size={17}/>}{isFull?'Back to story':'Full report'}
            </button>
            <button className="shirt" aria-label="My player card" title="My player card" onClick={()=>showModal('card')}><ShirtBadge shirt={shirtNumber} name={playerName}/></button>
          </div>
        </header>
        <main ref={frame} tabIndex={-1} aria-label={isFull?'Full report':chapters[chapter]}>
          {isFull ? <>
            <FullReport report={report} jump={go}/>
            <button className="primary backStory" onClick={()=>setFull(false)}><ArrowLeft size={18}/>Back to my story</button>
          </> : <>
            <nav className="tracks" aria-label="Story progress">
              {chapters.map((name,i)=><button key={i} aria-label={name} onClick={()=>go(i)} aria-current={i===chapter?'step':undefined} data-done={i<=chapter}><span/></button>)}
            </nav>
            <div key={report.month+chapter} className={'slide chapter'+chapter}
              onTouchStart={e=>{swipe.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null}}
              onTouchCancel={()=>{swipe.current=null}}
              onTouchEnd={e=>{
                if(!swipe.current) return
                const dx=e.changedTouches[0].clientX-swipe.current.x, dy=e.changedTouches[0].clientY-swipe.current.y
                if(Math.abs(dx)>55 && Math.abs(dx)>1.6*Math.abs(dy)) go(chapter+(dx<0?1:-1))
                swipe.current=null
              }}>
              {slides[chapter]}
              <div className="actions">
                {chapter>0 && <button className="round back" aria-label="Previous chapter" onClick={()=>go(chapter-1)}><ArrowLeft size={21}/></button>}
                <button className="primary" onClick={()=>last?showModal('card'):go(chapter+1)}>
                  {nextLabel}{last?<IdCard size={21}/>:<ArrowRight size={21}/>}
                </button>
                {last && <button className="round back" onClick={()=>go(0)} aria-label="Replay story"><RotateCcw size={20}/></button>}
              </div>
            </div>
            <nav className="chapters" aria-label="Chapters">{nav}</nav>
            <button className="contents" onClick={()=>showModal('contents')} aria-haspopup="dialog"><List size={18}/> {chapters[chapter]} <span>{pad(chapter)} / 06</span></button>
            <div className="sr" role="status">{'Chapter ' + (chapter+1) + ' of 6, ' + chapters[chapter]}</div>
          </>}
        </main>
      </div>
      {modal && <Modal title={{archive:'My reports', card:'My player card', contents:'Chapters'}[modal]} close={()=>showModal(null)}>
        {modal==='contents' && <div className="jump">{nav}</div>}
        {modal==='archive' && reports.map((r,i)=>
          <button key={r.month} className="reportRow" onClick={()=>open(i)}>
            <Patch n={i===0?0:2}/><span><b>{r.month} report</b><small>{r.period}</small></span>
            {i===reportIndex?<Check size={20} aria-label="Selected"/>:<ArrowRight size={19}/>}
          </button>)}
        {modal==='card' && <><Card report={report} choice={focuses[reportIndex]}/>
          <button className="primary" onClick={()=>{showModal(null);setFull(true)}}>Full report <BookOpen size={18}/></button></>}
      </Modal>}
    </div></div>
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)
