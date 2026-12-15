import { Lock, Pencil } from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { POSITIONS, type Position } from '@/lib/positions'
import { POSITION_WORD, shortWord } from '@/lib/position-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-829 (IDP 19/27, index TRAK-810, v7 "Where they played"): in Who played, where each player played. A starter's
   line is the line-up's, locked, as is the no-show's for who started in their place; the coach says where the bench
   came on (their profile's position to begin with) and who moved, in the order they moved. TRAK-844: with no line-up,
   the sheet asks first whether they started or came on; Started is off once the side is full, and says why. */

const first = (name: string) => name.split(/\s+/)[0] || name

/** "MID → ATT", with the pencil; "Where?" until a bench player has a line. */
export function LineButton({ name, line, moves, onOpen }: { name: string; line: Position | null; moves: Position[]; onOpen: () => void }) {
  const { t } = useTranslation()
  return <button type="button" onClick={onOpen} aria-label={t('coachMatches:wherePlayed', { name: first(name) })}
    className={`inline-flex min-h-9 flex-none items-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary ${line ? 'text-ink' : 'text-warning'}`}>
    {line ? [line, ...moves].map(shortWord).join(' → ') : t('coachMatches:lineMissing')}
    <Pencil size={14} aria-hidden="true" />
  </button>
}

export function WherePlayedSheet({ name, line, locked, moves, start, onStart, onCameOn, onMoves, onClose }: {
  name: string; line: Position | null; locked: boolean; moves: Position[]
  /** TRAK-844: with no line-up, whether they started; `full` is why Started is off for them, null while it's open. */
  start?: { on: boolean; full: string | null }; onStart?: (on: boolean) => void
  onCameOn: (line: Position) => void; onMoves: (lines: Position[]) => void; onClose: () => void
}) {
  const { t } = useTranslation()
  return <BottomSheet className="arc" open onOpenChange={next => { if (!next) onClose() }} detents={[0.7]}
    title={t('coachMatches:wherePlayed', { name: first(name) })}>
    <div className="grid gap-5 pb-4">
      {locked
        ? <div className="grid gap-2">
          <p className="text-sm text-ink-3">{t('coachMatches:started')}</p>
          <p className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-[15px] text-ink">
            <span>{t('coachMatches:lineUpLine')}</span>
            <span className="inline-flex items-center gap-2 font-medium">{line ? t(POSITION_WORD[line]) : '–'}<Lock size={14} aria-hidden="true" className="text-ink-3" /></span>
          </p>
        </div>
        : <>
          {start && <RadioGroup label={t('coachMatches:startedOrCameOn')} name="started-or-came-on" value={start.on ? 'started' : 'came-on'}
            onValueChange={value => onStart?.(value === 'started')}
            options={[{ value: 'started', label: t('coachMatches:started'), disabled: !!start.full, ...(start.full && { description: start.full }) },
              { value: 'came-on', label: t('coachMatches:cameOn') }]} />}
          <RadioGroup label={start?.on ? t('coachMatches:startedAs') : t('coachMatches:cameOnAs')} name="came-on-as" value={line ?? ''}
            onValueChange={value => onCameOn(value as Position)} options={POSITIONS.map(p => ({ value: p.value, label: t(POSITION_WORD[p.value]) }))} />
        </>}
      {line && <div className="grid gap-2">
        <p aria-hidden="true" className="text-sm text-ink-3">{t('coachMatches:movedTo')}</p>
        <ChipGroup label={t('coachMatches:movedTo')} value={moves} onValueChange={value => onMoves(value as Position[])}
          options={POSITIONS.filter(p => p.value !== line).map(p => ({ value: p.value, label: t(POSITION_WORD[p.value]) }))} />
      </div>}
      <div className="flex justify-end"><Button onClick={onClose}>{t('common:done')}</Button></div>
    </div>
  </BottomSheet>
}
