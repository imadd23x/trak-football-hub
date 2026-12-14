import { cloneElement, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Info } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { useFamilyFeature, useFeature } from '@/components/trak/parked'
import {
  AfterMatch, FromCoach, HomeLead, MatchdayDetails, NextMatchRow, TodayEvents, WorkingOn, YourSeason, leadOf, useAcademyZone,
} from '@/components/player/HomeLook'
import { homeDay } from '@/lib/home-day'
import { usePlayerMatches } from '@/lib/player-matches'
import { Badge } from '@/components/arc/badge/badge'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { LoadedWeekStrip } from '@/components/trak/WeekStrip'
import { Section, type SectionRead } from '@/components/player/Section'
import { MyTasks } from '@/components/player/MyTasks'
import { HomeBadges } from '@/components/player/Badges'
import { JOINING_WELCOME, JoiningCard, SelfReflectionCard } from '@/components/player/SelfReflectionCard'
import { OwnConsentCard, WaitingForParent } from '@/components/player/OwnConsentCard'
import { PlayerParentInviteCard } from '@/components/player/PlayerParentInviteCard'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { SeasonSoFarTiles, useSeasonSoFar } from '@/components/player/SeasonSoFar'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { changedEventZones, useMyTasks } from '@/lib/tasks'
import { usePlansReady } from '@/lib/player-plans'
import { objectiveWord, useMySeason, type MySeason } from '@/lib/my-season'
import { bandChange, overallOf, ratingsOn, reportDate, useFamilyReports } from '@/lib/player-report'
import { eventDay, eventHeading, eventTime, useUpcomingEvents, type PlayerEvent } from '@/lib/player-events'
import { shownEventKit, slotKitWord } from '@/lib/kit-templates'
import { localTodayISO } from '@/lib/event-time'
import { rosterSquad } from '@/lib/roster-squad'
import { openedAt, wasOpened } from '@/lib/games/news'
import { useJoining } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'
import { useSeenMarks } from '@/lib/seen-marks'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-698 (Player frame 4/14, index TRAK-690; Imad, 2 Dec): Home inside the player frame, in home.js's order: today's
   line, This week, My tasks, This season, My development, Season so far, Latest from your coach. Structure only (R1):
   today's cards and look. Each part reads on its own (R7, Section). The consent and parent invite cards stay where
   today's Home has them, after My tasks. For you, Can't make it and the calendar prompt leave Home: they move to
   Matches (slice 9), an event's pop-up (slice 6) and Profile (slice 12). An event opens at /player/events/<id> and a
   report at /player/development/reports/<id>, the pop-ups slices 6 and 7 build. With the switch off, today's Home.
   TRAK-736 (Player look 13/15): with player_look on too, HomeLook instead, one column on phone and laptop (L13). */

const card = 'rounded-2xl border border-line bg-surface p-5 laptop:p-6'
const textLink = 'inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-sm font-medium text-brand focus-visible:ring-2 focus-visible:ring-primary'
const eventPath = (event: { id: string }) => `/player/events/${encodeURIComponent(event.id)}`
const openObjectives = (plan: MySeason | null) => plan?.objectives.filter(o => o.status !== 'met') ?? []

/** The squad the coach put the player in (TRAK-674), never the sign-up copy. */
function useSquad(childId: string) {
  return useQuery({
    queryKey: ['player-home', 'squad', childId],
    queryFn: async () => {
      const { data, error } = await supabase.from('squad_players').select('age_group, status').eq('linked_player_id', childId)
      if (error) throw error
      return rosterSquad(data)
    },
  })
}

/** "Training today at 17:00. Bring: blue kit and water." Nothing on a day without an event, or before it's read. */
function TodayLine({ events }: { events: PlayerEvent[] | undefined }) {
  const { t } = useTranslation()
  const today = localTodayISO()
  const event = events?.find(e => e.date === today && e.status !== 'cancelled')
  if (!event) return null
  const what = eventHeading(event)
  const kit = shownEventKit(event.kit, event.kitSnapshot) ?? (event.kitSnapshot ? slotKitWord(event.kitSnapshot.slot) : null)
  return <p className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink-2">
    <Info size={18} aria-hidden="true" className="flex-none text-brand" />
    <span>{event.time ? t('common:homeToday', { what, time: event.time }) : t('common:homeTodayUntimed', { what })}
      {kit && ` ${t('common:homeBring', { kit })}`}</span>
  </p>
}

type ConsentStatus = { required: boolean; age?: number | null; consent_age?: number; threshold?: number; own_choice?: boolean | null }

