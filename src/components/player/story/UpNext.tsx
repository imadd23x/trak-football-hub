import { useAuth } from '@/contexts/AuthContext'
import { NextObjectives, ReportHomework, readerOf } from '@/components/player/ReportIdp'
import { StepHeading } from '@/components/player/story/StepHeading'
import type { ChapterProps } from '@/components/player/story/chapters'
import { CARD, SECTION_LABEL } from '@/components/trak/standard'
import { reportDate } from '@/lib/player-report'
import { useReportFocus } from '@/lib/report-focus'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1081 (Player reports 8/12, index TRAK-1073): the last chapter answers "What can I try at the next session?"
   with what the report holds: the next period's real dates, the home practice given (how often, until when, and the
   coach's own steps), and the objectives going into it, the new ones marked. With none of that, an honest finish: the
   season's last report says so, a period with nothing set says so, and an older report or one without idp closes
   plainly. Never a period length it doesn't hold. The story's Full report, See my card and Replay story follow it.
   TRAK-1083 (Player reports 10/12): the player may select one of the next objectives to work on first; See my card
   then shows it on this report's card (ReportCard). Kept for this session only (report-focus). */

export function UpNext({ one, chapter, idp, headed }: ChapterProps<'next'>) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { focus, select } = useReportFocus(user?.id, one)
  const r = one.report, p = chapter.period
  const homework = !!chapter.homework, objectives = !!chapter.objectives
  // next_period null: the season's last report; undefined: sent before TRAK-822, which doesn't say.
  const end = r.next_period === null ? 'common:nextSeasonDone' : idp && p ? 'common:nextNothingSet' : 'common:storyEnd'
  return <section aria-labelledby={headed ? 'story-lead' : 'story-next-up'} data-story="next-up" className="grid min-w-0 content-start gap-4">
    {!headed && <StepHeading><span id="story-next-up">{chapter.label}</span></StepHeading>}
    {p && <p className="m-0 text-caption text-ink-3">
      {t('common:nextPeriodDates', { dates: t('common:periodDates', { from: reportDate(p.from), to: reportDate(p.to) }) })}
    </p>}
    {homework || objectives ? <>
      <p className="m-0 text-card text-ink">{t('common:nextSessionAsk')}</p>
      {homework && <div className={`grid gap-3 ${CARD}`}>
        <h3 className={`m-0 ${SECTION_LABEL}`}>{t('common:homePractice')}</h3>
        <ReportHomework report={r} />
      </div>}
      {objectives && <div className={`grid gap-3 ${CARD}`}>
        <h3 className={`m-0 ${SECTION_LABEL}`}>{t('common:nextObjectives')}</h3>
        {/* TRAK-1083: the hint, then the confirmation, read out when it changes. */}
        <p aria-live="polite" className="m-0 text-caption text-ink-2">
          {focus ? t('common:focusAdded', { title: shownObjective(focus.title) }) : t('common:focusSelect')}
        </p>
        <NextObjectives report={r} reader={readerOf('player', r.player_name, one.coachName)} focus={{ id: focus?.id, select }} />
      </div>}
    </> : <p className="m-0 text-body text-ink-2">{t(end)}</p>}
  </section>
}
