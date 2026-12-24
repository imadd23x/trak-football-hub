import { useState, type FormEvent } from 'react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { MorphSelect } from '@/components/arc/morph-select/morph-select'
import { FORMATIONS, FORMATS, type Format } from '@/lib/games/formations'
import { shapeItems } from '@/lib/games/shape-items'
import { useTranslation } from '@/lib/i18n'

/* TRAK-357: New formation (a name, a format and a shape; it starts from the players on the pitch now), a small sheet,
   Cancel or Create. A name is one line of up to 32 characters. Renaming is in place on the card (TRAK-882). */

export type NameSheetMode = { format: Format; shape: string }
export type Named = { name: string; format: Format; shape: string }

export const NAME_MAX = 32

export function NameSheet({ mode, problem, saving, onClose, onDone }: {
  mode: NameSheetMode
  problem: string | null
  saving: boolean
  onClose: () => void
  onDone: (named: Named) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [format, setFormat] = useState<Format>(mode.format)
  const [shape, setShape] = useState(mode.shape)
  const [empty, setEmpty] = useState(false)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim().replace(/\s+/g, ' ')
    if (!trimmed) { setEmpty(true); return }
    onDone({ name: trimmed, format, shape })
  }
  const error = empty ? t('coachSquad:fmNameMissing') : problem
  // TRAK-937: the shape list is taller than the form; a laptop's card lets it open past its edge, a phone's sheet opens tall.
  return <BottomSheet className="arc" roomForPickers initialDetent={1} open onOpenChange={open => { if (!open) onClose() }} title={t('coachSquad:fmNew')}>
    <form onSubmit={submit} className="grid gap-4 pb-4">
      <label className="grid gap-2">
        <span className="text-caption font-medium text-ink">{t('coachSquad:fmName')}</span>
        <input value={name} maxLength={NAME_MAX} placeholder={t('coachSquad:fmNameExample')} onChange={e => { setName(e.target.value); setEmpty(false) }}
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'formation-name-error' : undefined}
          className="min-h-11 rounded-xl border border-line bg-surface px-3 text-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
      </label>
      {error && <p id="formation-name-error" role="alert" className="text-caption text-danger">{error}</p>}
      {/* TRAK-453: one control for format and shape, as a match's line-up has; a shape in another format switches the format. */}
      <MorphSelect label={t('coachSquad:fmFormatAndShape')} items={shapeItems()} value={shape} searchable={false} panelWidth={200}
        onValueChange={next => { setShape(next); setFormat(FORMATS.find(size => FORMATIONS[size].includes(next)) ?? format) }} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="button" variant="ghost" onClick={onClose}>{t('coachSchedule:cancel')}</Button>
        <Button type="submit" loading={saving}>{t('coachSquad:fmCreate')}</Button>
      </div>
    </form>
  </BottomSheet>
}