/** Today's Home's consent cards, with the same rules (TRAK-177). */
function ConsentCards() {
  const { user } = useAuth()
  const [choseHere, setChoseHere] = useState(false)
  const status = useQuery({
    queryKey: ['player-home', 'consent', user?.id],
    enabled: !!user,
    queryFn: async () => {
      // `as any`: generated types predate the consent migration.
      const { data, error } = await (supabase.rpc as any)('my_consent_status')
      if (error) throw error
      return data as ConsentStatus | null
    },
  })
  const consent = status.data
  const decidesForSelf = consent?.age != null && consent.consent_age != null
    && consent.age >= consent.consent_age && consent.age < (consent.threshold ?? 18)
  return <div className="empty:hidden">
    {decidesForSelf && (choseHere || consent?.own_choice !== true) && (
      <OwnConsentCard turned={!consent?.required && consent?.own_choice == null}
        onChange={() => { setChoseHere(true); void status.refetch() }} />
    )}
    {consent?.required && !decidesForSelf && <WaitingForParent />}
  </div>
}

/** Several reads as one Section: loading until all are in, and Retry reads again only the ones that failed. */
function together(...reads: SectionRead<unknown>[]): SectionRead<true> {
  return {
    data: reads.every(read => read.data !== undefined) ? true : undefined,
    isError: reads.some(read => read.isError),
    isFetching: reads.some(read => read.isFetching),
    refetch: () => reads.filter(read => read.isError).forEach(read => read.refetch()),
  }
}

function ThisSeason({ childId, name, upcoming }: { childId: string; name: string; upcoming: ReturnType<typeof useUpcomingEvents> }) {
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, true)
  const squad = useSquad(childId)
  // TRAK-437: the position the coach set, nothing if none. The plan's own failure is My development's to show.
  const position = useMySeason().data?.position
  return <Section label={t('common:thisSeason')} read={together(upcoming, reports, squad)} empty="" isEmpty={() => false} lines={4}>
    {() => {
      const latest = reports.data?.[0]
      const now = latest && ratingsOn(latest.report, latest.report.report_day)
      const change = latest && bandChange(latest.report)
      const next = upcoming.data?.find(e => e.kind === 'match' && e.status !== 'cancelled')
      return <div className={`${card} grid gap-4`}>
        <div className="flex items-center gap-3.5">
          <PlayerFace name={name} size="lg" />
          <div className="min-w-0">
            <p className="text-lg font-medium text-ink">{name}</p>
            {(position || squad.data) && <p className="text-sm text-ink-3">{[position, squad.data].filter(Boolean).join(', ')}</p>}
          </div>
        </div>
        {now && overallOf(now) != null && <div className="grid gap-1 border-t border-line pt-4">
          <CategoryBar label={t('common:levelNow')} score={overallOf(now)!} />
          {change && <p className="text-sm text-ink-3">
            {t(`common:level${change.way === 'up' ? 'Up' : change.way === 'down' ? 'Down' : 'Same'}`, { band: change.before.word, month: change.month })}
          </p>}
        </div>}
        {next && <div className="grid gap-1 border-t border-line pt-4">
          <p className="text-sm font-medium text-ink-3">{t('common:nextMatch')}</p>
          <Link to={eventPath(next)} className="justify-self-start rounded-md text-[15px] font-medium text-ink hover:text-brand focus-visible:ring-2 focus-visible:ring-primary">
            {eventHeading(next)}
          </Link>
          <p className="text-sm text-ink-3">{eventDay(next)}, {eventTime(next)}</p>
        </div>}
      </div>
    }}
  </Section>
}

function MyDevelopment() {
  const { t } = useTranslation()
  return <Section label={t('common:myDevelopment')} read={useMySeason()} empty={t('common:noObjectivesYet')} isEmpty={plan => !openObjectives(plan).length}>
    {plan => <div className={`${card} grid gap-3`}>
      <ul className="m-0 grid list-none gap-2.5 p-0">
        {openObjectives(plan).map(o => {
          const word = objectiveWord(o)
          return <li key={o.id} className="flex items-start justify-between gap-2.5">
            <span className="text-[15px] font-medium text-ink">{shownObjective(o.title)}</span>
            {word && <ObjectiveStatusChip status={word} />}
          </li>
        })}
      </ul>
      <Link to="/player/development/objectives" className={textLink}>{t('common:openMyObjectives')} <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>}
  </Section>
}

/** Each tile opens Stats. */
function SeasonSoFarPart({ childId }: { childId: string }) {
  const { t } = useTranslation()
  return <Section label={t('common:seasonSoFar')} read={useSeasonSoFar(childId)} empty="" isEmpty={() => false}>
    {data => <SeasonSoFarTiles data={data} to="/player/stats" />}
  </Section>
}

