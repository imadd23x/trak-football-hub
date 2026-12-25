import { format, parseISO } from 'date-fns'
import { Users } from 'lucide-react'
import { DetailLink } from '@/components/player/DetailOverList'
import { ObjectivePath, PROGRESS_TONE } from '@/components/player/ObjectivePath'
import { objectiveSteps, type MyObjective, type MySeasonObjective } from '@/lib/my-season'
import { progressLabel } from '@/lib/objective-progress'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-731 (Player look 8/15, index TRAK-723): Development › Objectives in the player look. Yours: one card per open
   objective with its title, its path (the step's word, "Next: …" on the right), every evaluation that answered it
   newest first (the day and the step, its dot in the path's colour), and "Part of" the squad objective it supports. One
   with no answer yet: its title and an empty path. The squad: each squad objective with its "looks like" line. Done this
   season: the met ones, each with a full path and the day it was met. A card opens TRAK-701/721's pop-up. One column
   at every size (TRAK-752). Reads: season_plan_for_player (useMySeason), as TRAK-701. */

const day = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: dateLocale() })

/** One objective's card. A link to its pop-up; nothing inside it is a control of its own. */
export function ObjectiveCard({ objective, squad, to }: { objective: MyObjective; squad: MySeasonObjective[]; to: string }) {
  const { t } = useTranslation()
  const title = shownObjective(objective.title)
  // TRAK-936: `supports` is the squad objective's id; show its name, and nothing when the player can't read one.
  const partOf = squad.find(s => s.id === objective.supports)?.title
  const { now, before, next, history } = objectiveSteps(objective)
  const met = objective.status === 'met' ? history.find(h => h.status === 'met')?.due_on ?? null : null
  return <article aria-label={title} className={`${CARD_EDGE} overflow-hidden`}>
    <DetailLink to={to} className="grid gap-4 p-5 text-left hover:bg-raised focus-visible:bg-raised laptop:p-6">
      <h3 className="m-0 text-heading font-medium text-ink">{title}</h3>
      <ObjectivePath label={title} now={now} before={met ? null : before}
        aside={next ? t('common:nextStep', { step: progressLabel(next) }) : met ? t('common:metOnDay', { day: day(met) }) : undefined} />
      {!met && history.length > 0 && <ol aria-label={t('common:objectiveAnswers', { title })}
        className="m-0 grid list-none gap-2 border-t border-line p-0 pt-4">
        {history.map(h => <li key={h.due_on} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-caption">
          <span className="text-ink-3">{day(h.due_on)}</span>
          <span className="flex items-center gap-2 text-ink">
            <span aria-hidden="true" className={`size-2 flex-none rounded-full ${PROGRESS_TONE[h.status]}`} />{progressLabel(h.status)}
          </span>
        </li>)}
      </ol>}
      {!met && partOf && <p className="m-0 flex items-center gap-2 border-t border-line pt-4 text-caption text-ink-3">
        <Users size={14} aria-hidden="true" className="flex-none" />{t('common:partOf', { objective: shownObjective(partOf) })}
      </p>}
    </DetailLink>
  </article>
}

/** The squad's objectives, each with its "looks like" line. */
export function SquadObjectives({ objectives }: { objectives: MySeasonObjective[] }) {
  return <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
    {objectives.map(o => <li key={o.id} className="grid gap-1 px-5 py-4">
      <span className="text-body font-medium text-ink">{shownObjective(o.title)}</span>
      {o.looks_like && <span className="text-caption text-ink-2">{shownObjective(o.looks_like)}</span>}
    </li>)}
  </ul>
}
