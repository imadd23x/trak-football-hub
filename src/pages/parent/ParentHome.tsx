import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { MobileShell, NavBar, MetadataLabel } from '@/components/trak'
import { HomeHeader, PersonMark } from '@/components/trak/HomeHeader'
import { LoadedWeekStrip } from '@/components/trak/WeekStrip'
import { EventSheet } from '@/components/trak/EventSheet'
import { CantMakeIt, CantMakeItButton } from '@/components/parent/CantMakeIt'
import { supabase } from '@/integrations/supabase/client'
import { ParentChildSwitcher, ParentFamilyContent, ParentLoadError, ParentLoading } from '@/components/parent/ParentFamily'
import { ParentAlertsBell } from '@/components/parent/ParentAlertsBell'
import { ParentHomeOutline } from '@/components/parent/ParentOutlines'
import { Arriving, useArrived } from '@/components/trak/Outline'
import { ApprovedAwaitingList } from '@/components/parent/ApprovedAwaitingSignup'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useChildrenAwaitingConsent, useParentDevelopment, useParentEvents, useParentMatches, useRosterChildrenAwaitingConsent, useChildLogins } from '@/hooks/useParentData'
import { formatParentDate, matchResult } from '@/lib/parent-data'
import { CalendarHomePrompt } from '@/components/trak/AddToCalendar'
import { ParentAssessmentCarousel } from '@/components/parent/ParentAssessmentCarousel'
import { useProgressLines } from '@/lib/evaluation-progress'
import { useMySeason } from '@/lib/my-season'
import { FamilySeasonCard } from '@/components/parent/FamilySeasonCard'
import { ParentConsentBar } from '@/pages/parent/ParentConsent'
import { FrameActions, useFamilyLook } from '@/components/trak/FamilyFrame'
import { ForYou } from '@/components/trak/ForYou'
import { LatestReport } from '@/components/player/LatestEvaluation'
import { SeasonSoFar } from '@/components/player/SeasonSoFar'
import { useTranslation } from '@/lib/i18n'
import { useAwardName } from '@/lib/player-awards'
import { familyH2 } from '@/components/trak/FamilyPage'
import { CARD, RowButton } from '@/components/trak/standard'

/** TRAK-748: the bell's award opens Home here (/parent/home#recognition), a frame after the page shows so arriving doesn't
 *  undo it. */
