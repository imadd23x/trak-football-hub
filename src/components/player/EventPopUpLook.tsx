import { StatusPill } from '@/components/trak/standard/StatusPill'
import type { ReactNode } from 'react'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { Clock, Lock, MapPin, NotebookText, Shirt, Timer } from 'lucide-react'
import { KitAnnouncement } from '@/components/trak/kits/KitAnnouncement'
import { GamePlanSection } from '@/components/player/GamePlanSection'
import { LineUpCard } from '@/components/player/LineUpCard'
import { YouPill, placeWords } from '@/components/player/EventRow'
import { planBadge, useSharedPlan } from '@/lib/games/shared-plans'
import { useMarkOpened, useScrollTo } from '@/lib/games/news'
import type { LineUp } from '@/lib/games/share'
import { eventHeading, meetText, type PlayerEvent } from '@/lib/player-events'
import { venueParts } from '@/lib/venue-link'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { shownJob } from '@/lib/games/job-words'
import { LoadAlert } from '@/components/trak/LoadError'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-729 (Player look 6/15, index TRAK-723): an event's pop-up in the player look, in a player's order: when, am I
   playing, what's my job, who's with me. The top is the event's photo (one per kind, L12), darkened from the look's
   ground (data-event-photo in index.css), with its kind, home or away, the day and how far off it is, the start in kit
   lettering, and for a match "vs"/"at" the opponent and the player's place in the "you" colour. Then the facts (Meet,
   Ends, Kit, Where, Notes: a row only where the event has it). A match: Your job with the coach's note (a lock: only
   the player sees it), the line-up with the player's own place in "you", Team instructions. A player left out sees what
   TRAK-704 shows him, with no pitch. A training: its plan, as TRAK-704 built it. The foot is Can't make it, full
   width (PlayerFrameEvents). A cancelled event keeps TRAK-704's pop-up. One column at every size (TRAK-752). */

const PHOTO: Record<PlayerEvent['kind'], string> = { match: 'stadium', tournament: 'stadium', training: 'training-ground', other: 'dressing-room' }

/** The player's own starting place in a shared line-up, for "You're starting, forward". */
export function ownSlot(lineUp: LineUp | null | undefined) {
  if (!lineUp?.formation) return undefined
  for (const [slot, player] of lineUp.starters) if (player.you) return { formation: lineUp.formation, slot }
  return undefined
}

/** "Sun 6 Dec, in 4 days": the day, and how far off it is from today on this phone's clock. */
function useWhen(date: string) {
  const { t } = useTranslation()
  const day = format(parseISO(date), 'EEE d MMM', { locale: dateLocale() })
  const away = differenceInCalendarDays(parseISO(date), new Date())
  const when = away === 0 ? t('coachHome:today') : away === 1 ? t('common:tomorrow') : away > 1 ? t('common:inDays', { count: away }) : null
  return when ? t('common:dayWhen', { day, when: when.toLocaleLowerCase() }) : day
}

type HeroProps = { event: PlayerEvent; updated?: ReactNode; label?: string; when?: string; start?: string; children?: ReactNode }

/** The top: the event's photo with its kind, its day and start, and for a match the opponent and your place.
 *  TRAK-736: Home's lead passes its own `label`, `when` ("In 4 days") and `start` ("Sun 16:00"), and its buttons. */
export function EventHero({ childId, updated, ...hero }: HeroProps & { childId: string }) {
  const { t } = useTranslation()
  const plan = useSharedPlan(hero.event, childId, true)
  const planUpdated = plan.data && planBadge(plan.data.plan.updated, hero.event) === 'updated'
  return <EventHeroLook {...hero} role={plan.data?.plan.role} slot={ownSlot(plan.data?.lineUp)}
    updated={updated ?? (planUpdated && <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>)} />
}

/** A button on the photo: Game plan. */
export const HERO_PILL = 'inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-6 text-body font-medium text-surface'

