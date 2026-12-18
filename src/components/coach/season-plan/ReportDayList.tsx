import type { CSSProperties } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useRemindReflections } from '@/lib/self-reflection'
import { bandOf, type Ratings } from '@/lib/evaluation'
import { bandWord } from '@/lib/band-words'
import { RESULT_COLOURS } from '@/lib/fixed-colours'
import type { Scheme } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'
import { STATE_WORD } from './report-steps'

/* TRAK-842 (coach fixes 3/6, Imad 15 Dec): the report day's list, one row a player. Ready = Done pressed on this report
   day, with every objective answered.
   TRAK-906 (Reports, rethought 2/4, Imad 18 Dec): one card says where the day stands (ready of those left, a cell a
   player) and holds the one button needed next: Start or Continue with the next still to do, and Send, which asks first.
   All, To do, Ready and Sent above the players; a row is face, name, position and number, then this report's band
   (an arrow only when it moved), Sent, or an arrow to open it. Two columns on a laptop. */

export type DayState = 'todo' | 'ready' | 'sent'
export type DayFilter = DayState | 'all'
export type DayRow = {
  id: string; name: string; detail: string; state: DayState
  /** This report's ratings, once ready; none while still to do. */
  ratings: Ratings | null
  /** Against last time: 1 up, -1 down, 0 the same; null with no last time. */
  move: number | null
}

/** The bright green of a win (TRAK-900), with its dark tick: ready. */
const READY = RESULT_COLOURS.W
const RING: Record<DayState | 'open', string> = {
  todo: '0 0 0 2px rgb(var(--t-ground)), 0 0 0 4px rgb(var(--t-line))',
  ready: `0 0 0 2px rgb(var(--t-ground)), 0 0 0 4px ${READY.background}`,
  sent: 'none',
  open: '0 0 0 2px rgb(var(--t-ground)), 0 0 0 5px rgb(var(--t-you))',
}
const CELL: Record<DayState, CSSProperties> = {
  todo: { background: 'rgb(var(--t-raised))' }, ready: { background: READY.background }, sent: { background: 'rgb(var(--t-brand))' },
}

/** A face ringed by where its report is: grey to do, green with a tick once ready, faded once sent; `open` in orange. */
export function RingFace({ id, name, state, open = false }: { id: string; name: string; state: DayState; open?: boolean }) {
  return <span className={`relative inline-grid shrink-0 rounded-full transition-transform ${open ? 'scale-110' : ''} ${state === 'sent' ? 'opacity-50' : ''}`}>
    <PlayerFace name={name} playerId={id} size="md" aria-hidden className="bg-surface" style={{ boxShadow: open ? RING.open : RING[state] }} />
    {state === 'ready' && <span aria-hidden="true" className="absolute -bottom-1 -right-1 grid size-[18px] place-items-center rounded-full border-2 border-ground"
      style={{ background: READY.background, color: READY.color }}><Check size={10} strokeWidth={3.2} /></span>}
  </span>
}

/** The band chip, with an arrow when it moved against last time; none in stages (TRAK-813: stages have no band). */
export function BandChip({ ratings, scheme, move = null }: { ratings: Ratings; scheme: Scheme; move?: number | null }) {
  const { t } = useTranslation()
  if (scheme.scale === 'stages') return null
  const band = bandOf(ratings, scheme)
  return <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs"
    style={{ color: 'rgb(var(--t-ink))', background: band.bg, border: `1px solid ${band.border}` }}>
    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: band.color }} />
    {bandWord(band.word)}
    {move !== null && move > 0 && <><ArrowUp size={12} aria-hidden="true" /><span className="sr-only">{t('seasonPlan:rdUpBand')}</span></>}
    {move !== null && move < 0 && <><ArrowDown size={12} aria-hidden="true" /><span className="sr-only">{t('seasonPlan:rdDownBand')}</span></>}
  </span>
}

const CARD = 'rounded-2xl border border-line bg-surface p-5 laptop:p-6'

