import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { i18n } from '@/lib/i18n'
import { Avatar } from '@/components/arc/avatar/avatar'
import { slotsOf } from '@/lib/games/formations'
import { lastName } from '@/lib/games/evaluation'
import { Markings } from '@/components/coach/squad/formations/FormationBoard'
import { topOf } from '@/lib/squad/formation-board'

/* TRAK-926 (mockup #evaluation-u18): Player evaluation's pitch and bench. The line-up as it locked at kick-off,
   portrait and attacking up on a phone, attacking right from a laptop. A tap on anyone who played opens them; the open
   player is larger, with their name in a white pill, and a small tick marks each one who's done. Under it the bench:
   who came on can be opened, the unused are dimmed and can't. */

export type Face = { id: string; name: string; picture?: string; played: boolean; done: boolean; detail?: string }

const said = (face: Face) => (face.done ? i18n.t('coachMatches:evFaceDone', { name: face.name }) : face.name)
const TICK = 'absolute grid place-items-center rounded-full bg-surface text-brand shadow-[0_1px_3px_rgb(0_0_0/.25)]'
const ON_PITCH = '!bg-surface !text-ink motion-safe:transition-[width,height,box-shadow]'

/** The pitch's lines from a laptop up, turned to attack right; a phone keeps Formations' portrait lines. */
function Lines() {
  return <>
    <span className="contents laptop:hidden"><Markings /></span>
    <svg viewBox="0 0 125 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 hidden size-full text-surface laptop:block">
      <g fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={0.6}>
        <rect x="1" y="1" width="123" height="98" rx="2" />
        <line x1="62.5" y1="1" x2="62.5" y2="99" />
        <circle cx="62.5" cy="50" r="11" />
        <rect x="1" y="24" width="17" height="52" />
        <rect x="107" y="24" width="17" height="52" />
      </g>
    </svg>
  </>
}

/** Each slot's face. `--h` keeps a face and its name inside the pitch, as Formations' pitch does. */
export function EvaluationPitch({ label, shape, starters, open, onOpen }: {
  label: string; shape: string; starters: Map<number, Face>; open: string | null; onOpen: (id: string) => void
}) {
  const at = (percent: number) => `clamp(var(--h), ${percent}%, calc(100% - var(--h)))`
  return <div role="group" aria-label={label}
    className="relative aspect-[68/96] w-full overflow-hidden rounded-2xl bg-pitch [--h:36px] laptop:aspect-[105/80] laptop:[--h:46px]">
    <Lines />
    {slotsOf(shape).flatMap(({ slot, x, y }) => {
      const face = starters.get(slot)
      if (!face) return []
      const on = face.id === open
      const spot = { '--pl': at(x), '--pt': at(topOf(y)), '--ll': at(100 - topOf(y)), '--lt': at(x) } as CSSProperties
      return [<button key={slot} type="button" style={spot} disabled={!face.played} aria-pressed={on} aria-label={said(face)} onClick={() => onOpen(face.id)}
        className="absolute left-[var(--pl)] top-[var(--pt)] grid -translate-x-1/2 -translate-y-1/2 justify-items-center gap-1.5 rounded-xl text-[12px] font-semibold text-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface disabled:opacity-40 laptop:left-[var(--ll)] laptop:top-[var(--lt)] laptop:text-[13.5px]">
        <span className="relative grid">
          <Avatar name={face.name} src={face.picture} size="lg" aria-hidden="true" className={`${ON_PITCH} ${on
            ? '!size-[52px] shadow-[0_0_0_3px_rgb(var(--t-surface)),0_4px_14px_rgb(0_0_0/.3)] laptop:!size-[62px]'
            : '!size-11 laptop:!size-[50px]'}`} />
          {face.done && <span aria-hidden="true" data-mark="done" className={`${TICK} -right-1.5 -top-1 size-5`}><Check size={12} strokeWidth={3} /></span>}
        </span>
        <span aria-hidden="true" className={`max-w-[88px] truncate ${on ? 'rounded-full bg-surface px-2.5 py-0.5 text-ink' : ''}`}>{lastName(face.name)}</span>
      </button>]
    })}
  </div>
}

/** The bench, or with no line-up everyone listed: a pill each, sideways on a phone, four a row from a laptop up. */
export function EvaluationBench({ label, faces, open, onOpen }: {
  label: string; faces: Face[]; open: string | null; onOpen: (id: string) => void
}) {
  return <div className="rounded-2xl bg-pitch px-[18px] pb-4 pt-3.5 text-surface">
    <h3 className="text-[13.5px] font-semibold text-surface/[.85]">{label}</h3>
    <ul className="-mx-1 mt-2.5 flex gap-2.5 overflow-x-auto px-1 pb-1 laptop:grid laptop:grid-cols-4 laptop:overflow-visible">
      {faces.map(face => {
        const on = face.id === open
        return <li key={face.id} className="flex-none laptop:min-w-0">
          <button type="button" disabled={!face.played} aria-pressed={on} aria-label={`${said(face)}, ${face.detail}`} onClick={() => onOpen(face.id)}
            className={`flex w-full items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface disabled:opacity-[.42] motion-safe:transition-colors ${
              on ? 'bg-surface text-ink' : 'bg-surface/[.08] enabled:hover:bg-surface/[.16]'}`}>
            <span className="relative grid">
              <Avatar name={face.name} src={face.picture} size="md" aria-hidden="true" className={`${ON_PITCH} !size-[34px] ${face.done && !on ? 'shadow-[0_0_0_2px_rgb(var(--t-surface))]' : ''}`} />
              {face.done && <span aria-hidden="true" data-mark="done" className={`${TICK} -right-1 -top-1 size-3.5`}><Check size={9} strokeWidth={3.4} /></span>}
            </span>
            <span aria-hidden="true" className="grid min-w-0 leading-tight">
              <b className="truncate text-sm font-semibold">{lastName(face.name)}</b>
              <span className="truncate text-xs opacity-70">{face.detail}</span>
            </span>
          </button>
        </li>
      })}
    </ul>
  </div>
}