/** The top as it is drawn, from what it is given: the welcome's preview shows an invented match in it (TRAK-1050). */
export function EventHeroLook({ event, role, slot, updated, label, when: whenWords, start, children }: HeroProps & {
  role?: string; slot?: { formation: string; slot: number }
}) {
  const { t } = useTranslation()
  const when = useWhen(event.date)
  const match = event.kind === 'match' || event.kind === 'tournament'
  const versus = match && event.opponent
    ? event.homeAway === 'away' ? t('common:atOpponent', { opponent: event.opponent }) : t('coachSchedule:vsOpponent', { opponent: event.opponent })
    : null
  // A training names its place under the time; any other event, its title (the pop-up's own title is the heading).
  const line = versus ?? (event.kind === 'training' ? venueParts(event.venue ?? '')?.text || eventHeading(event) : eventHeading(event))
  const place = match ? placeWords(role, slot) : null
  const photo = PHOTO[event.kind]
  return <section aria-label={label ?? t('common:eventTop')} data-event-photo
    className="relative isolate flex min-h-[248px] flex-col justify-between overflow-hidden rounded-2xl p-5 laptop:min-h-[288px] laptop:p-6">
    <img src={`/events/${photo}.jpg`} srcSet={`/events/${photo}-phone.jpg 720w, /events/${photo}.jpg 1280w`}
      sizes="(min-width: 1024px) 42rem, 100vw" alt="" aria-hidden="true" className="absolute inset-0 -z-10 size-full object-cover" />
    {/* TRAK-955 (avoid list): no kind chip with a dot on the photo; the updated and home/away tags stay top right. */}
    <div className="relative z-10 flex flex-wrap items-start justify-end gap-2">
      <span className="flex flex-wrap items-center gap-2">
        {updated}
        {match && event.homeAway && <StatusPill tone="fact" size="sm">{t(`coachSchedule:${event.homeAway}`)}</StatusPill>}
      </span>
    </div>
    <div className="relative z-10 grid justify-items-start gap-1">
      <p className="m-0 text-caption text-ink-2">{whenWords ?? when}</p>
      <p className="m-0 font-kit kit-hero leading-[0.9] text-ink">{start ?? event.time ?? '–'}</p>
      <p className="m-0 text-card font-medium text-ink">{line}</p>
      {place && <p className="m-0 mt-2"><YouPill role={role}>{place}</YouPill></p>}
      {children && <div className="arc mt-3 flex w-full flex-wrap items-center gap-2">{children}</div>}
    </div>
  </section>
}

/** The facts, one row each, only where the event has them. The kit's picture and the way to the ground stay as
 *  TRAK-704 had them. */
export function EventFacts({ event, changes }: { event: PlayerEvent; changes: string[] }) {
  const { t } = useTranslation()
  const place = event.venue ? venueParts(event.venue) : null
  const rows: [ReactNode, string, string][] = [
    ...(event.meetTime ? [[<Clock key="i" size={16} />, t('coachSchedule:meet'), meetText(event, event.meetTime)] as [ReactNode, string, string]] : []),
    ...(event.time && event.endTime ? [[<Timer key="i" size={16} />, t('common:ends'), event.endTime] as [ReactNode, string, string]] : []),
    ...(event.kit && !event.kitSnapshot ? [[<Shirt key="i" size={16} />, t('coachSchedule:kit'), event.kit] as [ReactNode, string, string]] : []),
    ...(place?.text ? [[<MapPin key="i" size={16} />, t('coachSchedule:where'), place.text] as [ReactNode, string, string]] : []),
    ...(event.familyNote ? [[<NotebookText key="i" size={16} />, t('coachSchedule:notes'), event.familyNote] as [ReactNode, string, string]] : []),
  ]
  return <div className="grid gap-3">
    {changes.length > 0 && <div role="status" aria-label={t('family:evWhatChanged')} className="rounded-2xl border border-primary/40 px-4 py-3">
      <p className="text-meta font-semibold text-primary">{t('family:evChangedSince')}</p>
      <ul className="mt-1 space-y-1">{changes.map(line => <li key={line} className="text-meta text-ink">{line}</li>)}</ul>
    </div>}
    {rows.length > 0 && <ul aria-label={t('common:eventFacts')} className={`m-0 list-none divide-y divide-line p-0 ${CARD_EDGE}`}>
      {rows.map(([icon, label, value]) => <li key={label} className="flex items-start gap-3 px-4 py-3 text-body">
        <span aria-hidden="true" className="mt-0.5 flex-none text-ink-3">{icon}</span>
        <span className="w-16 flex-none text-ink-3">{label}</span>
        <span className="min-w-0 flex-1 whitespace-pre-line text-ink">{value}</span>
      </li>)}
    </ul>}
    {place && <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-md px-1 text-meta text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary">
      <MapPin size={14} aria-hidden="true" />{t('coachSchedule:openInMaps')}
    </a>}
    {event.kitSnapshot && <KitAnnouncement kit={event.kitSnapshot.design} slot={event.kitSnapshot.slot} />}
  </div>
}

