import { cloneElement } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { CalendarDays, ChevronRight } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { LoadedWeekStrip, fetchOwnAbsences, type StripEvent } from '@/components/trak/WeekStrip'
import { UpdatedBadge, updatedWords } from '@/components/trak/UpdatedBadge'
import { Section } from '@/components/player/Section'
import { DetailOverList, FROM_LIST } from '@/components/player/DetailOverList'
import { EventDetails } from '@/components/player/EventDetails'
import { TrainingPlan } from '@/components/player/TrainingPlan'
import { CantMakeIt } from '@/components/parent/CantMakeIt'
import { changedEventZones, eventTimeZone, useMyTasks, useSeenOnOpen } from '@/lib/tasks'
import { usePlansReady, usePlayerPlan } from '@/lib/player-plans'
import { eventHeading, useOpenedEvent, useReportsOwnAbsence, useUpcomingEvents, type PlayerEvent } from '@/lib/player-events'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { EventRow } from '@/components/player/EventRow'
import { EventFacts, EventHero, MatchPlanLook } from '@/components/player/EventPopUpLook'
import { WeekDayRows } from '@/components/player/HomeLook'
import { useOwnSlots, useSharedRoles } from '@/lib/games/shared-plans'

/* TRAK-699 (Player frame 5/14, index TRAK-690; Imad, 2 Dec): Events in the player frame, from schedule.js
   (schedulePage, monthGrid): one column. TRAK-740 (Kostas, 4 Dec): two parts, not three. This week stays on Home only:
   with Coming up and the month it showed the same events three times. Coming up is the next 5 events from today, cancelled ones left out, a changed one marked
   Updated. Month is today's calendar (TRAK-171): Monday first, today marked, a dot per event in its day and the chosen
   day's events under it, a cancelled one struck through. Every event opens /player/events/<id>, its pop-up over the
   list (TRAK-704, EventPopUp). Structure only (R1). Switch off: this route opens Home; Trainings, Matches, the calendar
   and /player/event/<id> stay.
   TRAK-728 (Player look 5/15, index TRAK-723): Coming up reads like a fixture list, day by day,
   each event an EventRow with the player's answer on it; the month has the key under it (Training, Match, Other,
   Cancelled); "In your calendar" is one row at the foot, opening the calendar in Settings (it left Profile, TRAK-753).
   One column at every size (TRAK-752).
   TRAK-763 (Imad, 5 Dec; reverses TRAK-740 in the look): the week picker moves here from Home, at
   the top (This week, its dates and arrows, the seven days with their dots and key, the chosen day's events as rows with
   the player's answer; today chosen on opening). Coming up follows, from tomorrow on, so today's events show once. No
   month. "In your calendar" stays at the foot. TRAK-856: the look has no switch any more; a cancelled event keeps
   TRAK-704's pop-up. */

const LIST = '/player/events'
const eventPath = (event: { id: string }) => `${LIST}/${encodeURIComponent(event.id)}`
const iso = (date: Date) => format(date, 'yyyy-MM-dd')
const card = 'rounded-2xl border border-line bg-surface'

/** Coming up: the next 5 from today (the read is soonest first), cancelled ones left out. */
const comingUp = (events: PlayerEvent[]) => events.filter(event => event.status !== 'cancelled').slice(0, 5)
/** TRAK-763: in the look, today's events are in the week picker above, so Coming up starts tomorrow. */
const comingUpLook = (events: PlayerEvent[], today: string) => comingUp(events.filter(event => event.date > today))

/** TRAK-728: Coming up in the look. The same five events, under a heading per day, each with the player's answer. */
function ComingUpLook({ childId, changed }: { childId: string; changed: ReadonlyMap<string, string> }) {
  const { t } = useTranslation()
  const self = useReportsOwnAbsence(childId)
  const read = useUpcomingEvents(childId)
  const today = iso(new Date())
  const shown = comingUpLook(read.data ?? [], today)
  const ids = shown.map(event => event.id)
  // Keyed under Can't make it's ['parent', 'absence', child], so a report or an Undo refreshes the rows.
  const absences = useQuery({
    queryKey: ['parent', 'absence', childId, 'coming-up', ids.join(',')],
    queryFn: ({ signal }) => fetchOwnAbsences(childId, ids, signal),
    enabled: ids.length > 0,
  })
  // A failed read of these only leaves the place off a match's row.
  const roles = useSharedRoles(childId)
  const slots = useOwnSlots(childId)
  const dayWords = (date: string) => date === today ? t('coachHome:today') : format(parseISO(date), 'EEE d MMM', { locale: dateLocale() })
  return <Section label={t('common:comingUp')} read={read} what={t('common:yourEvents')}
    empty={t('common:nothingPlannedYet')} isEmpty={events => !comingUpLook(events, today).length}>
    {() => {
      const days = [...new Set(shown.map(event => event.date))]
      return <div className="grid gap-5">
        {days.map(date => <section key={date} aria-label={dayWords(date)} className="grid gap-2">
          <h3 className="m-0 text-caption font-medium text-ink-2">{dayWords(date)}</h3>
          {shown.filter(event => event.date === date).map(event => <EventRow key={event.id} event={event} to={eventPath(event)}
            childId={childId} self={self} role={roles.data?.get(event.id)} slot={slots.data?.get(event.id)}
            // Not known until the read answers; a failed read shows no answer rather than a wrong one.
            absence={absences.data ? (absences.data.has(event.id) ? absences.data.get(event.id) ?? '' : null) : undefined}
            updated={changed.has(event.id) ? updatedWords(event.updatedAt, changed.get(event.id)) : undefined} />)}
        </section>)}
      </div>
    }}
  </Section>
}

