import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ChevronRight, Clock, MapPin, Shirt } from 'lucide-react'
import { fetchOwnAbsences } from '@/components/trak/WeekStrip'
import { CantMakeItButton, UndoCantMakeIt, closed } from '@/components/parent/CantMakeIt'
import { EventHero, YourJob, HERO_PILL } from '@/components/player/EventPopUpLook'
import { ScoreTop, YouCard } from '@/components/player/MatchesLook'
import { EventRow, absentWords } from '@/components/player/EventRow'
import { EVENT_LIST } from '@/components/trak/standard/EventRow'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { useTrainingAttendance } from '@/components/player/SeasonSoFar'
import { Section } from '@/components/player/Section'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useOwnSlots, useSharedPlan, useSharedRoles } from '@/lib/games/shared-plans'
import { dayInZone } from '@/lib/evaluation'
import { objectiveSteps, useMySeason } from '@/lib/my-season'
import { localTodayISO } from '@/lib/event-time'
import { matchDay, seasonTotals, usePlayerMatches, type PlayerMatch } from '@/lib/player-matches'
import { meetText, useReportsOwnAbsence, type PlayerEvent } from '@/lib/player-events'
import { shownEventKit, slotKitWord } from '@/lib/kit-templates'
import { venueParts } from '@/lib/venue-link'
import { updatedWords } from '@/components/trak/UpdatedBadge'
import { dateLocale, useTranslation } from '@/lib/i18n'
import type { Progress } from '@/lib/objective-progress'
import { shownObjective } from '@/lib/objective-words'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-736 (Player look 13/15, index TRAK-723): Home in the player look, answering "what's next for me?" first. The
   parts, in this order on phone and laptop (L13): the next match on the stadium photo (else the next event of any kind
   on its own photo; nothing with no event), Today or Tonight's other events as slice 5's rows, This week (the strip,
   its key and the chosen day's rows), the consent and parent invite cards, From Coach (FromCoach.tsx), Working on (the open objectives' paths) and Your season (four counts in kit
   lettering). The face, name and level block leaves Home: the top bar and the card carry them. */

export const eventPath = (event: { id: string }) => `/player/events/${encodeURIComponent(event.id)}`
export const headLink = 'rounded-md text-caption font-medium text-ink-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary'
const match = (event: PlayerEvent) => event.kind === 'match' || event.kind === 'tournament'
/** TRAK-827: moved to my-season, for Home's homework. */
export { useAcademyZone } from '@/lib/my-season'

/** What leads Home: the next match; with none coming, the next event of any kind; with none, nothing. */
export function leadOf(events: PlayerEvent[]) {
  const on = events.filter(event => event.status !== 'cancelled')
  return on.find(match) ?? on[0]
}

/** Slice 5's rows for these events, each with the player's answer, place and Updated. Keyed under Can't make it's
 *  ['parent', 'absence', child], so an answer or an Undo redraws them. */
export function useEventRows(childId: string, events: PlayerEvent[], part: string, changed?: ReadonlyMap<string, string>) {
  const self = useReportsOwnAbsence(childId)
  const ids = events.map(event => event.id)
  const absences = useQuery({
    queryKey: ['parent', 'absence', childId, part, ids.join(',')],
    queryFn: ({ signal }) => fetchOwnAbsences(childId, ids, signal),
    enabled: ids.length > 0,
  })
  const roles = useSharedRoles(childId)
  const slots = useOwnSlots(childId)
  return (event: PlayerEvent) => <EventRow key={event.id} event={event} to={eventPath(event)} childId={childId} self={self}
    role={roles.data?.get(event.id)} slot={slots.data?.get(event.id)}
    absence={absences.data ? (absences.data.has(event.id) ? absences.data.get(event.id) ?? '' : null) : undefined}
    updated={changed?.has(event.id) ? updatedWords(event.updatedAt, changed.get(event.id)) : undefined} />
}

/** The lead: the event's photo, how far off it is on the academy's clock, the day and start in kit lettering, and for
 *  a match the player's place, Game plan once the plan is shared, and Can't make it. TRAK-737: on matchday, Directions
 *  in Can't make it's place (it stays in the event's pop-up). TRAK-1091: Matches shows the same card, with `children`
 *  after the buttons; once the player can't make it, the card says so, with Undo. */
