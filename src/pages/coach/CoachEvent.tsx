import { Navigate, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Clock, MapPin, Users } from 'lucide-react'
import { TOP_BAR as RAIL_TOP_BAR } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useFeatureState } from '@/components/trak/parked'
import { isCancelled, type EventRow } from '@/lib/coach-events'
import { venueName } from '@/lib/venue-link'
import { gameWhen } from '@/components/coach/games/useGames'
import { EventLogistics } from '@/components/coach/EventLogistics'
import { EventTodoSlot } from '@/components/coach/EventTodo'
import { NEXT_STEP_SMALL } from '@/components/coach/next-step'
import { useDraftActions } from '@/components/coach/useDraftActions'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { LoadError, ONE_COLUMN } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { EventPageOutline } from '@/components/coach/EventOutlines'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { PageHeader } from '@/components/arc/blocks/page-header/page-header'
import { useTranslation } from '@/lib/i18n'
import { shownTitle } from '@/lib/event-title'

/* TRAK-689 (Imad, 2 Dec): an event's own page, for an event that is neither a match nor a training (a team photo, a
   meeting), which had only the 4-step form. The header a match's page has, with no tabs: the page is its Logistics.
   Every link to an event's details comes here (eventPagePath); a match or a training goes on to its own page in
   Matches or Training, and stays here only where that tab is switched off. */

const metaIcon = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const

export default function CoachEvent() {
  const { eventId } = useParams()
  const { user } = useAuth()
  const { t } = useTranslation()
  const event = useQuery({
    queryKey: ['coach', user?.id, 'event', eventId], enabled: !!user && !!eventId,
    queryFn: async (): Promise<EventRow | null> => {
      const { data, error } = await supabase.from('coach_calendar_events').select('*').eq('id', eventId!).eq('coach_user_id', user!.id).maybeSingle()
      // An address that isn't a real id (a typo, a link cut short): the database refuses it as malformed (22P02). That's
      // not there, not a lost connection (TRAK-911).
      if (error?.code === '22P02') return null
      if (error) throw error
      return data
    },
  })
  const { search } = useLocation()
  const games = useFeatureState('games')
  const training = useFeatureState('training')
  // Its own page, once the academy's switches have answered (never this page first, then a jump).
  const kind = event.data?.event_type
  const own = kind === 'match' ? { path: '/coach/matches', ...games } : kind === 'training' ? { path: '/coach/training', ...training } : null
  const loading = event.isPending || (!!own && !own.known)
  const trail = !event.isPending && <CoachTrail className="mt-5" current={event.data?.title ?? t('coachSchedule:event')} />
  return (
    <div className="min-h-screen bg-ground pb-24">
      {/* TRAK-865: an event's page is the 720 px column on a laptop, as a match's and a training's. */}
      <div className={ONE_COLUMN}>
        {event.error ? <>{trail}<div className="pt-6"><LoadError what={t('coachSchedule:thisEventWhat')} onRetry={() => void event.refetch()} retrying={event.isFetching} /></div></>
          : !loading && !event.data ? <>{trail}<p className="pt-10 text-body text-ink-2">{t('coachSchedule:notInEvents')}</p></>
          : own?.on && event.data ? <Navigate replace to={`${own.path}/${event.data.id}${search}`} />
          : <Arriving waiting={loading} outline={<EventPageOutline label={t('coachSchedule:loadingEvent')} kind="other" />}>
            {!loading && event.data && <EventPage key={event.data.id} row={event.data} />}</Arriving>}
      </div>
    </div>
  )
}

function EventPage({ row }: { row: EventRow }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const wide = useSideMenuScreen()
  const draft = useDraftActions(row, '/coach/schedule')
  const { day, time, academy } = gameWhen(row)
  return (
    <PageHeader className="[--ph-bleed:1.25rem] tablet:[--ph-bleed:2rem]" top={wide ? `${RAIL_TOP_BAR}px` : '0px'} actionsAt={wide ? 'title' : 'bar'}
      title={shownTitle(row)} crumbs={<CoachTrail current={shownTitle(row)} />}
      status={isCancelled(row) ? <StatusPill tone="risk" on="page">{t('coachHome:noteCancelled')}</StatusPill>
        : <StatusPill tone={row.published ? 'done' : 'fact'} on="page">{row.published ? t('coachHome:notePublished') : t('coachHome:stateDraft')}</StatusPill>}
      details={<>
        <span><CalendarDays {...metaIcon} /><strong>{day}</strong></span>
        {time && <span><Clock {...metaIcon} />{time}{academy && `, ${academy}`}</span>}
        {venueName(row.venue) && <span><MapPin {...metaIcon} /><strong>{venueName(row.venue)}</strong></span>}
        {row.squad && <span><Users {...metaIcon} />{row.squad}</span>}
      </>}
      primary={draft.publish} menu={draft.remove ? [draft.remove] : undefined}>
      {/* TRAK-709: the Events card's Add to To-do (TRAK-623), here too. Only an "Other" event asks for the coach's to-dos;
          the row is empty, so hidden, once the event is cancelled or over. */}
      {row.event_type === 'other' && <div className="flex pt-4 empty:hidden"><EventTodoSlot row={row} coachId={user?.id} variant="secondary" size={NEXT_STEP_SMALL} /></div>}
      <EventLogistics row={row} />
    </PageHeader>
  )
}
