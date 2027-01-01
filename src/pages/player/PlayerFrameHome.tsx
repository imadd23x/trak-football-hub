import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { HomeOutline } from '@/components/player/PlayerOutlines'
import { useFamilyFeature } from '@/components/trak/parked'
import {
  AfterMatch, HomeLead, MatchdayDetails, NextMatchRow, TodayEvents, WorkingOn, YourSeason, leadOf, useAcademyZone,
} from '@/components/player/HomeLook'
import { FromCoach, useHomeworkWaiting } from '@/components/player/FromCoach'
import { HomePlayItRight } from '@/components/player/HomePlayItRight'
import { MyFocus } from '@/components/player/MyFocus'
import { homeDay } from '@/lib/home-day'
import { usePlayerMatches } from '@/lib/player-matches'
import { FirstBadge, HomeBadges } from '@/components/player/Badges'
import { useNamed, type AnswersSent } from '@/components/player/ReflectionParts'
import { JOINING_WELCOME, JoiningCard, SelfReflectionCard } from '@/components/player/SelfReflectionCard'
import { OwnConsentCard, WaitingForParent } from '@/components/player/OwnConsentCard'
import { PlayerParentInviteCard } from '@/components/player/PlayerParentInviteCard'
import { changedEventZones, useMyTasks } from '@/lib/tasks'
import { useUpcomingEvents } from '@/lib/player-events'
import { openedAt } from '@/lib/games/news'
import { useMySeason } from '@/lib/my-season'
import { useJoining, useMyFocus } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'

/* TRAK-698 (Player frame 4/14, index TRAK-690; Imad, 2 Dec): Home inside the player frame, in home.js's order: today's
   line, This week, My tasks, This season, My development, Season so far, Latest from your coach. Structure only (R1):
   today's cards and look. Each part reads on its own (R7, Section). The consent and parent invite cards stay where
   today's Home has them, after My tasks. For you, Can't make it and the calendar prompt leave Home: they move to
   Matches (slice 9), an event's pop-up (slice 6) and Profile (slice 12). An event opens at /player/events/<id> and a
   report at /player/development/reports/<id>, the pop-ups slices 6 and 7 build.
   TRAK-736 (Player look 13/15): HomeLook, one column on phone and laptop (L13); always since TRAK-856. */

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

/** TRAK-1047: who the answers on joining went to, on the visit that follows sending them; undefined on any other. */
function useAnswersSent() {
  const navigate = useNavigate()
  const told = (useLocation().state as AnswersSent)?.answersSentTo
  const [to] = useState(told)
  // The browser keeps it with the page, so a reload or Back would say it again.
  useEffect(() => { if (told !== undefined) navigate('/player/home', { replace: true, state: null }) }, [told, navigate])
  return to
}

/** TRAK-1047: "Answers sent to Coach Sam", under the first badge until that closes. */
function AnswersSentLine({ to, focus }: { to: string | null; focus: boolean }) {
  const named = useNamed(to)
  const line = useRef<HTMLParagraphElement>(null)
  return <>
    <p ref={line} role="status" tabIndex={-1} className="m-0 flex items-start gap-2 text-caption font-semibold text-success focus:outline-none">
      <CheckCircle2 size={16} aria-hidden="true" className="mt-0.5 flex-none" />{named('answersSent')}
    </p>
    <FirstBadge returnFocusTo={line} focus={focus} />
  </>
}

/** TRAK-736: the lead, Play It Right (TRAK-1020), Today, the consent and invite cards, From Coach, Working on (My focus until the coach gives an objective, TRAK-1053) and Your season. TRAK-763: This week
 *  moved to Events (Imad, 5 Dec). */
function HomeLook({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const sentTo = useAnswersSent()
  const changed = changedEventZones(useMyTasks().data)
  const upcoming = useUpcomingEvents(userId)
  const zone = useAcademyZone()
  // TRAK-737: matchday, the day after a match, or the usual Home. Without the results (none read, or no Games), only
  // matchday or the usual Home.
  const matches = usePlayerMatches(userId)
  const results = matches.data ?? (matches.isError ? [] : undefined)
  const day = upcoming.data && results ? homeDay(upcoming.data, results, new Date(), zone) : undefined
  const lead = day?.kind === 'usual' ? leadOf(upcoming.data!) : undefined
  // TRAK-1020: under From Coach when homework waits there, else under the match (or what leads in its place). TRAK-1087:
  // the homework has its own picture, so the card under it has none.
  const homework = useHomeworkWaiting() && !!day
  const play = <HomePlayItRight picture={!homework} />
  const fromCoach = <><FromCoach childId={userId} />{homework && play}</>
  // TRAK-832: a squad's first open shows its welcome.
  const idp = useFamilyFeature('idp')
  const joining = useJoining(idp)
  // TRAK-1053: what the player chose, until the coach gives them an objective; never both lists, so neither shows while
  // it isn't known which.
  const chosen = useMyFocus(idp), plan = useMySeason().data
  const focus = plan === undefined || plan?.objectives.length ? null : chosen
  if (joining && openedAt(userId, userId, 'welcome', joining.squadPlayerId) == null) return <Navigate to={JOINING_WELCOME} replace />
  return <MobileShell width="page"><Arriving outline={<HomeOutline />}>
    <div data-home="" className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:pt-6">
      {sentTo !== undefined && <AnswersSentLine to={sentTo} focus={!!focus} />}
      <SelfReflectionCard />
      <JoiningCard />
      {upcoming.isError && !upcoming.data ? <LoadError what={t('common:yourEvents')} onRetry={() => { void upcoming.refetch() }} retrying={upcoming.isFetching} />
        : !day ? null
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
      {!homework && play}
      {day && <TodayEvents childId={userId} events={upcoming.data!} changed={changed}
        leave={day?.kind === 'matchday' ? [day.match.id] : day?.kind === 'after' ? [day.result.event_id, day.next?.id] : [lead?.id]} />}
      <ConsentCards />
      <PlayerParentInviteCard playerUserId={userId} hideWhenLinked />
      {day && day.kind !== 'after' && fromCoach}
      {focus === null ? <WorkingOn /> : focus && <MyFocus focus={focus} />}
      <HomeBadges answersSent={sentTo !== undefined} />
      <YourSeason childId={userId} />
    </div>
  </Arriving></MobileShell>
}

export default function PlayerFrameHome() {
  const { user } = useAuth()
  if (!user) return null
  return <HomeLook userId={user.id} />
}
