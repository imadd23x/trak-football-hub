import { useEffect, useRef } from 'react'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { RESULT_COLOURS } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import type { DayState } from './ReportDayList'
import { STATE_WORD, stepFrom } from './report-steps'

/* TRAK-905 (Reports, rethought 1/4; Imad 18 Dec, mockup signed off): a player's report opens on its own, with every
   player of the day along the top. The ring says where each is: grey to do, a green tick once ready, faded once sent.
   A face, the two arrows or (on a laptop) the left and right keys move between those still to send. */

type Player = { id: string; name: string }

const surname = (name: string) => name.trim().split(/\s+/).at(-1) ?? name
// The bright green of a win (TRAK-900), with its dark tick: the mockup's ready ring.
const READY = RESULT_COLOURS.W
const RING = {
  todo: '0 0 0 2px rgb(var(--t-ground)), 0 0 0 4px rgb(var(--t-line))',
  ready: `0 0 0 2px rgb(var(--t-ground)), 0 0 0 4px ${READY.background}`,
  sent: 'none',
  open: '0 0 0 2px rgb(var(--t-ground)), 0 0 0 5px rgb(var(--t-you))',
}
// As the line-up's arrows (LineUpAndJobs).
const ARROW = 'grid size-10 place-items-center rounded-full border border-line bg-surface text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
// Arrow keys belong to whatever has the focus when it uses them itself.
const KEEPS_ARROWS = 'input, textarea, select, [role="slider"], [role="radio"], [role="radiogroup"], [role="tab"], [role="listbox"], [contenteditable="true"]'

export function ReportRail({ players, stateOf, openId, onOpen }: {
  players: Player[]
  stateOf: (id: string) => DayState
  openId: string
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation()
  const rail = useRef<HTMLUListElement>(null)
  const step = (by: -1 | 1) => { const to = stepFrom(players, stateOf, openId, by); if (to && to.id !== openId) onOpen(to.id) }
  const stepRef = useRef(step)
  stepRef.current = step

  useEffect(() => { rail.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [openId])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if ((event.target as Element | null)?.closest?.(KEEPS_ARROWS) || document.querySelector('[role="dialog"]')) return
      stepRef.current(event.key === 'ArrowLeft' ? -1 : 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // min-w-0: in the page's grid the faces scroll inside the row instead of widening the page.
  return <div className="flex min-w-0 items-center gap-3">
    <ul ref={rail} aria-label={t('seasonPlan:rdStepPlayers')} className="m-0 flex min-w-0 flex-1 list-none gap-1 overflow-x-auto p-0 px-1.5 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {players.map(p => {
        const state = stateOf(p.id), open = p.id === openId
        const label = t('seasonPlan:rdFaceState', { name: p.name, state: t(STATE_WORD[state]) })
        const inner = <>
          <span className={`relative inline-grid rounded-full transition-transform ${open ? 'scale-110' : ''} ${state === 'sent' ? 'opacity-50' : ''}`}>
            <PlayerFace name={p.name} playerId={p.id} size="md" aria-hidden className="bg-surface" style={{ boxShadow: open ? RING.open : RING[state] }} />
            {state === 'ready' && <span aria-hidden="true" className="absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-full border-2 border-ground"
              style={{ background: READY.background, color: READY.color }}><Check size={10} strokeWidth={3.2} /></span>}
          </span>
          <span aria-hidden="true" className={`max-w-[66px] truncate text-xs ${open ? 'font-semibold text-ink' : 'text-ink-2'} ${state === 'sent' ? 'opacity-60' : ''}`}>{surname(p.name)}</span>
        </>
        const item = 'grid w-[66px] justify-items-center gap-2 rounded-xl pt-1'
        return <li key={p.id} className="flex-none">
          {state === 'sent' ? <span role="img" aria-label={label} className={item}>{inner}</span>
            : <button type="button" aria-label={label} aria-current={open || undefined} onClick={() => { if (!open) onOpen(p.id) }}
              className={`${item} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>{inner}</button>}
        </li>
      })}
    </ul>
    <div className="flex flex-none gap-2">
      <button type="button" onClick={() => step(-1)} aria-label={t('coachMatches:previousPlayer')} className={ARROW}><ChevronLeft size={18} aria-hidden="true" /></button>
      <button type="button" onClick={() => step(1)} aria-label={t('coachMatches:nextPlayer')} className={ARROW}><ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  </div>
}