type SharedPlan = NonNullable<ReturnType<typeof useSharedPlan>['data']>

/** Your job and the coach's note, with a lock: only the player sees them. Nothing when the coach wrote neither.
 *  TRAK-737: Home shows it on matchday. */
export function YourJob({ plan, coachName }: Pick<SharedPlan, 'plan' | 'coachName'>) {
  const { t } = useTranslation()
  const job = shownJob(plan.player?.job.trim() ?? '')
  const note = plan.player?.note.trim() ?? ''
  if (!job && !note) return null
  return <section aria-labelledby="your-job" className="grid gap-3">
    <h2 id="your-job" className={`m-0 flex items-center gap-2 ${SECTION_LABEL}`}>
      {t('common:yourJob')}
      <Lock size={14} role="img" aria-label={t('coachMatches:onlyYouSee')} className="text-ink-3" />
    </h2>
    <div className={`${CARD} grid gap-4`}>
      {job && <p className="m-0 whitespace-pre-line text-body text-ink">{job}</p>}
      {note && <div className={`grid gap-1 ${job ? 'border-t border-line pt-4' : ''}`}>
        <p className="m-0 text-meta text-ink-3">{coachName ? t('common:coachNamed', { name: coachName }) : t('common:yourCoach')}</p>
        <p className="m-0 whitespace-pre-line text-body text-ink">{note}</p>
      </div>}
    </div>
  </section>
}

/** A match's "before": your job and the coach's note, the line-up, the team's instructions. Left out: TRAK-704's. */
export function MatchPlanLook({ event, childId }: { event: PlayerEvent; childId: string }) {
  const { t } = useTranslation()
  const query = useSharedPlan(event, childId, true)
  useMarkOpened(childId, 'plan', event.id, !!query.data)
  useScrollTo('game-plan', !!query.data)
  if (query.isError) return <LoadAlert title={t('common:couldntLoadPlan')} onRetry={() => void query.refetch()} retrying={query.isFetching} />
  if (!query.data) return null
  const { plan, coachName, lineUp } = query.data
  if (plan.role === 'not_selected') return <div id="game-plan" className="scroll-mt-4">
    <GamePlanSection plan={plan} as="player" coachName={coachName} childName="" jobFirst
      updated={planBadge(plan.updated, event) === 'updated'} />
  </div>
  const goals = plan.player?.goals ?? []
  return <div id="game-plan" className="grid scroll-mt-4 gap-6">
    <YourJob plan={plan} coachName={coachName} />
    {lineUp && <LineUpCard lineUp={lineUp} look />}
    {goals.length > 0 && <section aria-labelledby="team-instructions" className="grid gap-3">
      <h2 id="team-instructions" className={`m-0 ${SECTION_LABEL}`}>{t('common:teamInstructions')}</h2>
      <ul className={`m-0 list-none divide-y divide-line p-0 ${CARD_EDGE}`}>
        {goals.map((goal, i) => <li key={i} className="grid gap-1 px-5 py-4">
          <span className="text-body font-medium text-ink">{shownObjective(goal.title || goal.looksLike)}</span>
          {goal.title && goal.looksLike && <span className="text-caption text-ink-2">{shownObjective(goal.looksLike)}</span>}
        </li>)}
      </ul>
    </section>}
  </div>
}
