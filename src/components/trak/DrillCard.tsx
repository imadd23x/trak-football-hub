import { DrillPitch } from '@/components/coach/training/library/DrillPitch'
import { useTranslation } from '@/lib/i18n'
import { FALLBACK_PLAYERS, START_LEVEL, libraryDrill } from '@/lib/training/library'
import type { PlanPractice } from '@/lib/player-plans'

/* TRAK-672 (coach–player rename 4/6, Makis's contract for P13): one drill of a training's plan as the player reads it,
   moved here from TrainingPlan.tsx unchanged. Its part and minutes, the drill, its picture when it's one of Trak's, the
   set-up and its details. Never "Watch for" or the coach's note: child_training_plan doesn't send them. The coach's
   own drill card is src/components/coach/training/library/DrillCard.tsx. */

export function DrillCard({ practice: p }: { practice: PlanPractice }) {
  const { t } = useTranslation()
  const drill = libraryDrill(p.trak_drill)
  const details = [p.area, p.numbers, p.direction, p.targets, p.conditions].filter(Boolean).join(', ')
  return <li className="grid gap-2 border-t border-line pt-4">
    <p className="text-caption text-ink-3">{[p.part, t('coachHome:minutes', { count: p.minutes })].filter(Boolean).join(', ')}</p>
    <h3 className="text-body font-medium text-ink">{p.name}</h3>
    {/* ponytail: drawn for a squad of 15, as a drill whose squad size isn't known; the coach's own squad size if it differs much. */}
    {drill && <div className="max-w-sm overflow-hidden rounded-xl"><DrillPitch drill={drill} players={FALLBACK_PLAYERS} level={p.trak_level ?? START_LEVEL} variant="card" /></div>}
    {p.how && <ul className="grid list-disc gap-1 pl-5 text-body text-ink-2">{p.how.split('\n').filter(line => line.trim()).map((line, i) => <li key={i}>{line}</li>)}</ul>}
    {details && <p className="text-caption text-ink-3">{details}</p>}
  </li>
}
