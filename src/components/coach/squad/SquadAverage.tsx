import { useMemo, type ReactNode } from 'react'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { AREA_WORD } from '@/lib/rating-areas'
import { squadAverage } from '@/lib/squad/attributes'
import type { AssessmentRow } from '@/lib/squad/snapshot'
import { useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/** TRAK-889 (B2, mockup 18 Dec): under the players on Squad › Players (TRAK-1025), the squad's average in each rating band over each player's
 *  latest assessment, as the band bars (the word, no number), the lowest marked. Coach only. Stages for U12 and under.
 *  `children` sit under the bars (TRAK-893: Send Play It Right homework). */
export function SquadAverage({ assessments, total, children }: { assessments: AssessmentRow[]; total: number; children?: ReactNode }) {
  const { t } = useTranslation()
  const average = useMemo(() => squadAverage(assessments), [assessments])
  return <section aria-labelledby="squad-average" className={`arc grid gap-4 ${CARD}`}>
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 id="squad-average" className={SECTION_LABEL}>{t('coachSquad:squadAverage')}</h2>
      <span className="text-caption text-ink-3">{t('coachSquad:assessedOf', { count: average.assessed, total })}</span>
    </div>
    <div className="grid gap-4 laptop:grid-cols-2 laptop:gap-x-10">
      {average.bands.map(({ key, value }) => {
        const tag = key === average.lowest ? t('coachSquad:lowest') : undefined
        return average.stages
          ? <CategoryBar key={key} label={t(AREA_WORD[key])} stage={value == null ? null : Math.round(value)} tag={tag} />
          : <CategoryBar key={key} label={t(AREA_WORD[key])} score={value ?? undefined} tag={tag} />
      })}
    </div>
    {children}
  </section>
}
