import { StatusPill } from '@/components/trak/standard/StatusPill'
import { i18n, useTranslation } from '@/lib/i18n'
import { partName } from '@/lib/training/words'
import type { KeyboardEvent } from 'react'
import { Reorder, useDragControls, type DragControls } from 'motion/react'
import { Check, GripVertical, Plus, Search } from 'lucide-react'
import { partColour, partLine, playersLine, totalMinutes, type Part, type PlanDrill } from '@/lib/training/parts'
import { Button } from '@/components/arc/button/button'
import { EditIcon, RemoveIcon } from '@/components/trak/IconAction'
import { ShareIcon } from '@/components/coach/ShareEventButton'

/* TRAK-340 (Training redo 2/5, spec TRAK-338, 2 Nov prototype): the planner's pieces. A drill tile (its name only since
   TRAK-404), the time bar, and Your session: the whole session at a glance, each part a card that opens it. */

/** A drill to pick for a part: its name, the tick when picked, and why it's offered (Your usual, Starter drill…). */
export function DrillTile({ drill, picked, tag, onPick }: { drill: PlanDrill; picked: boolean; tag: string; onPick: () => void }) {
  const { t } = useTranslation()
  const strong = tag.startsWith(t('coachTraining:tagUsualStart')) || tag === t('coachTraining:tagStarter') || tag === t('coachTraining:tagInMyDrills')
  // TRAK-404 (Kostas, 10 Nov): the name only (and why it's offered); View drill, under the tile, has the rest.
  // As the mockup (Kostas, 3 Nov): the tick sits in the corner of the picked drill.
  return <button type="button" aria-pressed={picked} onClick={onPick}
    className={`relative flex h-full w-full flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${picked ? 'border-2 border-brand bg-brand/5' : 'border-line bg-surface hover:bg-raised'}`}>
    {picked && <span className="absolute right-3 top-3 inline-flex h-[22px] w-[22px] items-center justify-center rounded-full bg-brand text-on-brand">
      <Check aria-hidden size={13} /></span>}
    <span className="pr-7 text-[15px] font-medium leading-snug text-ink break-words">{drill.name}</span>
    {/* TRAK-968 (Mist): why it's offered; a strong reason (your usual, a starter, in My drills) is good, the rest plain facts. */}
    {tag && <span className="mt-auto"><StatusPill tone={strong ? 'good' : 'fact'} size="sm">{tag}</StatusPill></span>}
  </button>
}

export function ActionTile({ icon, label, note, onClick }: { icon: 'plus' | 'search'; label: string; note?: string; onClick: () => void }) {
  return <button type="button" onClick={onClick}
    className="flex h-full min-h-[72px] w-full flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-line bg-surface p-3.5 text-center text-brand hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    {icon === 'plus' ? <Plus aria-hidden size={18} /> : <Search aria-hidden size={18} />}
    <span className="text-[15px] font-medium text-ink">{label}</span>
    {note && <span className="text-[13px] text-ink-3">{note}</span>}
  </button>
}

/** The session's minutes as one bar, each part its share; spare time shows as a gap. */
export function TimeBar({ parts, length, current }: { parts: Part[]; length: number | null; current?: string }) {
  const { t } = useTranslation()
  const total = totalMinutes(parts)
  return <div role="img" aria-label={length ? t('coachTraining:minutesPlannedOf', { total, length }) : t('coachTraining:minutesPlanned', { total })}
    className="flex h-3 w-full gap-1 overflow-hidden rounded-full bg-raised">
    {parts.map((part, i) => part.minutes > 0 && <span key={part.key} title={t('coachTraining:partMinutes', { name: partName(part.name), minutes: part.minutes })}
      className={part.key === current ? 'ring-2 ring-inset ring-ink/40' : ''}
      style={{ flexGrow: part.minutes, background: partColour(i, parts.length) }} />)}
    {length && total < length && <span style={{ flexGrow: length - total }} />}
  </div>
}

export function TotalLine({ parts, length }: { parts: Part[]; length: number | null }) {
  const { t } = useTranslation()
  const total = totalMinutes(parts)
  return <span className={`text-sm font-medium ${length && total > length ? 'font-semibold text-ink' : 'text-ink-2'}`}>
    {length ? t('coachTraining:totalOf', { total, length }) : t('coachHome:minutes', { count: total })}</span>
}

