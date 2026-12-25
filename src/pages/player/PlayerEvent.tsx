import { useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { MobileShell, NavBar, LoadError } from '@/components/trak'
import { useOpenedEvent, useReportsOwnAbsence, type EventKind, type PlayerEvent as Event } from '@/lib/player-events'
import { EventDetails } from '@/components/player/EventDetails'
import { CantMakeIt } from '@/components/parent/CantMakeIt'
import { SharedGamePlan } from '@/components/player/SharedGamePlan'
import { SharedGameReview } from '@/components/player/SharedGameReview'
import { useEventBack } from '@/lib/event-back'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { FamilyMatch, FamilyMatchOutline } from '@/components/player/FamilyMatch'
import { Arriving } from '@/components/trak/Outline'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { eventTimeZone, useMyTasks, useSeenOnOpen } from '@/lib/tasks'
import { UpdatedBadge } from '@/components/trak/UpdatedBadge'
import { TrainingPlan } from '@/components/player/TrainingPlan'
import { TextButton } from '@/components/trak/standard'

/** TRAK-645: the bottom menu marks the event's own tab; an "Other" event has none, so Home. */
const TAB: Record<EventKind, string> = {
  training: '/player/trainings', match: '/player/matches', tournament: '/player/matches', other: '/player/home',
}

/**
 * The event page (TRAK-130, J8.7): every detail of one of the squad's events.
 * Opening it clears "Changed". The database decides whether the player may
 * read it (their squad, published, consent active); anything else reads as
 * not available, and a failed read offers a retry.
 */
export default function PlayerEvent() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const look = useFamilyLook()
  const { t } = useTranslation()
  const { current, retry } = useOpenedEvent(user?.id, id)
  const forThemselves = useReportsOwnAbsence(user?.id)
  // TRAK-990: what it is before it's in, from the Matches tab's list if that was read.
  const listed = useQueryClient().getQueryData<Event[]>(['player', user?.id, 'upcoming'])?.find(event => event.id === id)
  // TRAK-649: opened with no screen before it, Back goes to the event's own tab, the one the bottom menu marks.
  const tab = TAB[current?.event?.kind ?? listed?.kind ?? 'match']
  const backTo = useEventBack(tab)
  // TRAK-580: opening it records that they saw the coach's latest change. TRAK-671: on this visit the page says
  // "Updated 12 Nov", the day the coach changed it on the academy's clock (a cancellation says so itself).
  const sawChange = useSeenOnOpen(current?.event ? id : undefined)
  const zone = eventTimeZone(useMyTasks().data, id)
  const updatedAt = current?.event?.status === 'scheduled' ? current.event.updatedAt : null
  const updated = sawChange && updatedAt ? <UpdatedBadge at={updatedAt} timeZone={zone} /> : null
  const changes = current?.changes ?? []
  const back = (
    <TextButton onClick={backTo.go}
      className="flex items-center gap-1 text-meta text-ink-2">
      <ChevronLeft size={16} /> {backTo.label}
    </TextButton>
  )

  const outline = look ? <FamilyMatchOutline kind={listed?.kind} as="player" back={backTo} /> : <LoadingSkeleton label={t('family:evLoading')} lines={4} />
  let body: JSX.Element
  if (!current) {
    body = outline
  } else if (current.failed) {
    body = <LoadError what={t('family:evThisWhat')} onRetry={retry} />
  } else if (!current.event) {
    body = <p className="text-meta text-ink-2">{t('family:evGone')}</p>
  } else {
    body = <>
      <EventDetails event={current.event} changes={changes} updated={updated} />
      <TrainingPlan event={current.event} />
      {/* TRAK-289: once the coach publishes, After the game, with the coach's note to them. */}
      {user && <SharedGameReview event={current.event} childId={user.id} childName="" as="player" />}
      {/* TRAK-286: the coach's game plan, once shared: the goals, their job and the note to them. */}
      {user && <SharedGamePlan event={current.event} childId={user.id} childName="" as="player" />}
      {forThemselves && user && <CantMakeIt event={current.event} child={{ id: user.id, name: 'you' }} self />}
    </>
  }

  // TRAK-441 slices 3.3 and 7, behind family_look: the coach's page header; a match's has tabs, any other event's is Logistics.
  const inLook = look && user && current?.event ? current.event : null
  return (
    <MobileShell width={look ? 'wide' : 'page'}>
      <div className={look ? 'pb-28' : 'pt-12 pb-28 space-y-5'}>
        {!look && back}
        <Arriving key={id} waiting={!current} outline={outline}>
          {inLook ? <FamilyMatch event={inLook} changes={changes} updated={updated} child={{ id: user!.id, name: '' }} as="player" back={backTo} under={tab}
            cantMakeIt={forThemselves && <CantMakeIt event={inLook} child={{ id: user!.id, name: 'you' }} self />}>
            <TrainingPlan event={inLook} />
          </FamilyMatch>
            // The look's page and its outline have their own way back; an event that couldn't be read or isn't there has none.
            : look && current ? <div className="grid gap-5 pt-3">{back}{body}</div>
              : <div className={look ? undefined : 'space-y-5'}>{body}</div>}
        </Arriving>
      </div>
      <NavBar role="player" activeTab={tab} onNavigate={navigate} />
    </MobileShell>
  )
}
