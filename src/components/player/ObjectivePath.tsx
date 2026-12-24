import { progressLabel, PROGRESS_OPTIONS, type Progress } from '@/lib/objective-progress'
import { useTranslation } from '@/lib/i18n'

/* TRAK-725 (player look): an objective as a four-step path. Not yet fills one step in the quiet colour, Some progress
   two in amber, On track three and Met four in green. The step's word sits under it, with the step it moved from since
   the evaluation before. Tokens only, so it follows the look. TRAK-731: an objective with no answer yet has an empty
   path and "Not rated yet"; `aside` sits at the right of the word's line ("Next: Met"). */
export const PROGRESS_TONE: Record<Progress, string> = { not_yet: 'bg-ink-2', some_progress: 'bg-attention', on_track: 'bg-success', met: 'bg-success' }

export function ObjectivePath({ label, now, before = null, aside }: { label: string; now: Progress | null; before?: Progress | null; aside?: string }) {
  const { t } = useTranslation()
  const step = now ? PROGRESS_OPTIONS.findIndex(o => o.value === now) + 1 : 0
  const total = PROGRESS_OPTIONS.length
  const word = progressLabel(now ?? 'unrated')
  return (
    <div role="img" aria-label={[now ? `${label}: ${word}, ${t('common:stepOf', { n: step, total })}` : `${label}: ${word}`, aside].filter(Boolean).join('. ')}>
      <div aria-hidden="true" className="grid grid-cols-4 gap-1">
        {PROGRESS_OPTIONS.map((o, i) => <div key={o.value} data-filled={i < step ? '' : undefined} className={`h-1.5 rounded-full ${now && i < step ? PROGRESS_TONE[now] : 'bg-line'}`} />)}
      </div>
      <p aria-hidden="true" className="mt-1.5 flex items-baseline justify-between gap-3 text-caption">
        <span>
          <span className={now ? 'font-medium text-ink' : 'text-ink-2'}>{word}</span>
          {now && before && before !== now && <span className="text-ink-2"> {t('common:fromStep', { step: progressLabel(before) })}</span>}
        </span>
        {aside && <span className="text-ink-2">{aside}</span>}
      </p>
    </div>
  )
}