/** Your session, under the part being planned (Plan session one column, 25 Nov mockup): the parts as compact cards in
 *  a row that wraps, each opening its part above. Renaming, moving and removing a part happen in the part itself, so
 *  the cards carry no controls. Add a part, and the plan's one Review & share, close the card. */
export function SessionCard({ parts, length, current, onOpen, onAdd, onReview, onStandard, fromShape, standard }: {
  parts: Part[]; length: number | null; current: string; onOpen: (key: string) => void; onAdd: () => void; onReview: () => void
  onStandard: () => void; fromShape: boolean; standard: boolean
}) {
  const { t } = useTranslation()
  const at = parts.findIndex(p => p.key === current)
  return <section aria-labelledby="your-session" className="arc grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <div className="flex items-baseline justify-between gap-3">
      <h2 id="your-session" className="text-lg font-medium text-ink">{t('coachTraining:yourSession')}</h2>
      <TotalLine parts={parts} length={length} />
    </div>
    <TimeBar parts={parts} length={length} current={current} />
    {/* auto-fit: on a phone or an upright tablet the parts fill a row and wrap in order. TRAK-865 (Pen): on a laptop, in
        the 720 px column, one part to a row. */}
    <ol aria-label={t('coachTraining:partsOfSession')} className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))] laptop:[grid-template-columns:minmax(0,1fr)]">
      {parts.map((part, i) => <li key={part.key} className="min-w-0">
        <SessionTile part={part} index={i} count={parts.length} state={part.key === current ? 'now' : at >= 0 && i < at ? 'done' : 'next'}
          onOpen={() => onOpen(part.key)} />
      </li>)}
    </ol>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button size="sm" variant="secondary" onClick={onAdd}><Plus aria-hidden size={16} />{t('coachTraining:addAPart')}</Button>
      {!standard && <button type="button" onClick={onStandard}
        className="min-h-9 rounded text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        {t('coachTraining:startFromTrak')}</button>}
      {fromShape && <p className="text-[13px] text-ink-3">{t('coachTraining:startedFromShape')}</p>}
      <span className="flex-1" />
      <Button onClick={onReview}><ShareIcon size={16} tight />{t('coachMatches:reviewShare')}</Button>
    </div>
  </section>
}

/** A part in Your session: its number (a tick once planned and passed), its full name, its drill and its minutes. */
function SessionTile({ part, index, count, state, onOpen }: {
  part: Part; index: number; count: number; state: 'now' | 'done' | 'next'; onOpen: () => void
}) {
  const { t } = useTranslation()
  const drill = !part.drill ? t('coachTraining:noDrillYet') : part.drill.name !== part.name ? part.drill.name : null
  // The current part's ring sits inside its border, so picking another part never shifts the row.
  return <button type="button" onClick={onOpen} aria-current={state === 'now' ? 'step' : undefined}
    className={`flex h-full w-full items-start gap-2.5 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${state === 'now' ? 'border-brand bg-brand/5 ring-1 ring-inset ring-brand' : 'border-line hover:bg-raised'}`}>
    <span className="inline-flex h-6 w-6 flex-none items-center justify-center rounded-full border border-line text-[12px] text-ink-2">
      {state === 'done' && part.drill ? <Check aria-hidden size={14} /> : index + 1}</span>
    <span className="grid min-w-0 flex-1 gap-0.5">
      <span className="flex items-baseline gap-1.5 text-sm font-medium text-ink">
        <span aria-hidden="true" className="h-2.5 w-2.5 flex-none translate-y-[-1px] rounded-full" style={{ background: partColour(index, count) }} />
        <span className="min-w-0 break-words">{partName(part.name)}</span></span>
      {/* Too narrow for both, the minutes drop under the drill rather than break its name. */}
      <span className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]">
        <span className="min-w-0 break-words text-ink-3">{drill}</span>
        <span className="ml-auto flex-none text-ink-2">{t('coachHome:minutes', { count: part.minutes })}</span>
      </span>
    </span>
  </button>
}

/** What moves a part, in Your session and on Review: drag it, or the up and down arrow keys. `busy` ignores both for now,
 *  without taking the keyboard's focus off it. */
