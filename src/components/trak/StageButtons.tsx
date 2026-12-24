import { STAGES, stageColours } from '@/lib/rating-areas'
import { useTranslation } from '@/lib/i18n'
import { RowButton } from '@/components/trak/standard'

/** TRAK-813: one rating band in three stages (U12 and under), as the mockup's three buttons: the stage's word and
 *  its line, the picked one filled in its colour. -1 is none picked yet. */
export function StageButtons({ label, value, onChange, disabled }: {
  label: string; value: number; onChange: (value: number) => void; disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <fieldset className="grid gap-2" disabled={disabled}>
      <legend className="mb-2 text-caption font-medium text-ink">{label}</legend>
      <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
        {STAGES.map((stage, i) => {
          const on = value === i, colours = stageColours(i)
          return <RowButton key={stage.word} aria-pressed={on} onClick={() => onChange(i)}
            className="grid min-h-14 min-w-0 content-start gap-0.5 rounded-xl border px-3 py-2.5 text-left  disabled:opacity-40"
            style={on ? { background: colours.bg, borderColor: colours.border } : { borderColor: 'rgb(var(--t-line))' }}>
            <span className="truncate text-caption font-semibold text-ink">{t(stage.word)}</span>
            <span className="text-note text-ink-3">{t(stage.hint)}</span>
          </RowButton>
        })}
      </div>
    </fieldset>
  )
}
