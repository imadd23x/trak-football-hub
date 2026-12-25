import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { StatsOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { SeasonTiles as LookTiles, StatRows, YourJobs } from '@/components/player/StatsLook'
import { SeasonColumns, YourLevel } from '@/components/player/ReportsLook'
import { nextEvaluation, useMySeason } from '@/lib/my-season'
import { useTrainingAttendance } from '@/components/player/SeasonSoFar'
import { usePlayerMatches } from '@/lib/player-matches'
import { ratingsOn, useFamilyReports } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'

/* TRAK-705 (Player frame 10/14, index TRAK-690; Imad, 2 Dec): Stats in the player frame, from stats.js. The player's own
   season, never compared with anyone. Season so far: matches played of the squad's, starts, goals, assists, and
   trainings attended of the counted ones. Match by match, newest first: each match links to its pop-up in Matches, with
   goals, assists and Did the job, or "Didn't play". Your level this season: slice 7's ladder, with a link to Reports.
   Reads slice 9's matches_for_player, child_training_attendance (as Home's Season so far) and the sent reports. No
   minutes or "Coming later" card (TRAK-692). Structure only (R1). Switch off: no Stats page (PlayerSection opens Home).
   TRAK-734: the look's Stats (StatsLook), which adds the season plan for Objectives on track.
   TRAK-774 (Stats and Development 1/6, index TRAK-773): Stats is "how am I doing right now?". Your
   level comes first and This season last (both from Development › Reports, TRAK-732); Objectives on track leaves for
   Development. The season plan stays for This season's next report. */

export default function PlayerFrameStats() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const matches = usePlayerMatches(user?.id)
  const training = useTrainingAttendance(user?.id)
  // The look shows the level as Your level and This season; the plan gives This season's next report.
  const reports = useFamilyReports(user?.id, true)
  const plan = useMySeason()
  if (!user) return null

  // As Reports did (TRAK-732): no report with ratings yet, no Your level and no This season.
  const rated = reports.data?.some(r => ratingsOn(r.report, r.report.report_day))
  return <MobileShell><Arriving outline={<StatsOutline />}>
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {rated && <YourLevel reports={reports.data!} />}
      {/* Zeros rather than an empty line, as Matches' This season. */}
      <Section label={t('common:seasonSoFar')} read={matches} what={t('common:yourMatchesWhat')} empty="" isEmpty={() => false} lines={2}>
        {data => <LookTiles matches={data} />}
      </Section>
      <Section label={t('common:yourJobs')} read={matches} what={t('common:yourMatchesWhat')} empty={t('common:noMatchesPlayedYet')}
        isEmpty={data => !data.some(m => m.played)}>
        {data => <YourJobs matches={data} />}
      </Section>
      <Section read={training} empty="" isEmpty={() => false} lines={1}>
        {data => <StatRows training={data} />}
      </Section>
      {rated && <Section label={t('common:thisSeason')} read={reports} empty="">
        {data => <SeasonColumns reports={data} next={plan.data ? nextEvaluation(plan.data) : null} />}
      </Section>}
    </div>
  </Arriving></MobileShell>
}