export function HomeLead({ event, childId, zone, matchday, children }: { event: PlayerEvent; childId: string; zone: string; matchday?: boolean; children?: ReactNode }) {
  const { t } = useTranslation()
  const self = useReportsOwnAbsence(childId)
  const plan = useSharedPlan(event, childId, true)
  const absence = useQuery({
    queryKey: ['parent', 'absence', childId, 'lead', event.id],
    queryFn: ({ signal }) => fetchOwnAbsences(childId, [event.id], signal),
    enabled: !matchday,
  })
  const place = event.venue ? venueParts(event.venue) : null
  const away = differenceInCalendarDays(parseISO(event.academy?.date ?? event.date), parseISO(dayInZone(zone, new Date())))
  const far = away <= 0 ? t('coachHome:today') : away === 1 ? t('common:tomorrow') : t('common:inDays', { count: away })
  const when = far.charAt(0).toLocaleUpperCase() + far.slice(1)
  const time = event.time ?? '–'
  const start = away <= 0 ? time : `${format(parseISO(event.date), 'EEE', { locale: dateLocale() })} ${time}`
  const label = matchday ? 'common:matchday' : match(event) ? 'common:nextMatch' : 'common:nextUp'
  return <EventHero event={event} childId={childId} label={t(label)} when={when} start={start}>
    {match(event) && plan.data && <Link to={eventPath(event)}
      className={`${HERO_PILL} hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary`}>
      {t('coachHome:gamePlan')}
    </Link>}
    {matchday ? place && <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink/15 px-5 text-body font-medium text-ink hover:bg-ink/25 focus-visible:ring-2 focus-visible:ring-primary">
      <MapPin size={16} aria-hidden="true" />{t('common:directions')}
    </a>
      : absence.data?.has(event.id) ? !closed(event) && <>
        <StatusPill tone="fact" size="sm">{absentWords(absence.data.get(event.id) ?? null)}</StatusPill>
        {self && <UndoCantMakeIt event={event} child={{ id: childId }} label={t('common:undoAnswer')} />}
      </>
      : self && absence.data && <CantMakeItButton event={event} child={{ id: childId, name: 'you' }} self />}
    {children}
  </EventHero>
}

/** Under matchday's top: the facts, one row each where the match has it (Meet, Kit), then Your job and the coach's
 *  note as the event's pop-up shows them. */
export function MatchdayDetails({ event, childId }: { event: PlayerEvent; childId: string }) {
  const { t } = useTranslation()
  const plan = useSharedPlan(event, childId, true)
  const kit = shownEventKit(event.kit, event.kitSnapshot) ?? (event.kitSnapshot ? slotKitWord(event.kitSnapshot.slot) : null)
  const facts = ([
    [<Clock key="i" size={16} />, t('coachSchedule:meet'), event.meetTime ? meetText(event, event.meetTime) : null],
    [<Shirt key="i" size={16} />, t('coachSchedule:kit'), kit],
  ] as const).filter(([, , value]) => value)
  return <>
    {facts.length > 0 && <ul aria-label={t('common:eventFacts')} className={`m-0 list-none divide-y divide-line p-0 ${CARD_EDGE}`}>
      {facts.map(([icon, label, value]) => <li key={label} className="flex items-start gap-3 px-4 py-3 text-body">
        <span aria-hidden="true" className="mt-0.5 flex-none text-ink-3">{icon}</span>
        <span className="w-16 flex-none text-ink-3">{label}</span>
        <span className="min-w-0 flex-1 whitespace-pre-line text-ink">{value}</span>
      </li>)}
    </ul>}
    {plan.data && plan.data.plan.role !== 'not_selected' && <YourJob plan={plan.data.plan} coachName={plan.data.coachName} />}
  </>
}

/** After a match: its score, and the orange card for a player who played (none for one who didn't). */
export function AfterMatch({ result }: { result: PlayerMatch }) {
  return <>
    <ScoreTop match={result} />
    {result.played && <YouCard match={result} />}
  </>
}

/** After a match, the next one: an event row under From Coach. */
export function NextMatchRow({ childId, event, changed }: { childId: string; event: PlayerEvent; changed?: ReadonlyMap<string, string> }) {
  const { t } = useTranslation()
  const row = useEventRows(childId, [event], 'next', changed)
  return <section aria-labelledby="home-next-match" className="arc grid gap-3">
    <SectionLabel id="home-next-match">{t('common:nextMatch')}</SectionLabel>
    <ul className={EVENT_LIST}><li>{row(event)}</li></ul>
  </section>
}

/** Today's other events: "Tonight" when they all start from 17:00, else "Today". `leave`: the ones shown above it. */
export function TodayEvents({ childId, events, leave, changed }: { childId: string; events: PlayerEvent[]; leave: (string | undefined)[]; changed?: ReadonlyMap<string, string> }) {
  const { t } = useTranslation()
  const today = localTodayISO()
  const shown = events.filter(event => event.date === today && !leave.includes(event.id))
  const row = useEventRows(childId, shown, 'today', changed)
  if (!shown.length) return null
  const tonight = shown.every(event => event.time && event.time >= '17:00')
  return <section aria-labelledby="home-today" className="arc grid gap-3">
    <SectionLabel id="home-today">{t(tonight ? 'common:tonight' : 'coachHome:today')}</SectionLabel>
    <ul className={EVENT_LIST}>{shown.map(event => <li key={event.id}>{row(event)}</li>)}</ul>
  </section>
}

