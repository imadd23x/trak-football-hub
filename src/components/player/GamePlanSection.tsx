import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useId } from 'react'
import { useTranslation } from '@/lib/i18n'
import type { SharedPlan } from '@/lib/games/share'
import { shownObjective } from '@/lib/objective-words'
import { shownJob } from '@/lib/games/job-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-286 (Games 4/8): the Game plan on the player's and the parent's event page, once the coach shares it
   (TRAK-282). The player reads the goals and their job, or, left out, the coach's note to them. TRAK-319 (Imad, 30 Oct):
   the parent reads only whether their child starts, is on the bench or isn't in the squad. The coach's Share step
   previews with this same component. TRAK-328 (Imad, 2 Nov): the goals read "Instructions", as on the coach's plan. */

const panel = `${CARD_EDGE} px-4 py-3`

export function GamePlanSection({ plan, as, coachName, childName, updated = false, jobFirst = false }: {
  plan: SharedPlan
  as: 'player' | 'parent'
  /** The coach's name, or null when it isn't known: "your coach". */
  coachName: string | null
  /** The child's first name, as the parent reads it. */
  childName: string
  /** A later share changed it, and the match hasn't kicked off. */
  updated?: boolean
  /** TRAK-704: the player frame's pop-up puts the player's role first, then what the team will try. */
  jobFirst?: boolean
}) {
  const { t } = useTranslation()
  const id = useId()
  const goals = plan.player?.goals ?? []
  const job = shownJob(plan.player?.job ?? '')
  const instructions = goals.length > 0 && <div className={panel}>
    <h3 className="text-meta font-medium text-ink">{t('family:gpInstructions')}</h3>
    <ol className="mt-2 grid gap-2">
      {goals.map((goal, i) => <li key={i} className="grid gap-1 text-meta">
        <span className="text-ink">{i + 1}. {shownObjective(goal.title || goal.looksLike)}</span>
        {goal.title && goal.looksLike && <span className="text-ink-2">{shownObjective(goal.looksLike)}</span>}
      </li>)}
    </ol>
  </div>
  return (
    <section aria-labelledby={id} className="arc grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className={SECTION_LABEL}>{t('coachHome:gamePlan')}</h2>
        {updated && <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>}
      </div>
      {!jobFirst && instructions}
      <div className={panel}>
        {plan.role === 'not_selected' ? <p className="text-meta font-medium text-ink">{t('common:notInSquadThisWeek')}</p>
          : job ? <>
              <h3 className="text-meta font-medium text-ink">{t('common:yourJob')}{plan.role === 'bench' ? t('family:gpBench') : ''}</h3>
              <p className="mt-2 whitespace-pre-line text-meta text-ink-2">{job}</p>
            </>
          : <p className="text-meta font-medium text-ink">{as === 'player' ? '' : `${childName}: `}{plan.role === 'bench' ? t('family:gpOnBench') : t('family:gpStarting')}</p>}
      </div>
      {jobFirst && instructions}
      {/* Imad, 28 Oct: a tinted panel like its neighbours, not Arc's card (a browsable item that lifts on hover), as
          the mockup's note. The parent's line has the mockup's dashed edge. */}
      {plan.player?.note && <div className="rounded-2xl px-4 py-3" style={{ background: 'rgb(var(--t-attention) / 0.15)' }}>
        <h3 className="text-meta font-medium text-ink">{coachName ? t('family:gpFromCoach', { name: coachName }) : t('family:gpFromYourCoach')}</h3>
        <p className="mt-2 whitespace-pre-line text-meta text-ink">{plan.player.note}</p>
      </div>}
    </section>
  )
}