function OpenAtRecognition() {
  const { hash, key } = useLocation()
  const arrived = useArrived()
  useEffect(() => {
    if (hash !== '#recognition' || !arrived) return
    const frame = requestAnimationFrame(() => document.getElementById('recognition')?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash, key, arrived])
  return null
}

export default function ParentHome() {
  const { t } = useTranslation()
  const awardName = useAwardName()
  const navigate = useNavigate()
  const location = useLocation()
  const { selectedChild, parentId } = useParentChildren()
  const matchQuery = useParentMatches()
  const developmentQuery = useParentDevelopment()
  // TRAK-133: the same query Next up reads (no extra request).
  const eventsQuery = useParentEvents()
  const consentQuery = useChildrenAwaitingConsent()
  const rosterConsentQuery = useRosterChildrenAwaitingConsent()
  const loginQuery = useChildLogins()
  // Children waiting on this guardian: with an account, and rostered ones who
  // have none yet (TRAK-11 phase 4; first names only).
  const waitingNames = [...(consentQuery.data ?? []).map(child => child.full_name),
    ...(rosterConsentQuery.data ?? []).map(child => child.first_name)]
  const matches = matchQuery.data ?? []
  const development = developmentQuery.data
  const award = development?.awards[0]
  const details = development?.details
  // TRAK-402: an evaluation's card says how the objectives went; a failed read leaves the card as it was.
  // TRAK-437: the position the coach set for this child, nothing if none; never the sign-up value.
  const position = useMySeason(selectedChild?.id, !!selectedChild).data?.position
  const progressLines = useProgressLines(development?.assessments.slice(0, 5) ?? [], selectedChild?.id)
  const hasError = matchQuery.isError || developmentQuery.isError
  const loading = matchQuery.isPending || developmentQuery.isPending
  // TRAK-441 slice 2.6 (Imad, 13 Nov), behind family_look: the coach's Home, as the player's.
  const look = useFamilyLook()
  const bell = <ParentAlertsBell />
  const header = <HomeHeader calendarTo="/parent/matches" mark={<PersonMark />} center={<ParentChildSwitcher />} right={bell} />
  const week = selectedChild && <LoadedWeekStrip key={selectedChild.id} loadKey={selectedChild.id} absentFor={selectedChild.id} picker={look}
    renderSheet={(event, trigger) => <EventSheet event={event} role="parent" trigger={trigger}>
      <CantMakeIt key={selectedChild.id} event={event} child={selectedChild} />
    </EventSheet>}
    renderPrimary={event => <CantMakeItButton key={selectedChild.id} event={event} child={selectedChild} />}
    load={(from, to) => supabase.rpc('child_events', { p_child: selectedChild.id })
      .gte('event_date', from).lte('event_date', to).order('event_date', { ascending: true })} />
  const calendarPrompt = <CalendarHomePrompt hasEvents={(eventsQuery.data?.length ?? 0) > 0} />
  const season = selectedChild && <FamilySeasonCard key={selectedChild.id} child={selectedChild} />
  // TRAK-855: a sentence-case heading over a white card, as Latest report (it was small capitals, a dark edge on a laptop).
  const recognition = award && <section id="recognition" className="mt-5 grid gap-2" aria-labelledby="recognition-heading">
    <h2 id="recognition-heading" className={familyH2}>{t('family:recognition')}</h2>
    <div className={CARD}>
      <p className="text-caption text-foreground">{awardName(award.award_type)}</p>
      {award.awarded_for && <p className="text-note text-muted-foreground mt-2">{award.awarded_for}</p>}
      {award.note && <p className="text-caption text-foreground mt-2 italic">&ldquo;{award.note}&rdquo;</p>}
      <p className="text-note text-muted-foreground mt-2">{formatParentDate(award.created_at)}</p>
    </div>
    <OpenAtRecognition />
  </section>

  return (
    <MobileShell width={look ? 'wide' : 'page'}>
      <div className="pt-3 pb-4">
        {/* TRAK-163: calendar, the child (switcher), the bell (TRAK-74: alerts are a bell, not a tab). TRAK-441: on a
            laptop the bell is in the top bar and the child switcher in the side menu. */}
        {look ? <FrameActions fallback={header}>{bell}</FrameActions> : header}
        <Arriving outline={look ? <ParentHomeOutline /> : <ParentLoading />}>
        {consentQuery.isError || rosterConsentQuery.isError ? (
          <ParentLoadError message={t('family:approvalsFailed')} onRetry={() => { void consentQuery.refetch(); void rosterConsentQuery.refetch() }} />
        ) : waitingNames.length > 0 && parentId && (
          // TRAK-182 (Imad, 16 Oct): Arc's consent bar at the bottom, not a banner and a page of its own.
          <ParentConsentBar parentId={parentId} />
        )}
        {/* TRAK-98: approved children who haven't signed up aren't in the family list yet. */}
        <ApprovedAwaitingList />
        {/* TRAK-111: only for a login still to make; a ready one is listed until the child's first sign-in. */}
        {loginQuery.isError ? <ParentLoadError message={t('family:loginsFailed')} onRetry={() => {void loginQuery.refetch()}} />
          : loginQuery.data?.some(login => !login.ready) && <RowButton onClick={()=>navigate('/parent/consent')}
            className="w-full text-left rounded-xl border border-primary/30 bg-primary/10 p-4 mb-4">
            <p className="text-caption text-foreground">{t('family:finishLogin')}</p>
          </RowButton>}
        <ParentFamilyContent>
          {hasError ? <ParentLoadError onRetry={() => { void matchQuery.refetch(); void developmentQuery.refetch() }} />
            : loading ? (look ? <ParentHomeOutline /> : <ParentLoading />) : look ? (
              // TRAK-441 slice 2.6: the week, For you and the season; then Latest report (TRAK-529) and Season so far. No
              // rating (TRAK-435): "Recorded matches" and the swipe cards are gone; the report's page has the rest.
              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 laptop:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] laptop:items-start laptop:gap-6">
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
                  {week}
                  {calendarPrompt}
                  {selectedChild && <ForYou key={selectedChild.id} childId={selectedChild.id} as="parent" childFirst={selectedChild.name.split(' ')[0]} />}
                  {season}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
                  {parentId && selectedChild && <LatestReport key={selectedChild.id} childId={selectedChild.id} readerId={parentId} as="parent" />}
                  {selectedChild && <SeasonSoFar key={selectedChild.id} childId={selectedChild.id} />}
                  {recognition}
                </div>
              </div>
            ) : (
              <>
                {details && <p className="text-note text-muted-foreground text-center -mt-1 pb-4">
                  {[position, details.current_club, details.age_group].filter(Boolean).join(', ')}
                </p>}
                {/* TRAK-163: the selected child's week, Monday to Sunday, under the header. */}
                {week}
                {/* TRAK-133 (J8.10): once there are events, offer the phone calendar. */}
                {calendarPrompt}
                {/* TRAK-399: the Season plan card for the chosen child; nothing when the coach has not shared. */}
                {season}
                {matches.length > 0 && (
                  // TRAK-435: no rating average; a match from Matches has none, so it read "Not rated" for good.
                  <section className="rounded-xl p-5 mb-4 bg-card border border-border" aria-label="Recorded matches summary">
                    <MetadataLabel text="MATCHES" /><p className="text-title font-normal mt-2 text-foreground">{matches.length}</p>
                    <div className="flex gap-5 pt-4 mt-4 border-t border-border">
                      {(['W', 'D', 'L'] as const).map(result => <div key={result} className="text-caption text-foreground">
                        {matches.filter(match => matchResult(match) === result).length} <span className="text-muted-foreground">{result}</span>
                      </div>)}
                    </div>
                  </section>
                )}
                {development && <ParentAssessmentCarousel
                  key={`${selectedChild?.id}:${development.assessments.slice(0, 5).map(row => row.id).join(',')}`}
                  assessments={development.assessments} progressLines={progressLines} />}

                {recognition}
                {/* TRAK-194 (Kostas, 16 Oct): no "Recent matches" here; the Matches tab lists every match. */}
              </>
            )}
        </ParentFamilyContent>
        </Arriving>
      </div>
      <NavBar role="parent" activeTab={location.pathname} onNavigate={navigate} />
    </MobileShell>
  )
}
