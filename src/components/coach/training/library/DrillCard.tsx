import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from '@/lib/i18n'
import { drillPath, fit, shownDrill, shownLanguage, type LibraryDrill } from '@/lib/training/library'
import { DrillPitch } from './DrillPitch'
import { CardBookmark } from './BookmarkButton'

/* TRAK-387 (Drill Library 3/11): a picture-first drill card (Kostas, 6 Nov, from Tarek's mockup). The same fit as the
   drill's page, so the card and the page always match. `note` says how a search found it ("Also called waves"). */

// TRAK-408: the focus in the language showing.
const FOCUS = { team: null, individual: 'coachTraining:libFocusIndividual', goalkeeping: 'coachTraining:libFocusGoalkeeping' } as const

export function DrillCard({ drill, players, level, note = '', footer }: { drill: LibraryDrill; players: number; level: number; note?: string
  /** TRAK-929: a button under the card (the Drills tab's Add, Swap in, In session), inside its border. */
  footer?: ReactNode }) {
  const { t } = useTranslation()
  const { details } = fit(drill, players, level, shownLanguage())
  const focus = FOCUS[drill.focus]
  const sub = [note, focus ? t(focus) : ''].filter(Boolean).join(' · ')
  const box = 'overflow-hidden rounded-2xl border border-line bg-surface'
  const link = <Link to={drillPath(drill.id)}
    className={`flex flex-col transition-transform active:scale-[.98] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${footer ? 'flex-1 focus-visible:ring-inset' : `h-full ${box}`}`}>
    <DrillPitch drill={drill} players={players} level={level} variant="card" />
    <span className="grid gap-2 px-3 pt-2 pb-2.5 tablet:px-3.5 tablet:pb-3">
      <span className="text-[15px] font-medium leading-snug text-ink tablet:text-[17px]">{drill.name}</span>
      {sub && <span className="text-[13px] leading-snug text-ink-3">{sub}</span>}
      <span className="mt-1 hidden text-[13px] leading-snug text-brand tablet:block">{details.numbers} · {details.area}</span>
    </span>
  </Link>
  return footer ? <div className={`flex h-full flex-col ${box}`}>{link}{footer}</div> : link
}

/** Cards in a grid: two across on a phone, as many as fit on a laptop. Each has its bookmark (TRAK-390). */
const CARD_GRID = 'grid grid-cols-2 gap-2.5 tablet:gap-3 tablet:[grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]'

/** TRAK-935: `className` sets the grid in place of CARD_GRID; `more` is one more tile at the end (a row's Show all). */
export function DrillCards({ drills, players, level, notes, label, action, className = CARD_GRID, more }: {
  drills: LibraryDrill[]; players: number; level: number; notes?: (d: LibraryDrill) => string; label?: string
  action?: (d: LibraryDrill) => ReactNode; className?: string; more?: ReactNode
}) {
  return (
    <ul aria-label={label} className={className}>
      {/* TRAK-409: each drill in the language showing; the card only shows it and links by id. */}
      {drills.map(d => <li key={d.id} className="relative min-w-0">
        <DrillCard drill={shownDrill(d)} players={players} level={level} note={notes?.(d)} footer={action?.(d)} />
        <CardBookmark drill={shownDrill(d)} />
      </li>)}
      {more && <li className="min-w-0">{more}</li>}
    </ul>
  )
}
