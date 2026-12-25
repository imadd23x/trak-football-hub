import { useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { Arriving } from '@/components/trak/Outline'
import { ObjectivesOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { DetailOverList } from '@/components/player/DetailOverList'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { useMySeason, type MyObjective } from '@/lib/my-season'
import { reportDate, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { dayInZone, evalDay } from '@/lib/evaluation'
import { useTranslation } from '@/lib/i18n'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { ObjectiveCard, SquadObjectives } from '@/components/player/ObjectivesLook'
import { objectiveSteps } from '@/lib/my-season'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-701 (Player frame 8/14, index TRAK-690; Imad, 2 Dec): Development › Objectives in the player frame, from
   development.js (objectivesPage, objectiveRow, objectiveModal). Your objectives (the open ones, with their word), the
   squad's season objectives one line each, and Done this season (the met ones, only when there is one). An objective
   opens over the list at /player/development/objectives/<id> (TRAK-696): its word, the day it was set (first shared;
   TRAK-721 adds it to season_plan_for_player) or met, and its latest check-in from a sent report. Structure only (R1).
   Left out: New and Got it (TRAK-694) and Your plan (TRAK-693). The Reports | Objectives sub-tabs are TRAK-700's
   DevelopmentTabs. Switch off: this route opens Home. TRAK-731: the look's cards (ObjectivesLook), always since TRAK-856. */

const LIST = '/player/development/objectives'
/** The evaluation that marked it Met. */
const metOn = (o: MyObjective) => o.history.find(h => h.status === 'met')?.due_on ?? null

/** The newest sent report (they come newest first) that answered this objective, and its answer. */
export function latestCheckIn(reports: FamilyReport[], id: string) {
  for (const { report } of reports) {
    const now = report.objectives.find(o => o.id === id)?.now
    if (now) return { day: report.report_day, now }
  }
  return null
}

function LatestCheckIn({ id, childId }: { id: string; childId: string }) {
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, true)
  const checkIn = reports.data && latestCheckIn(reports.data, id)
  // Read, and no report has answered it yet: nothing to say.
  if (checkIn === null) return null
  return <Section label={t('common:latestCheckIn')} read={reports} empty="" isEmpty={() => false} lines={1}>
    {() => checkIn && <p className="m-0 flex items-center justify-between gap-3 text-body text-ink">
      {t('common:reportDay', { date: reportDate(checkIn.day) })}<ObjectiveStatusChip status={checkIn.now} />
    </p>}
  </Section>
}

function ObjectiveDetail({ objective, childId, zone }: { objective: MyObjective; childId: string; zone: string }) {
  const { t } = useTranslation()
  const met = objective.status === 'met' ? metOn(objective) : null
  // TRAK-721: an open one says when it was set, in the academy's calendar day.
  const set = !met && objective.shared_at ? dayInZone(zone, new Date(objective.shared_at)) : null
  // Its terms look like the check-in's Section label below them.
  const term = SECTION_LABEL
  return <div className="grid gap-5 pb-6">
    <dl className="m-0 grid gap-5">
      <div className="grid gap-3 justify-items-start">
        <dt className={term}>{t('common:objectiveStatus')}</dt>
        {/* TRAK-731: the status is its path. */}
        <dd className="m-0 w-full"><ObjectivePath label={shownObjective(objective.title)} {...pathOf(objective)} /></dd>
      </div>
      {(met ?? set) && <div className="grid gap-3">
        <dt className={term}>{t(met ? 'common:metOn' : 'common:setOn')}</dt>
        <dd className="m-0 text-body text-ink">{evalDay((met ?? set)!, true)}</dd>
      </div>}
    </dl>
    <LatestCheckIn id={objective.id} childId={childId} />
  </div>
}

const pathOf = (o: MyObjective) => { const { now, before } = objectiveSteps(o); return { now, before } }

export default function PlayerFrameObjectives() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id } = useParams()
  const season = useMySeason()
  const plan = season.data
  const open = plan?.objectives.filter(o => o.status !== 'met') ?? []
  const done = plan?.objectives.filter(o => o.status === 'met') ?? []
  const shown = id ? plan?.objectives.find(o => o.id === id) : undefined
  if (!user) return null

  return <MobileShell width="page">
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-731: Yours, The squad, then Done this season, in one column (TRAK-752). */}
      <DevelopmentTabs active="objectives" />
      <Arriving outline={<ObjectivesOutline />}><div className="grid gap-6 laptop:gap-8">
      <Section label={t('common:yours')} read={season} what={t('common:yourSeason')}
        empty={plan === null ? t('common:seasonNotShared') : t('common:noOpenObjectives')} isEmpty={() => !open.length}>
        {() => <div className="grid gap-3">{open.map(o => <ObjectiveCard key={o.id} objective={o} squad={plan!.season_objectives} to={`${LIST}/${encodeURIComponent(o.id)}`} />)}</div>}
      </Section>
      <Section label={t('common:theSquad')} read={season} what={t('common:yourSeason')}
        empty={t('common:noSquadObjectives')} isEmpty={p => !p?.season_objectives.length}>
        {p => <SquadObjectives objectives={p!.season_objectives} />}
      </Section>
      {done.length > 0 && <Section label={t('common:doneThisSeason')} read={season} empty="">
        {() => <div className="grid gap-3">{done.map(o => <ObjectiveCard key={o.id} objective={o} squad={plan!.season_objectives} to={`${LIST}/${encodeURIComponent(o.id)}`} />)}</div>}
      </Section>}
      </div></Arriving>
    </div>
    <DetailOverList list={LIST} title={shownObjective(shown?.title) ?? t('common:yourObjectives')}>
      {shown ? <ObjectiveDetail objective={shown} childId={user.id} zone={plan!.time_zone} />
        : season.isError ? <LoadError what={t('common:yourSeason')} onRetry={() => { void season.refetch() }} retrying={season.isFetching} />
          : plan === undefined ? <Skeleton loading lines={3} label={t('common:loading')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-body text-ink-2">{t('common:objectiveGone')}</p>}
    </DetailOverList>
  </MobileShell>
}