/** Where the day stands: ready of those left, a cell a player, the next button, and the self-reflections with Remind. */
export function DayCard({ states, ready, toSend, next, onStart, onSend, reflections }: {
  /** Every player of the day, in the list's order. */
  states: DayState[]; ready: number; toSend: number
  /** The first still to do. */
  next?: { id: string; name: string }
  onStart: (id: string) => void
  onSend: () => void
  /** With idp: how many of the day's players sent theirs, and what Remind asks. */
  reflections?: { done: number; total: number; squad: string; reportDay: string }
}) {
  const { t } = useTranslation()
  const remind = useRemindReflections()
  const allReady = ready > 0 && ready === toSend
  const left = reflections ? reflections.total - reflections.done : 0
  return <section aria-label={t('seasonPlan:rdSummary')} className={`${CARD} grid gap-5`}>
    <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:gap-9">
      <div>
        <p aria-hidden="true" className="flex items-baseline font-kit leading-[.9] text-ink">
          <span className="text-[64px] laptop:text-[76px]">{ready}</span><span className="ml-0.5 text-[40px] text-ink-3">/{toSend}</span>
        </p>
        <p className="mt-1.5 font-semibold text-ink-2"><span aria-hidden="true">{t('seasonPlan:rdReadyLabel')}</span>
          <span className="sr-only">{t('seasonPlan:rdReadyCount', { ready, total: toSend })}</span></p>
      </div>
      <div aria-hidden="true" className="grid h-3.5 auto-cols-fr grid-flow-col gap-[5px] tablet:flex-1">
        {states.map((state, i) => <i key={i} className="rounded" style={CELL[state]} />)}
      </div>
      <div className="flex flex-wrap gap-2.5 tablet:justify-end">
        {next && <Button size="lg" className="w-full tablet:w-auto" onClick={() => onStart(next.id)}>
          {t(ready ? 'seasonPlan:rdContinueWith' : 'seasonPlan:rdStartWith', { name: next.name })}</Button>}
        {ready > 0 && <Button size="lg" className={`w-full tablet:w-auto ${allReady ? '' : 'pine-buttons'}`} onClick={onSend}>
          {allReady ? t('seasonPlan:rdSendAll', { count: ready }) : t('seasonPlan:rdSendReady', { count: ready })}</Button>}
      </div>
    </div>
    {reflections && <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm text-ink-2">
      {t('seasonPlan:rdReflectionsInCount', { count: reflections.done, total: reflections.total })}
      {left > 0 && (remind.isSuccess ? <Badge tone="success" size="sm">{t('seasonPlan:rdReminded')}</Badge>
        : <Button size="sm" variant="secondary" loading={remind.isPending}
          onClick={() => remind.mutate({ squad: reflections.squad, reportDay: reflections.reportDay })}>{t('seasonPlan:rdRemind', { count: left })}</Button>)}
      {remind.isError && <p role="alert" className="basis-full text-danger">{t('seasonPlan:rdRemindFailed')}</p>}
    </div>}
  </section>
}

/** Every report of the day is out: how many, when the next day is, and the way home. */
export function AllSent({ count, next, onHome, busy = false }: { count: number; next: string | null; onHome: () => void; busy?: boolean }) {
  const { t } = useTranslation()
  return <section className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
    <div className="flex items-center gap-4">
      <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full" style={{ background: READY.background, color: READY.color }}>
        <Check size={30} strokeWidth={2.6} /></span>
      <div className="grid gap-1">
        <h2 className="text-2xl font-semibold tracking-[-0.01em] text-ink">{t('seasonPlan:rdAllSentCount', { count })}</h2>
        <p className="text-ink-2">{next ? t('seasonPlan:rdNextDay', { date: next }) : t('seasonPlan:rdNoMore')}</p>
      </div>
    </div>
    <Button variant="secondary" size="lg" loading={busy} onClick={onHome}>{t('seasonPlan:rdBackHome')}</Button>
  </section>
}

