import { useNavigate } from 'react-router-dom'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Button } from '@/components/arc/button/button'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { objectiveWord, useMySeason } from '@/lib/my-season'
import { firstName, type ParentChild } from '@/lib/parent-data'
import { useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-399 (Season plan 18/18 build 4/8, spec TRAK-366): the Season plan card on the family Home, for the child chosen
   in the picker (the read is keyed by the child, so it follows the picker). The squad's objectives as words, then the
   child's with their latest word, read-only. New until the guardian opens the page: a family has
   no Got it, and the coach never reads that they looked. No card when the database returns no plan (not shared, switch
   off, consent withdrawn) and none when the read fails: Home's other errors are not this card's to show. No coach note
   and no reasons: the function never returns them. */
export function FamilySeasonCard({ child }: { child: ParentChild }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { data: plan } = useMySeason(child.id)
  if (!plan) return null
  const font = { fontFamily: 'var(--t-font)' }
  return (
    // TRAK-855: a white card with a thin line, as Home's other cards; New is the Latest report's badge (it had a
    // pine edge and ring and grey capitals).
    <section aria-label={t('nav:seasonPlan')} className={`arc mb-3.5 grid gap-3 ${CARD_EDGE} p-4`}>
      <div className="flex items-center justify-between gap-2.5">
        <h2 className={SECTION_LABEL} style={font}>{t('nav:seasonPlan')}</h2>
        {plan.is_new && <StatusPill tone="needs" size="sm">{t('common:new')}</StatusPill>}
      </div>
      <div className="grid gap-2.5">
        <h3 className="text-body font-medium text-ink-2" style={font}>{t('family:squadObjectives')}</h3>
        <ul className="m-0 grid list-none gap-2.5 p-0">
          {plan.season_objectives.map(o => <li key={o.id} className="text-body font-medium text-ink" style={font}>{shownObjective(o.title)}</li>)}
        </ul>
      </div>
      <hr className="m-0 border-0 border-t border-line" />
      <div className="grid gap-2.5">
        <h3 className="text-body font-medium text-ink-2" style={font}>{t('family:childObjectives', { name: firstName(child) })}</h3>
        <ul className="m-0 grid list-none gap-2.5 p-0">
          {plan.objectives.map(o => {
            const word = objectiveWord(o)
            return <li key={o.id} className="flex items-start justify-between gap-2.5">
              <span className="text-body font-medium text-ink" style={font}>{shownObjective(o.title)}</span>
              {word && <ObjectiveStatusChip status={word} />}
            </li>
          })}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-2.5">
        <span />
        <Button variant="ghost" size="lg" onClick={() => navigate('/parent/season')}>{t('family:seeSeasonPlan')}</Button>
      </div>
    </section>
  )
}