function MoveHandle({ name, index, count, controls, onMove, busy = false }: {
  name: string; index: number; count: number; controls: DragControls; onMove: (by: -1 | 1) => void; busy?: boolean
}) {
  const keys = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    if (busy) return
    if (event.key === 'ArrowUp' && index > 0) onMove(-1)
    if (event.key === 'ArrowDown' && index < count - 1) onMove(1)
  }
  const { t } = useTranslation()
  return <button type="button" aria-label={t('coachTraining:moveNamed', { name })} title={t('coachTraining:dragToMove')} onKeyDown={keys}
    onPointerDown={event => { if (!busy && typeof (event.target as Element).setPointerCapture === 'function') controls.start(event) }} style={{ touchAction: 'none' }}
    className="inline-flex h-11 w-7 flex-none cursor-grab items-center justify-center rounded-lg text-ink-3 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <GripVertical aria-hidden size={16} /></button>
}


/** The plan as a list: each part's minutes, name, drill and players, with Edit (or Select a drill) and Remove (TRAK-455: a pencil and a bin). TRAK-341: the
 *  planner's Review step and a saved plan's Review page show the same list. TRAK-367 (Kostas, 3 Nov): a part moves here
 *  as it does in Your session. `onDrop` is the end of a drag. */
export function PlanRows({ parts, onEdit, onRemove, onReorder, onMove, onDrop, busy = false }: {
  parts: Part[]; onEdit: (index: number) => void; onRemove: (index: number) => void; onReorder: (parts: Part[]) => void
  onMove: (index: number, by: -1 | 1) => void; onDrop?: () => void; busy?: boolean
}) {
  if (!parts.length) return <p className="py-3 text-[15px] text-ink-2">{i18n.t('coachTraining:noPartsYet')}</p>
  return <Reorder.Group as="ol" axis="y" values={parts} onReorder={onReorder} aria-label={i18n.t('coachTraining:ariaThePlan')} className="grid divide-y divide-line">
    {parts.map((part, i) => <PlanRow key={part.key} part={part} index={i} count={parts.length} onEdit={() => onEdit(i)}
      onRemove={() => onRemove(i)} onMove={by => onMove(i, by)} onDrop={onDrop} busy={busy} />)}
  </Reorder.Group>
}

function PlanRow({ part, index, count, onEdit, onRemove, onMove, onDrop, busy }: {
  part: Part; index: number; count: number; onEdit: () => void; onRemove: () => void; onMove: (by: -1 | 1) => void; onDrop?: () => void; busy: boolean
}) {
  const controls = useDragControls()
  const { t } = useTranslation()
  // TRAK-342: once Who's here set it up for the players who came, that set-up shows instead.
  const players = part.drill?.numbers.trim() ? t('coachTraining:todaySetup', { setup: part.drill.numbers.trim() }) : part.drill ? playersLine(part.drill) : null
  return <Reorder.Item as="li" value={part} dragListener={false} dragControls={controls} onDragEnd={onDrop}
    className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface py-3">
    <MoveHandle name={partName(part.name)} index={index} count={count} controls={controls} onMove={onMove} busy={busy} />
    <span className="w-10 flex-none text-center text-base font-medium text-ink">{part.minutes}<span className="block text-[11px] font-normal text-ink-3">{t('coachTraining:minShort')}</span></span>
    <span className="grid min-w-0 flex-[1_1_11rem] gap-1">
      <span className="flex items-center gap-1.5 text-[13px] text-ink-3">
        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: partColour(index, count) }} />{partLine(part, index)}</span>
      <span className={`text-[15px] font-medium break-words ${part.drill ? 'text-ink' : 'text-ink-3'}`}>{part.drill?.name ?? t('coachTraining:noDrillYet')}</span>
      {players && <span className="text-[13px] text-ink-3">{players}</span>}
    </span>
    <span className="flex flex-none gap-1">
      {/* TRAK-455: Edit is a pencil; with no drill yet, Select a drill keeps its words (it isn't an edit). */}
      {part.drill ? <EditIcon label={t('coachTraining:editPartNamed', { name: partName(part.name) })} disabled={busy} onClick={onEdit} />
        : <Button size="sm" variant="ghost" disabled={busy} aria-label={t('coachTraining:pickDrillForNamed', { name: partName(part.name) })} onClick={onEdit}>{t('coachTraining:pickADrill')}</Button>}
      <RemoveIcon label={t('coachTraining:removeNamed', { name: partName(part.name) })} disabled={busy} onClick={onRemove} />
    </span>
  </Reorder.Item>
}
