import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { Pause, Play } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { IconButton } from '@/components/trak/standard'
import { PREVIEW_PHONE } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import { BEATS, READ, type Beat, type Sheet } from './beats'
import { EvaluationScene } from './EvaluationScene'
import { HomeScene } from './HomeScene'
import { PlanScene } from './PlanScene'
import { ReportScene } from './ReportScene'

/* TRAK-1050 (Player onboarding 6/11, index TRAK-1044): what a player opens Trak for, on the phone drawn on the welcome,
   played like a screen recording: Home, with the Game plan, the Coach's Evaluation and the report opening over it
   (TRAK-1051). The app's own cards draw it, so it stays as the app looks, in the player's look and language. Loaded on its
   own (Welcome). */

/** The drawn screen: scaled to the frame, so its words and spaces keep a phone's proportions. It is a small phone's width,
 *  or as much wider as a short frame needs to show this much of its height. */
const WIDTH = 344, HEIGHT = 256
/** A phone's text sizes, also on a laptop, whose own are larger (src/index.css). The kit lettering is smaller than on Home:
 *  the match's day and time are on one line, and the season's four counts fit a short frame. */
const PHONE_TEXT = { '--size-note': '12px', '--size-meta': '13px', '--size-caption': '14px', '--size-body': '15px', '--size-title': '28px', '--size-kit-row': '22px', '--size-kit-card': '36px', '--size-kit-hero': '60px' } as CSSProperties
/** What opens over Home. The report's story fills the screen; the others are a sheet with a handle. */
const SHEETS: [Sheet, ComponentType, full?: boolean][] = [['plan', PlanScene], ['evaluation', EvaluationScene], ['report', ReportScene, true]]
const ON_CASE = { background: PREVIEW_PHONE.case, color: PREVIEW_PHONE.word }
const PANEL = motionTokens.spring.smooth

export default function Preview() {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const [playing, setPlaying] = useState(!still)
  const [at, setAt] = useState(0)
  const { ms, at: part, see, tap, sheet, read, did, up } = BEATS[at]
  const drawn = useRef<HTMLDivElement>(null), home = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = drawn.current!
    const fit = () => {
      const width = Math.max(WIDTH, frame.clientWidth * HEIGHT / (frame.clientHeight || Infinity))
      frame.style.setProperty('--w', `${width}px`)
      frame.style.setProperty('--k', `${frame.clientWidth / width}`)
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(frame)
    return () => watch.disconnect()
  }, [])

  // The next moment, once this one has had its time; it waits while the page isn't on the screen.
  useEffect(() => {
    if (!playing) return
    let timer = 0
    const wait = () => { timer = window.setTimeout(() => (document.hidden ? wait() : setAt((at + 1) % BEATS.length)), ms) }
    wait()
    return () => window.clearTimeout(timer)
  }, [playing, at, ms])

  useEffect(() => {
    scroll(home.current!, { first: part && `[data-part="${part}"]`, shows: see && `[data-see="${see}"]`, room: 12 }, !still)
  }, [part, see, still])

  return <>
    <div ref={drawn} role="img" aria-label={t('reflection:previewShows')} className="absolute inset-x-0 bottom-0 top-[30px] overflow-hidden">
      {/* Nothing on it can be pressed or reached: it is a picture. */}
      <div {...{ inert: '' }} className="absolute left-0 top-0 origin-top-left overflow-hidden" style={{ ...PHONE_TEXT, width: `var(--w, ${WIDTH}px)`, height: 'calc(100% / var(--k, 1))', transform: 'scale(var(--k, 1))' }}>
        <div ref={home} className="h-full overflow-hidden"><HomeScene tapped={tap ? see : undefined} did={did} up={up} /></div>
        <motion.div className="absolute inset-0 bg-pitch/50" initial={false} animate={{ opacity: sheet ? 1 : 0 }} transition={still ? { duration: 0 } : PANEL} />
        {SHEETS.map(([name, Scene, full]) => <Over key={name} name={name} full={full} open={sheet === name} read={read} still={!!still}><Scene /></Over>)}
      </div>
    </div>
    <p className="absolute left-1/2 top-[7px] m-0 -translate-x-1/2 rounded-full px-3 text-note font-semibold leading-4" style={ON_CASE}>{t('reflection:preview')}</p>
    {/* 44 px to press, drawn as a small round button in the corner. */}
    <IconButton label={t(playing ? 'reflection:previewPause' : 'reflection:previewPlay')} onClick={() => setPlaying(!playing)}
      className="absolute right-0 top-0 hover:bg-transparent">
      <span className="-mt-3.5 grid size-5 place-items-center rounded-full" style={ON_CASE}>
        {playing ? <Pause size={11} fill="currentColor" aria-hidden="true" /> : <Play size={11} fill="currentColor" aria-hidden="true" />}
      </span>
    </IconButton>
  </>
}

/** What is open over Home, or waits under it. It opens at its top; then `read` comes up. */
function Over({ name, full, open, read, still, children }: { name: Sheet; full?: boolean; open: boolean; read?: Beat['read']; still: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) scroll(box.current!, { ...(read && READ[read]), room: full ? 12 : 24 }, !!read && !still) }, [open, read, full, still])
  return <motion.div data-sheet={name} data-open={open ? '' : undefined} className={`absolute inset-x-0 bottom-0 overflow-hidden bg-ground ${full ? 'top-0' : 'top-5 rounded-t-2xl'}`}
    initial={false} animate={{ y: open ? '0%' : '103%' }} transition={still ? { duration: 0 } : PANEL}>
    {!full && <span className="absolute inset-x-0 top-0 z-10 grid h-5 place-items-center bg-ground"><span className="h-1 w-9 rounded-full bg-line-strong" /></span>}
    <div ref={box} className="h-full overflow-hidden">{children}</div>
  </motion.div>
}

/** Scrolls what the drawn screen shows, as a thumb would: the part named `first` to its top, with some `room`
 *  over it (a sheet has its handle there), or the very top with none; then on until what `shows` names is on the screen. */
function scroll(box: HTMLElement, { first, shows, room }: { first?: string; shows?: string; room: number }, smooth: boolean) {
  // On the screen everything is drawn smaller than it is laid out.
  const drawn = box.getBoundingClientRect(), k = drawn.width / box.offsetWidth || 1
  const edge = (part: string | undefined, side: 'top' | 'bottom') => {
    const mark = part && box.querySelector(part)
    return mark ? box.scrollTop + (mark.getBoundingClientRect()[side] - drawn.top) / k : 0
  }
  box.scrollTo({ top: Math.max(0, edge(first, 'top') - room, edge(shows, 'bottom') + 12 - box.clientHeight), behavior: smooth ? 'smooth' : 'auto' })
}
