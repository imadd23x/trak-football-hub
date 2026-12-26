import { useEffect, type ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { differenceInCalendarWeeks, format, parseISO, startOfWeek } from 'date-fns'
import { useTranslation } from '@/lib/i18n'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useParentEvents, useParentMatches } from '@/hooks/useParentData'
import { firstName, parentMatchHref } from '@/lib/parent-data'
import { isChanged, noteEventsShown, readSeenSequences, timeChangedSinceSeen, type PlayerEvent } from '@/lib/player-events'
import { useSharedRoles } from '@/lib/games/shared-plans'
import { useReviews } from '@/lib/games/reviews'
import { fetchAssessedSessionIds } from '@/lib/parent-assessments'
import { LoadError, MobileShell, NavBar } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { ParentEventsOutline } from '@/components/parent/ParentOutlines'
import { FamilyPageTitle } from '@/components/trak/FamilyPageTitle'
import { fetchOwnAbsences, weekTitle } from '@/components/trak/WeekStrip'
import { ChildSwitcher, ParentFamilyContent } from '@/components/parent/ParentFamily'
import { PreviousMatches } from '@/components/player/PreviousMatches'
import { TrainingHistory } from '@/components/player/TrainingHistory'
import { EVENT_LIST, StatusPill } from '@/components/trak/standard'
import { FamilyEventRow } from '@/components/player/EventRow'
import { CantMakeItButton } from '@/components/parent/CantMakeIt'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-441 slice 4 (spec "Events", Imad 12 Nov), behind family_look: the parent's Events in the coach's look. The
   chosen child's events, grouped by week, in the player's row (TRAK-989; they were day tiles), each saying what changed
   (Cancelled, Time changed, Can't make it sent) or, on a match, the child's place, with Can't make it on the right. Never the job or the coach's note (TRAK-319). Under them, kept from
   today's page so nothing a parent reads now goes: the played matches and the training history. */

const ROLES = new Set(['starter', 'bench', 'not_selected'])

export function FamilyEvents() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const wide = useSideMenuScreen()
  const { parentId, selectedChild } = useParentChildren()
  const events = useParentEvents()
  const matches = useParentMatches()
  // A failed read of these only leaves the badges off.
  const reviews = useReviews(selectedChild?.id)
  const roles = useSharedRoles(selectedChild?.id)
  const list = events.data ?? []
  const ids = list.map(event => event.id)
  // Keyed under Can't make it's ['parent', 'absence', child], so a report or an undo refreshes it.
  const absences = useQuery({
    queryKey: ['parent', 'absence', selectedChild?.id, 'events', ids.join(',')],
    queryFn: ({ signal }) => fetchOwnAbsences(selectedChild!.id, ids, signal),
    enabled: !!selectedChild && ids.length > 0,
  })
  // What changed is read before this render's events are recorded as shown (TRAK-134).
  const seen = parentId ? readSeenSequences(parentId) : {}
  useEffect(() => { if (parentId && events.data) noteEventsShown(parentId, events.data) }, [parentId, events.data])

  const weeks: { monday: string; events: PlayerEvent[] }[] = []
  for (const event of list) {
    const monday = format(startOfWeek(parseISO(event.date), { weekStartsOn: 1 }), 'yyyy-MM-dd')
    if (weeks.at(-1)?.monday === monday) weeks.at(-1)!.events.push(event)
    else weeks.push({ monday, events: [event] })
  }

  const badge = (event: PlayerEvent): ReactNode => {
    const role = roles.data?.get(event.id)
    if (parentId && timeChangedSinceSeen(parentId, event)) return <StatusPill tone="watch" size="sm">{t('common:timeChanged')}</StatusPill>
    if (isChanged(event, seen)) return <StatusPill tone="watch" size="sm">{t('common:changed')}</StatusPill>
    if (absences.data?.has(event.id)) return <StatusPill tone="fact" size="sm">{t('common:cantMakeItSent')}</StatusPill>
    if (role && ROLES.has(role) && selectedChild) return <StatusPill tone={role === 'starter' ? 'good' : 'fact'} size="sm">
      {t(`common:child_${role as 'starter'}`, { name: firstName(selectedChild) })}</StatusPill>
    return null
  }
  return (
    <MobileShell width="wide">
      <div className="pt-3 pb-4">
        <FamilyPageTitle title={t('nav:events')} />
        {/* On a laptop the child is chosen in the side menu, where the coach chooses a squad. */}
        {!wide && <div className="mb-5"><ChildSwitcher /></div>}
        <Arriving outline={<ParentEventsOutline />}><ParentFamilyContent>
          {events.isError || matches.isError
            ? <LoadError retrying={events.isFetching || matches.isFetching} onRetry={() => { void events.refetch(); void matches.refetch() }} />
            : events.isPending || matches.isPending ? <ParentEventsOutline />
            : <div className="arc grid grid-cols-[minmax(0,1fr)] gap-6 laptop:grid-cols-2 laptop:items-start laptop:gap-8 [&>section]:mt-0">
              {weeks.map(week => <section key={week.monday} aria-labelledby={`week-${week.monday}`}>
                <h2 id={`week-${week.monday}`} className={`mb-2 ${SECTION_LABEL}`}>
                  {weekTitle(differenceInCalendarWeeks(parseISO(week.monday), new Date(), { weekStartsOn: 1 }), week.monday)}</h2>
                <ul className={EVENT_LIST}>{week.events.map(event => <li key={event.id}>
                  <FamilyEventRow event={event} open={props => <Link to={`/parent/event/${event.id}`} {...props} />} status={badge(event)}
                    // Asked once the answers are in, so a child already reported away is never offered it again.
                    action={selectedChild && absences.data && <CantMakeItButton event={{ ...event, absent: absences.data.has(event.id) }}
                      child={{ id: selectedChild.id, name: firstName(selectedChild) }} />} />
                </li>)}</ul>
              </section>)}
              {!weeks.length && <EmptyState className="arc" icon={<CalendarDays size={24} strokeWidth={1.5} />} title={t('coachSquad:noUpcoming')} />}
              {selectedChild && parentId && <PreviousMatches matches={matches.data} reviewed={reviews.data?.bySession} readerId={parentId} childId={selectedChild.id}
                open={(match, eventId) => ({ to: eventId ? `/parent/event/${eventId}` : parentMatchHref(match), state: { matchId: match.id, childId: selectedChild.id } })} />}
              {/* J6 (TRAK-77): the training the coach logged for this child. */}
              {selectedChild && <TrainingHistory key={selectedChild.id} playerUserId={selectedChild.id}
                assessmentHref={sessionId => `/parent/session/${encodeURIComponent(sessionId)}/assessment`}
                assessedSessions={(sessionIds, signal) => fetchAssessedSessionIds(selectedChild.id, sessionIds, signal)}
                waitingText={t('consent:trainingAfterApproval')} />}
            </div>}
        </ParentFamilyContent></Arriving>
      </div>
      <NavBar role="parent" activeTab={pathname} onNavigate={navigate} />
    </MobileShell>
  )
}