/** TRAK-763: the week picker, as Home had it (TRAK-736): the chosen day's events as rows with the player's answer.
 *  An event opens its pop-up over Events. */
function ThisWeekLook({ childId, changed, open }: { childId: string; changed: ReadonlyMap<string, string>; open: (event: StripEvent) => void }) {
  const planned = usePlansReady().data?.events
  return <LoadedWeekStrip key={childId} loadKey={childId} absentFor={childId} picker changed={changed} planned={planned}
    renderSheet={(event, trigger) => cloneElement(trigger, { onClick: () => open(event) })}
    renderDay={events => <WeekDayRows childId={childId} events={events} changed={changed} />}
    load={(from, to) => supabase.rpc('child_events', { p_child: childId })
      .gte('event_date', from).lte('event_date', to).order('event_date', { ascending: true })} />
}

/** TRAK-728: one row at the foot, opening the calendar setting. */
function InYourCalendar() {
  const { t } = useTranslation()
  return <Link to="/player/profile/calendar" className={`${card} flex min-h-[52px] items-center gap-3 px-5 py-3 text-body text-ink hover:bg-raised focus-visible:bg-raised`}>
    <CalendarDays size={18} aria-hidden="true" className="flex-none text-ink-3" />
    <span className="flex-1">{t('common:inYourCalendar')}</span>
    <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
  </Link>
}

/** A training's plan, or its empty line before the coach shares one (R7). */
function PlanPart({ event }: { event: PlayerEvent }) {
  const { t } = useTranslation()
  return <Section read={usePlayerPlan(event.id)} what={t('common:theTrainingPlan')} empty={t('common:noTrainingPlanYet')}>
    {() => <TrainingPlan event={event} />}
  </Section>
}

/** TRAK-704 (slice 6): one event over the list. Its facts; a training's plan, or a match's game plan with the player's
 *  role first, then what the team will try; Can't make it at the foot for a player who reports their own absence
 *  (TRAK-183). A cancelled event says so with the coach's reason, and has no plan and no answer. Opening it records that
 *  the player saw the coach's change (TRAK-580). A played match's evaluation is Matches' (slice 9). */
function EventPopUp({ opened, userId }: { opened: ReturnType<typeof useOpenedEvent>; userId: string }) {
  const { t } = useTranslation()
  const forThemselves = useReportsOwnAbsence(userId)
  const { current, retry } = opened
  const event = current?.event
  const sawChange = useSeenOnOpen(event?.id)
  const zone = eventTimeZone(useMyTasks().data, event?.id)
  if (!current) return <Skeleton loading lines={4} label={t('common:loading')}>{null}</Skeleton>
  if (current.failed) return <LoadError what={t('common:thisEvent')} onRetry={retry} />
  if (!event) return <p className="m-0 pb-6 text-body text-ink-2">{t('common:eventGone')}</p>
  const on = event.status !== 'cancelled'
  const updated = sawChange && on && event.updatedAt ? <UpdatedBadge at={event.updatedAt} timeZone={zone} /> : null
  // TRAK-729: the look's pop-up, for an event that's on. A cancelled one keeps TRAK-704's.
  if (on) return <div className="grid gap-6 pb-6">
    <EventHero event={event} childId={userId} updated={updated} />
    <EventFacts event={event} changes={current.changes} />
    {event.kind === 'training' && <PlanPart event={event} />}
    {(event.kind === 'match' || event.kind === 'tournament') && <MatchPlanLook event={event} childId={userId} />}
    {forThemselves && <CantMakeIt event={event} child={{ id: userId, name: 'you' }} self full />}
  </div>
  return <div className="grid gap-6 pb-6">
    <EventDetails event={event} changes={current.changes} updated={updated} heading={false} />
    {forThemselves && <CantMakeIt event={event} child={{ id: userId, name: 'you' }} self />}
  </div>
}

export default function PlayerFrameEvents() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id } = useParams()
  const navigate = useNavigate()
  // TRAK-580: Coming up's "Updated", as on Home.
  const changed = changedEventZones(useMyTasks().data)
  const opened = useOpenedEvent(user?.id, id)
  if (!user) return null
  const open = (event: { id: string }) => navigate(eventPath(event), { state: FROM_LIST })
  const shown = opened.current?.event
  return <MobileShell>
    {/* TRAK-763: the week picker's card starts below the top bar, as Home's first part does. */}
    <div className="grid gap-6 pb-4 laptop:gap-8 laptop:pt-6">
      <ThisWeekLook childId={user.id} changed={changed} open={open} />
      <ComingUpLook childId={user.id} changed={changed} />
      <InYourCalendar />
    </div>
    <DetailOverList list={LIST} title={shown ? eventHeading(shown) : t('nav:events')}>
      <EventPopUp opened={opened} userId={user.id} />
    </DetailOverList>
  </MobileShell>
}
