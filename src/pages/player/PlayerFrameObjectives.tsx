import { useParams } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { familyColumns, familyStack } from '@/components/trak/FamilyPage'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { Section } from '@/components/player/Section'
import { DetailLink, DetailOverList } from '@/components/player/DetailOverList'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { objectiveWord, useMySeason, type MyObjective } from '@/lib/my-season'
import { reportDate, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { progressLabel } from '@/lib/objective-progress'
import { dayInZone, evalDay } from '@/lib/evaluation'
import { useTranslation } from '@/lib/i18n'
import { useFeature } from '@/components/trak/parked'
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
   DevelopmentTabs. Switch off: this route opens Home. TRAK-731: with player_look on, the look's cards (ObjectivesLook). */

const LIST = '/player/development/objectives'
const rows = 'm-0 list-none divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface p-0'
const row = 'flex min-h-[52px] w-full items-center gap-3 px-5 py-3 text-left text-[15px] text-ink'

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

function ObjectiveRows({ objectives }: { objectives: MyObjective[] }) {
  return <ul className={rows}>
    {objectives.map(o => {
      const word = objectiveWord(o)
      return <li key={o.id}>
        <DetailLink to={`${LIST}/${encodeURIComponent(o.id)}`} className={`${row} hover:bg-raised focus-visible:bg-raised`}>
          <span className="flex-1 font-medium">{shownObjective(o.title)}</span>
          {word && <ObjectiveStatusChip status={word} />}
          <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
        </DetailLink>
      </li>
    })}
  </ul>
}

function LatestCheckIn({ id, childId }: { id: string; childId: string }) {
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, true)
  const checkIn = reports.data && latestCheckIn(reports.data, id)
  // Read, and no report has answered it yet: nothing to say.
  if (checkIn === null) return null
  return <Section label={t('common:latestCheckIn')} read={reports} empty="" isEmpty={() => false} lines={1}>
    {() => checkIn && <p className="m-0 flex items-center justify-between gap-3 text-[15px] text-ink">
      {t('common:reportDay', { date: reportDate(checkIn.day) })}<ObjectiveStatusChip status={checkIn.now} />
    </p>}
  </Section>
}

function ObjectiveDetail({ objective, childId, zone, look = false }: { objective: MyObjective; childId: string; zone: string; look?: boolean }) {
  const { t } = useTranslation()
  const word = objectiveWord(objective)
  const met = objective.status === 'met' ? metOn(objective) : null
  // TRAK-721: an open one says when it was set, in the academy's calendar day.
  const set = !met && objective.shared_at ? dayInZone(zone, new Date(objective.shared_at)) : null
  // Its terms look like the check-in's Section label below them.
  const term = SECTION_LABEL
  return <div className="grid gap-5 pb-6">
    <dl className="m-0 grid gap-5">
      <div className="grid gap-3 justify-items-start">
        <dt className={term}>{t('common:objectiveStatus')}</dt>
        {/* TRAK-731: in the look, the status is its path. */}
        <dd className={look ? 'm-0 w-full' : 'm-0'}>{look ? <ObjectivePath label={shownObjective(objective.title)} {...pathOf(objective)} />
          : word ? <ObjectiveStatusChip status={word} /> : <span className="text-[15px] text-ink-2">{progressLabel('unrated')}</span>}</dd>
      </div>
      {(met ?? set) && <div className="grid gap-3">
        <dt className={term}>{t(met ? 'common:metOn' : 'common:setOn')}</dt>
        <dd className="m-0 text-[15px] text-ink">{evalDay((met ?? set)!, true)}</dd>
      </div>}
    </dl>
    <LatestCheckIn id={objective.id} childId={childId} />
  </div>
}

const pathOf = (o: MyObjective) => { const { now, before } = objectiveSteps(o); return { now, before } }

export default function PlayerFrameObjectives() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const wide = useSideMenuScreen()
  const { id } = useParams()
  const season = useMySeason()
  const plan = season.data
  const open = plan?.objectives.filter(o => o.status !== 'met') ?? []
  const done = plan?.objectives.filter(o => o.status === 'met') ?? []
  const shown = id ? plan?.objectives.find(o => o.id === id) : undefined
  const look = useFeature('player_look')
  if (!user) return null

  return <MobileShell width={wide && !look ? 'wide' : 'page'}>
    {look ? <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-731: Yours, The squad, then Done this season, in one column (TRAK-752). */}
      <DevelopmentTabs active="objectives" look />
      <Section label={t('common:yours')} read={season} what={t('common:yourSeason')}
        empty={plan === null ? t('common:seasonNotShared') : t('common:noOpenObjectives')} isEmpty={() => !open.length}>
        {() => <div className="grid gap-3">{open.map(o => <ObjectiveCard key={o.id} objective={o} to={`${LIST}/${encodeURIComponent(o.id)}`} />)}</div>}
      </Section>
      <Section label={t('common:theSquad')} read={season} what={t('common:yourSeason')}
        empty={t('common:noSquadObjectives')} isEmpty={p => !p?.season_objectives.length}>
        {p => <SquadObjectives objectives={p!.season_objectives} />}
      </Section>
      {done.length > 0 && <Section label={t('common:doneThisSeason')} read={season} empty="">
        {() => <div className="grid gap-3">{done.map(o => <ObjectiveCard key={o.id} objective={o} to={`${LIST}/${encodeURIComponent(o.id)}`} />)}</div>}
      </Section>}
    </div> : <div className="arc grid gap-6 pb-4">
      <DevelopmentTabs active="objectives" />
      <div className={familyColumns}>
        <div className={familyStack}>
          <Section label={t('common:yourObjectives')} read={season} what={t('common:yourSeason')}
            empty={plan === null ? t('common:seasonNotShared') : t('common:noOpenObjectives')} isEmpty={() => !open.length}>
            {() => <ObjectiveRows objectives={open} />}
          </Section>
          {done.length > 0 && <Section label={t('common:doneThisSeason')} read={season} empty="">
            {() => <ObjectiveRows objectives={done} />}
          </Section>}
        </div>
        <Section label={t('common:squadObjectives')} read={season} what={t('common:yourSeason')}
          empty={t('common:noSquadObjectives')} isEmpty={p => !p?.season_objectives.length}>
          {p => <ul className={rows}>{p!.season_objectives.map(o => <li key={o.id} className={row}>{shownObjective(o.title)}</li>)}</ul>}
        </Section>
      </div>
    </div>}
    <DetailOverList list={LIST} title={shownObjective(shown?.title) ?? t('common:yourObjectives')}>
      {shown ? <ObjectiveDetail objective={shown} childId={user.id} zone={plan!.time_zone} look={look} />
        : season.isError ? <LoadError what={t('common:yourSeason')} onRetry={() => { void season.refetch() }} retrying={season.isFetching} />
          : plan === undefined ? <Skeleton loading lines={3} label={t('common:loading')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-[15px] text-ink-2">{t('common:objectiveGone')}</p>}
    </DetailOverList>
  </MobileShell>
}
