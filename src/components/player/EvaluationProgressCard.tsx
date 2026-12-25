import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { format, parseISO } from 'date-fns'
import { progressLabel } from '@/lib/objective-progress'
import type { EvaluationObjective } from '@/lib/evaluation-progress'
import { useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-401, TRAK-402 (Season plan 18/18 builds 6 and 7, spec TRAK-366): the Progress on one published evaluation, shared by
   the player's evaluation page and the family's assessment. Each objective with its word at this evaluation and, once
   there is more than one, "4 Oct: Not yet, then 1 Nov: On track". It carries no note. */

const font = { fontFamily: 'var(--t-font)' }

/** `look`: TRAK-441 slice 5, the coach's card heading (the family_look switch). */
export function EvaluationProgressCard({ objectives, look = false }: { objectives: EvaluationObjective[]; look?: boolean }) {
  const { t } = useTranslation()
  if (objectives.length === 0) return null
  return (
    <section aria-label={t('common:progress')} className={`grid gap-3 ${CARD}`}>
      <h2 className={look ? SECTION_LABEL : 'text-body font-medium text-ink-2'} style={look ? undefined : font}>{t('common:progress')}</h2>
      <ul className="m-0 grid list-none gap-3.5 p-0">
        {objectives.map(o => (
          <li key={o.id} className="grid gap-1">
            <div className="flex items-start justify-between gap-2.5">
              <span className="text-body font-medium text-ink" style={font}>{shownObjective(o.title)}</span>
              <ObjectiveStatusChip status={o.status} />
            </div>
            {o.history.length > 1 && (
              <span className="text-caption text-ink-2" style={font}>
                {o.history.map(h => `${format(parseISO(h.due_on), 'd MMM')}: ${progressLabel(h.status)}`).join(', then ')}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