/** This week's chosen day, as rows; "Nothing planned" on an empty day. */
export function WeekDayRows({ childId, events, changed }: { childId: string; events: PlayerEvent[]; changed?: ReadonlyMap<string, string> }) {
  const { t } = useTranslation()
  const row = useEventRows(childId, events, 'week-day', changed)
  return events.length ? <div className="px-4 pb-4 laptop:px-5 laptop:pb-5"><ul className={EVENT_LIST}>{events.map(event => <li key={event.id}>{row(event)}</li>)}</ul></div>
    : <p className="m-0 px-5 pb-5 text-caption text-ink-3">{t('coachHome:nothingPlanned')}</p>
}

/** An open objective, as it is drawn: its name and its path. */
export function ObjectiveLook({ title, now, before }: { title: string; now: Progress | null; before: Progress | null }) {
  return <>
    <span className="flex items-center justify-between gap-3 text-body font-medium text-ink">
      {title}<ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
    </span>
    <ObjectivePath label={title} now={now} before={before} />
  </>
}

/** The open objectives, each as its path; one opens its pop-up in Development › Objectives. */
export function WorkingOn() {
  const { t } = useTranslation()
  const read = useMySeason()
  const open = (read.data?.objectives ?? []).filter(objective => objective.status !== 'met')
  return <Section label={t('common:workingOnNow')} action={<Link to="/player/development/objectives" className={headLink}>{t('nav:development')}</Link>}
    read={read} empty={t('common:noObjectivesYet')} isEmpty={() => !open.length}>
    {() => <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
      {open.map(objective => {
        const { now, before } = objectiveSteps(objective)
        return <li key={objective.id}>
          <Link to={`/player/development/objectives/${encodeURIComponent(objective.id)}`}
            className="grid gap-3 px-5 py-4 hover:bg-raised focus-visible:bg-raised">
            <ObjectiveLook title={shownObjective(objective.title)} now={now} before={before} />
          </Link>
        </li>
      })}
    </ul>}
  </Section>
}

/** The season's four counts, as they are drawn, in kit lettering: one card of four even tiles, each count centred. The
 *  tiles sit 5 px inside the card, so their corner follows it (TRAK-758 corner rule: 16 − 1 − 5 = 10,
 *  --radius-menu-item's sum); two to a row on a phone, where "Προπονήσεις" doesn't fit a quarter. `phone`: also on a
 *  wider screen, for the phone drawn on the welcome. */
export function SeasonCounts({ played, goals, assists, trainings, phone = false }: { played: number; goals: number; assists: number; trainings: number; phone?: boolean }) {
  const { t } = useTranslation()
  const counts: [string, number][] = [[t('nav:matches'), played], [t('common:goals'), goals], [t('common:assists'), assists], [t('nav:trainings'), trainings]]
  return <dl className={`m-0 grid grid-cols-2 gap-[5px] p-[5px] ${phone ? '' : 'tablet:grid-cols-4'} ${CARD_EDGE}`}>{counts.map(([label, value]) =>
    <div key={label} className="flex flex-col-reverse items-center gap-1 rounded-[var(--radius-menu-item)] bg-raised px-3 py-4 text-center">
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd data-figure="" className="m-0 font-kit kit-card leading-none text-ink">{value}</dd>
    </div>)}</dl>
}

/** Matches played, goals, assists and trainings attended. */
export function YourSeason({ childId }: { childId: string }) {
  const { t } = useTranslation()
  const matches = usePlayerMatches(childId)
  const training = useTrainingAttendance(childId)
  const read = {
    data: matches.data && training.data !== undefined ? { matches: matches.data, training: training.data } : undefined,
    isError: matches.isError || training.isError,
    isFetching: matches.isFetching || training.isFetching,
    refetch: () => { if (matches.isError) void matches.refetch(); if (training.isError) void training.refetch() },
  }
  return <Section label={t('common:yourSeasonNow')} action={<Link to="/player/stats" className={headLink}>{t('nav:stats')}</Link>}
    read={read} empty="" isEmpty={() => false} lines={2}>
    {({ matches, training }) => {
      const { played, goals, assists } = seasonTotals(matches)
      return <SeasonCounts played={played} goals={goals} assists={assists} trainings={training?.attended ?? 0} />
    }}
  </Section>
}