function LatestFromCoach({ childId }: { childId: string }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  return <Section label={t('common:latestFromCoach')} read={useFamilyReports(childId, true)} empty={t('common:noReportYet')} lines={4}>
    {reports => {
      const latest = reports[0]
      const now = ratingsOn(latest.report, latest.report.report_day)
      const fresh = !wasOpened(childId, childId, 'report', latest.evaluation_id, latest.sent_at)
      const note = latest.note?.trim()
      return <article aria-label={t('common:reportOn', { date: reportDate(latest.report.report_day) })} className={`${card} grid gap-4`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[15px] font-medium text-ink">{t('common:reportOn', { date: reportDate(latest.report.report_day) })}</h3>
          {fresh && <Badge tone="success" size="sm">{t('common:new')}</Badge>}
        </div>
        {now && overallOf(now) != null && <CategoryBar label={t('common:overall')} score={overallOf(now)!} />}
        {note && <blockquote className="m-0 grid gap-1 border-l-2 border-line pl-3">
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{note}</p>
          {latest.coachName && <footer className="text-sm text-ink-3">{latest.coachName}</footer>}
        </blockquote>}
        <Link to={`/player/development/reports/${encodeURIComponent(latest.evaluation_id)}`} className={textLink}>
          {t('common:readYourReport')} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </article>
    }}
  </Section>
}

/** TRAK-736: the lead, Today, the consent and invite cards, From Coach, Working on and Your season. TRAK-763: This week
 *  moved to Events (Imad, 5 Dec). */
function HomeLook({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const changed = changedEventZones(useMyTasks().data)
  const upcoming = useUpcomingEvents(userId)
  const zone = useAcademyZone()
  // TRAK-737: matchday, the day after a match, or the usual Home. Without the results (none read, or no Games), only
  // matchday or the usual Home.
  const matches = usePlayerMatches(userId)
  const results = matches.data ?? (matches.isError ? [] : undefined)
  const day = upcoming.data && results ? homeDay(upcoming.data, results, new Date(), zone) : undefined
  const lead = day?.kind === 'usual' ? leadOf(upcoming.data!) : undefined
  const fromCoach = <FromCoach childId={userId} />
  // TRAK-832: a squad's first open shows its welcome.
  const joining = useJoining(useFamilyFeature('idp'))
  if (joining && openedAt(userId, userId, 'welcome', joining.squadPlayerId) == null) return <Navigate to={JOINING_WELCOME} replace />
  return <MobileShell width="page">
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:pt-6">
      <SelfReflectionCard />
      <JoiningCard />
      {upcoming.isError && !upcoming.data ? <LoadError what={t('common:yourEvents')} onRetry={() => { void upcoming.refetch() }} retrying={upcoming.isFetching} />
        : !day ? <Skeleton loading lines={4} label={t('common:loading')}>{null}</Skeleton>
        : day.kind === 'matchday' ? <>
          <HomeLead event={day.match} childId={userId} zone={zone} matchday />
          <MatchdayDetails event={day.match} childId={userId} />
        </>
        : day.kind === 'after' ? <>
          <AfterMatch result={day.result} />
          {fromCoach}
          {day.next && <NextMatchRow childId={userId} event={day.next} changed={changed} />}
        </>
        : lead && <HomeLead event={lead} childId={userId} zone={zone} />}
      {day && <TodayEvents childId={userId} events={upcoming.data!} changed={changed}
        leave={day?.kind === 'matchday' ? [day.match.id] : day?.kind === 'after' ? [day.result.event_id, day.next?.id] : [lead?.id]} />}
      <ConsentCards />
      <PlayerParentInviteCard playerUserId={userId} hideWhenLinked />
      {day && day.kind !== 'after' && fromCoach}
      <WorkingOn />
      <HomeBadges />
      <YourSeason childId={userId} />
    </div>
  </MobileShell>
}

export default function PlayerFrameHome() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const wide = useSideMenuScreen()
  // TRAK-580, TRAK-601: the week's "Updated" and "Plan ready", as today's Home.
  const changedEvents = changedEventZones(useMyTasks().data)
  const plansReady = usePlansReady().data?.events
  const childId = user?.id ?? ''
  const upcoming = useUpcomingEvents(childId)
  const look = useFeature('player_look')
  if (!user) return null
  if (look) return <HomeLook userId={user.id} />
  return <MobileShell width={wide ? 'wide' : 'page'}>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-4">
      <TodayLine events={upcoming.data} />
      <div className="grid content-start gap-6">
        {/* The week picker titles itself "This week". An event opens its pop-up at its own link (slice 6). */}
        <LoadedWeekStrip key={user.id} loadKey={user.id} absentFor={user.id} picker changed={changedEvents} planned={plansReady}
          renderSheet={(event, trigger) => cloneElement(trigger, { onClick: () => navigate(eventPath(event)) })}
          load={(from, to) => supabase.rpc('child_events', { p_child: user.id })
            .gte('event_date', from).lte('event_date', to).order('event_date', { ascending: true })} />
        <MyTasks key={user.id} />
        <ConsentCards />
        <PlayerParentInviteCard playerUserId={user.id} hideWhenLinked />
      </div>
      <div className="grid content-start gap-6">
        <ThisSeason childId={user.id} name={profile?.full_name || t('nav:player')} upcoming={upcoming} />
        <MyDevelopment />
        <SeasonSoFarPart childId={user.id} />
        <LatestFromCoach childId={user.id} />
      </div>
    </div>
  </MobileShell>
}
