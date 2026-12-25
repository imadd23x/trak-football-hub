import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { FamilyRows } from './FamilyPage'
import { BoneText } from './Outline'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-992 (design rules, 23 Dec; docs/design-system/navigation-and-basics.md, Settings): one Settings design on
   every role. On a phone, a card of rows and each row opens its own page; on a laptop, the same rows as a list beside
   the opened row, in one card. The page that shows it puts the person's card above it and names the opened row in its
   own header (the coach's trail, the family frame's). */

export interface SettingsItem {
  id: string
  label: string
  icon: LucideIcon
  /** What it is set to now, beside its name. */
  value?: ReactNode
  /** What the row opens. A row with neither this nor `href` only says something (a player's parent). */
  content?: ReactNode
  /** A row that opens a page of its own (How Trak works). */
  href?: string
}

/** The row an address opens: /settings/language opens "language". */
export const openedItem = (items: SettingsItem[], id: string | undefined) => items.find(item => item.id === id && item.content)

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** The person's card above the rows: their mark, their name and up to two lines. `reading`: the two lines aren't in yet. */
export function PersonCard({ mark, name, lines, reading = false }: { mark: ReactNode; name: string; lines: (string | null | undefined | false)[]; reading?: boolean }) {
  return <section className={`${CARD} flex items-center gap-4`}>
    {mark}
    <div className="grid min-w-0 gap-0.5">
      <p className="truncate text-card font-medium tracking-[-0.01em] text-ink">{name}</p>
      {reading ? <><BoneText className="w-28 text-body" /><BoneText className="w-36 text-meta" /></> : lines.filter(Boolean).map((line, at) => <p key={at} className={`text-ink-2 ${at ? 'text-meta' : 'text-body'}`}>{line}</p>)}
    </div>
  </section>
}

/** A group on a row's page: a card on a phone. On a laptop the pane is the card, so the group is flat in it. */
export function SettingsCard({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`${CARD_EDGE} px-5 laptop:rounded-none laptop:border-0 laptop:bg-transparent laptop:px-0 ${className}`}>{children}</div>
}

export function SettingsList({ items, open, to, label }: {
  items: SettingsItem[]
  /** The opened row's id, from the address. On a laptop the first row is open until one is picked. */
  open?: string
  to: (id: string) => string
  /** Names the list for a screen reader: "Settings". */
  label: string
}) {
  const wide = useSideMenuScreen()
  const headingId = useId()
  const opened = openedItem(items, open)
  if (!wide) {
    return opened ? <div className="grid grid-cols-[minmax(0,1fr)] gap-6">{opened.content}</div>
      : <nav aria-label={label}><FamilyRows rows={items.map(({ id, label: name, value, icon: Icon, content, href }) =>
          ({ key: id, label: name, value, icon: <Icon />, to: href ?? (content ? to(id) : undefined) }))} /></nav>
  }
  const shown = opened ?? items.find(item => item.content)
  const line = 'flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-1.5 text-body text-ink'
  return <div className={`${CARD_EDGE} grid grid-cols-[280px_minmax(0,1fr)] overflow-hidden`}>
    <nav aria-label={label} className="grid content-start gap-0.5 border-r border-line p-3">
      {items.map(({ id, label: name, value, icon: Icon, content, href }) => {
        // Words beside the name shorten to fit. A status keeps its size: one too long for the line sits under the name.
        const status = value != null && typeof value !== 'string'
        const body = <>
          <Icon size={18} aria-hidden="true" className="flex-none text-ink-2" />
          <span className={`flex min-w-0 flex-1 items-center gap-x-3 gap-y-1 ${status ? 'flex-wrap' : ''}`}>
            <span className={status ? 'flex-auto' : 'min-w-0 flex-1'}>{name}</span>
            {value != null && <span className={`text-meta font-normal text-ink-2 ${status ? 'flex-none' : 'min-w-0 truncate'}`}>{value}</span>}
          </span>
        </>
        if (!content && !href) return <div key={id} className={line}>{body}</div>
        const current = id === shown?.id
        // Picking another row swaps the pane: it is the same page, so Back leaves Settings and the trail stays one step.
        return <Link key={id} to={href ?? to(id)} replace={!href && !!opened} aria-current={current ? 'page' : undefined}
          className={`${line} ${FOCUS} ${current ? 'bg-raised font-medium' : 'hover:bg-raised/50'}`}>{body}</Link>
      })}
    </nav>
    {shown && <section aria-labelledby={headingId} className="grid min-h-[420px] grid-cols-[minmax(0,1fr)] content-start gap-5 px-7 pb-7 pt-6">
      <h2 id={headingId} className={SECTION_LABEL}>{shown.label}</h2>
      <div className="grid max-w-[520px] grid-cols-[minmax(0,1fr)] gap-5">{shown.content}</div>
    </section>}
  </div>
}