/** All, To do, Ready and Sent, each with its count. */
export function DayFilters({ filter, counts, onFilter }: { filter: DayFilter; counts: Record<DayFilter, number>; onFilter: (next: DayFilter) => void }) {
  const { t } = useTranslation()
  const word: Record<DayFilter, string> = { all: t('seasonPlan:rdAll'), todo: t('seasonPlan:rdToDo'), ready: t('seasonPlan:rdReady'), sent: t('seasonPlan:rdSent') }
  return <ChipGroup label={t('seasonPlan:rdShow')} multiple={false} value={[filter]}
    options={(['all', 'todo', 'ready', 'sent'] as const).map(value => ({ value, label: `${word[value]} ${counts[value]}` }))}
    onValueChange={next => onFilter((next[0] as DayFilter | undefined) ?? 'all')} />
}

/** Send asks first: who it goes to, then Cancel or Send. */
export function SendConfirm({ open, onOpenChange, players, busy, onSend }: {
  open: boolean; onOpenChange: (open: boolean) => void; players: { id: string; name: string }[]; busy: boolean; onSend: () => void
}) {
  const { t } = useTranslation()
  const count = players.length
  return <BottomSheet className="arc" open={open} onOpenChange={onOpenChange} title={t('seasonPlan:rdSendConfirm', { count })}>
    <div className="grid gap-6 pb-4">
      <ul aria-label={t('seasonPlan:rdStepPlayers')} className="m-0 grid list-none gap-x-4 gap-y-2.5 p-0 tablet:grid-cols-2">
        {players.map(p => <li key={p.id} className="flex min-w-0 items-center gap-2.5 font-medium text-ink">
          <PlayerFace name={p.name} playerId={p.id} size="sm" aria-hidden /><span className="truncate">{p.name}</span></li>)}
      </ul>
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>{t('common:cancel')}</Button>
        <Button loading={busy} onClick={onSend}>{t('seasonPlan:rdSendAll', { count })}</Button>
      </div>
    </div>
  </BottomSheet>
}

/** The day's players, one row each, two columns on a laptop; a row still to send opens that player. */
export function DayList({ rows, scheme, onOpen }: { rows: DayRow[]; scheme: Scheme; onOpen: (id: string) => void }) {
  const { t } = useTranslation()
  if (!rows.length) return <p className={`${CARD} text-sm text-ink-3`}>{t('seasonPlan:rdNobody')}</p>
  return <ul aria-label={t('seasonPlan:rdStepPlayers')} className="m-0 grid list-none overflow-hidden rounded-2xl border border-line bg-surface p-0
    [&>li+li]:border-t [&>li]:border-line laptop:grid-cols-2 laptop:[&>li:nth-child(2)]:border-t-0 laptop:[&>li:nth-child(odd)]:border-r">
    {rows.map(row => {
      const end = row.state === 'sent' ? <Badge tone="success" size="sm" className="shrink-0">{t('seasonPlan:rdSent')}</Badge>
        : row.state === 'ready' ? (row.ratings && scheme.scale !== 'stages' ? <BandChip ratings={row.ratings} scheme={scheme} move={row.move} />
          : <Badge tone="success" size="sm" className="shrink-0">{t('seasonPlan:rdReady')}</Badge>)
          : <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-ink-3" />
      // Sent says so; to do and ready say it to a screen reader, which hears neither the arrow nor the ring.
      const inner = <>
        <RingFace id={row.id} name={row.name} state={row.state} />
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-[15px] font-medium text-ink">{row.name}</span>
          {row.detail && <span className="truncate text-sm text-ink-3">{row.detail}</span>}
        </span>
        {row.state !== 'sent' && <span className="sr-only">{t(STATE_WORD[row.state])}</span>}
        {end}
      </>
      const line = 'flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left laptop:px-5'
      if (row.state === 'sent') return <li key={row.id} className={line}>{inner}</li>
      return <li key={row.id}>
        <button type="button" onClick={() => onOpen(row.id)}
          className={`${line} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`}>{inner}</button>
      </li>
    })}
  </ul>
}
