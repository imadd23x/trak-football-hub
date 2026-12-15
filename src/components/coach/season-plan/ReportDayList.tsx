import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus, NotebookPen } from 'lucide-react'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useRemindReflections } from '@/lib/self-reflection'
import { bandOf, type Ratings } from '@/lib/evaluation'
import { bandWord } from '@/lib/band-words'
import type { Scheme } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'

/* TRAK-842 (coach fixes 3/6, Imad 15 Dec): the report day's list. A summary row (Ready to send, Still to do, Sent,
   Self-reflections in with Remind), each tile filtering the list; one row a player, every row the same: face, name,
   position, a mark when their self-reflection is in, this report's band with up, down or level against last time, and
   a state. Ready = Done pressed on this report day, with every objective answered. */

export type DayState = 'todo' | 'ready' | 'sent'
export type DayFilter = DayState | 'reflected'
export type DayRow = {
  id: string; name: string; detail: string; state: DayState
  /** This report's ratings, once ready; none while still to do. */
  ratings: Ratings | null
  /** Against last time: 1 up, -1 down, 0 the same; null with no last time. */
  move: number | null
  reflected: boolean
}

const STATE_WORD = { todo: 'seasonPlan:rdToDo', ready: 'seasonPlan:rdReady', sent: 'seasonPlan:rdSent' } as const
const STATE_TONE = { todo: 'neutral', ready: 'info', sent: 'success' } as const

/** The band chip, with up, down or level against last time; none in stages (TRAK-813: stages have no band). */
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
    {move === 0 && <><Minus size={12} aria-hidden="true" /><span className="sr-only">{t('seasonPlan:rdLevelBand')}</span></>}
  </span>
}

function Tile({ label, value, of, on, onPress, children }: {
  label: string; value: number; of?: string; on: boolean; onPress: () => void; children?: ReactNode
}) {
  // Anything beside the number (Remind) sits at its right, so every tile in the row keeps one height. A tile made
  // taller by its neighbour (Remind wraps on a phone) keeps its words at the top.
  return <div className={`flex flex-wrap content-start items-end justify-between gap-x-3 gap-y-2 rounded-2xl border p-4 ${on ? 'border-ink bg-raised' : 'border-line bg-surface'}`}>
    <button type="button" aria-pressed={on} onClick={onPress}
      className="grid gap-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <span className="text-sm text-ink-3">{label}</span>
      <span className="text-[28px] font-medium leading-none tracking-[-0.02em] text-ink">{value}
        {of && <span className="text-[15px] tracking-normal text-ink-3"> {of}</span>}</span>
    </button>
    {children}
  </div>
}

/** The summary row: how many are ready of those still to send, how many are left, sent, and self-reflections in. */
export function DaySummary({ ready, todo, sent, toSend, filter, onFilter, reflections }: {
  ready: number; todo: number; sent: number; toSend: number
  filter: DayFilter | null; onFilter: (next: DayFilter | null) => void
  /** With idp: how many of the day's players sent theirs, and what Remind asks. */
  reflections?: { done: number; total: number; squad: string; reportDay: string }
}) {
  const { t } = useTranslation()
  const remind = useRemindReflections()
  const press = (which: DayFilter) => () => onFilter(filter === which ? null : which)
  const left = reflections ? reflections.total - reflections.done : 0
  return <div role="group" aria-label={t('seasonPlan:rdSummary')} className="grid grid-cols-2 gap-3 tablet:auto-cols-fr tablet:grid-flow-col tablet:grid-cols-none">
    <Tile label={t('seasonPlan:rdReadyToSend')} value={ready} of={t('seasonPlan:rdOf', { total: toSend })} on={filter === 'ready'} onPress={press('ready')} />
    <Tile label={t('seasonPlan:rdStillToDo')} value={todo} on={filter === 'todo'} onPress={press('todo')} />
    {sent > 0 && <Tile label={t('seasonPlan:rdSent')} value={sent} on={filter === 'sent'} onPress={press('sent')} />}
    {reflections && <Tile label={t('seasonPlan:rdReflectionsIn')} value={reflections.done} of={t('seasonPlan:rdOf', { total: reflections.total })}
      on={filter === 'reflected'} onPress={press('reflected')}>
      {left > 0 && <div className="flex shrink-0">{remind.isSuccess ? <Badge tone="success" size="sm">{t('seasonPlan:rdReminded')}</Badge>
        : <Button size="sm" variant="secondary" loading={remind.isPending}
          onClick={() => remind.mutate({ squad: reflections.squad, reportDay: reflections.reportDay })}>{t('seasonPlan:rdRemind', { count: left })}</Button>}</div>}
      {remind.isError && <p role="alert" className="basis-full text-sm text-danger">{t('seasonPlan:rdRemindFailed')}</p>}
    </Tile>}
  </div>
}

/** The day's players, one row each; a row still to send opens that player. */
export function DayList({ rows, scheme, openId, onOpen }: { rows: DayRow[]; scheme: Scheme; openId: string | null; onOpen: (id: string) => void }) {
  const { t } = useTranslation()
  if (!rows.length) return <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-3">{t('seasonPlan:rdNobody')}</p>
  return <ul aria-label={t('seasonPlan:rdStepPlayers')} className="m-0 grid list-none divide-y divide-line rounded-2xl border border-line bg-surface p-0 py-1">
    {rows.map(row => {
      const inner = <>
        <PlayerFace name={row.name} playerId={row.id} size="sm" aria-hidden />
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-[15px] font-medium text-ink">{row.name}</span>
          {row.detail && <span className="truncate text-sm text-ink-3">{row.detail}</span>}
        </span>
        {row.reflected && <NotebookPen size={16} role="img" aria-label={t('seasonPlan:rdReflectionDone')} className="shrink-0 text-ink-3" />}
        {row.ratings && <BandChip ratings={row.ratings} scheme={scheme} move={row.move} />}
        <Badge tone={STATE_TONE[row.state]} size="sm" className="shrink-0">{t(STATE_WORD[row.state])}</Badge>
      </>
      const line = 'flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left'
      if (row.state === 'sent') return <li key={row.id} className={line}>{inner}</li>
      return <li key={row.id}>
        <button type="button" aria-current={openId === row.id || undefined} onClick={() => onOpen(row.id)}
          className={`${line} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${openId === row.id ? 'bg-raised' : ''}`}>
          {inner}
        </button>
      </li>
    })}
  </ul>
}
