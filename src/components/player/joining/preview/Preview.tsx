import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { IconButton } from '@/components/trak/standard'
import { PREVIEW_PHONE } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import { BEATS } from './beats'
import { HomeScene } from './HomeScene'
import { PlanScene } from './PlanScene'

/* TRAK-1050 (Player onboarding 6/11, index TRAK-1044): what a player opens Trak for, on the phone drawn on the welcome,
   played like a screen recording: Home with the next match, then its Game plan. The app's own cards draw it, so it stays
   as the app looks, in the player's look and language. Loaded on its own (Welcome). */

/** The drawn screen's width. It is scaled to the frame, so its words and spaces keep a phone's proportions. */
const WIDTH = 344
/** A phone's text sizes, also on a laptop, whose own are larger (src/index.css). The match's start is smaller than on Home,
 *  so the day and the time are on one line and who it is against shows over the welcome's panel. */
const PHONE_TEXT = { '--size-note': '12px', '--size-meta': '13px', '--size-caption': '14px', '--size-body': '15px', '--size-kit-row': '22px', '--size-kit-hero': '60px' } as CSSProperties
const READ = { you: '[data-you]', job: '[aria-labelledby="your-job"]' }
const ON_CASE = { background: PREVIEW_PHONE.case, color: PREVIEW_PHONE.word }
const PANEL = motionTokens.spring.smooth

export default function Preview() {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const [playing, setPlaying] = useState(!still)
  const [at, setAt] = useState(0)
  const { ms, see, tap, sheet, read } = BEATS[at]
  const drawn = useRef<HTMLDivElement>(null), home = useRef<HTMLDivElement>(null), plan = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const frame = drawn.current!
    const fit = () => frame.style.setProperty('--k', `${frame.clientWidth / WIDTH}`)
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

  // As a thumb would scroll: Home until the button about to be pressed shows, what is open to the part being read.
  useEffect(() => {
    const behavior = still ? 'auto' as const : 'smooth' as const
    if (!sheet) scroll(home.current!, see && `[data-see="${see}"]`, 'shows', behavior)
    else scroll(plan.current!, read && READ[read], 'first', read ? behavior : 'auto')
  }, [see, sheet, read, still])

  return <>
    <div ref={drawn} role="img" aria-label={t('reflection:previewShows')} className="absolute inset-x-0 bottom-0 top-[30px] overflow-hidden">
      {/* Nothing on it can be pressed or reached: it is a picture. */}
      <div {...{ inert: '' }} className="absolute left-0 top-0 origin-top-left overflow-hidden" style={{ ...PHONE_TEXT, width: WIDTH, height: 'calc(100% / var(--k, 1))', transform: 'scale(var(--k, 1))' }}>
        <div ref={home} className="h-full overflow-hidden"><HomeScene tapped={tap ? see : undefined} /></div>
        <motion.div className="absolute inset-0 bg-pitch/50" initial={false} animate={{ opacity: sheet ? 1 : 0 }} transition={still ? { duration: 0 } : PANEL} />
        <motion.div data-sheet="plan" data-open={sheet === 'plan' ? '' : undefined} className="absolute inset-x-0 bottom-0 top-5 overflow-hidden rounded-t-2xl bg-ground"
          initial={false} animate={{ y: sheet === 'plan' ? '0%' : '103%' }} transition={still ? { duration: 0 } : PANEL}>
          <span className="absolute inset-x-0 top-0 z-10 grid h-5 place-items-center bg-ground"><span className="h-1 w-9 rounded-full bg-line-strong" /></span>
          <div ref={plan} className="h-full overflow-hidden"><PlanScene /></div>
        </motion.div>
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

/** Scrolls what the drawn screen shows until `part` just `shows` at the bottom, or is `first` under the sheet's handle; to
 *  the top with no part. */
function scroll(box: HTMLElement, part: string | undefined, to: 'shows' | 'first', behavior: 'auto' | 'smooth') {
  const mark = part && box.querySelector(part)
  if (!mark) return box.scrollTo({ top: 0, behavior })
  // On the screen everything is drawn smaller than it is laid out.
  const drawn = box.getBoundingClientRect(), own = mark.getBoundingClientRect(), k = drawn.width / box.offsetWidth || 1
  box.scrollTo({ top: box.scrollTop + (to === 'first' ? (own.top - drawn.top) / k - 24 : Math.max(0, (own.bottom - drawn.bottom) / k + 16)), behavior })
}
