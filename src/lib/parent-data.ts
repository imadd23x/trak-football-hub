import { supabase } from '@/integrations/supabase/client'
import { FOUR_STAGES, areasLine, type AreaKey } from '@/lib/rating-areas'
import { rosterSquad } from '@/lib/roster-squad'
import { bandWord } from '@/lib/band-words'
import { scoreToBand } from '@/lib/rating-engine'
import { bandConfig } from '@/lib/types'
import type { Tables } from '@/integrations/supabase/types'
import { eventDay, eventHeading, toPlayerEvent, upcomingEventsFilter, type PlayerEvent } from '@/lib/player-events'
import { fetchCoachNames, PARENT_ASSESSMENT_COLUMNS, type ParentAssessment } from './parent-assessments'
import { venueName } from '@/lib/venue-link'
import { currentLanguage, i18n, SOURCE_LANGUAGE } from '@/lib/i18n'
import { dayAtTime } from '@/lib/day-at-time'
import { isAwardType } from '@/lib/player-awards'
export type { ParentAssessment } from './parent-assessments'

export interface ParentChild {
  id: string
  name: string
}

/** "Alex" from "Alex Example": the family season screens say "Alex's season". */
export const firstName = (child: ParentChild) => child.name.trim().split(/\s+/)[0] ?? child.name

// Explicit projections keep private assessment fields out of the parent client.
// Coach deletion retains history with a null author; generated types predate this.
export type ParentAward = Pick<Tables<'recognition_awards'>,
  'id' | 'created_at' | 'award_type' | 'awarded_for' | 'note'> & { coach_user_id: string | null }
export type ParentDetails = Pick<Tables<'player_details'>, 'position' | 'current_club' | 'age_group'>
export interface ParentMatch {
  id: string
  session_id?: string | null
  created_at: string | null
  match_date: string | null
  opponent: string | null
  competition: string | null
  venue: string | null
  computed_rating: number | null
  team_score: number | null
  opponent_score: number | null
}

/** New coach records use an explicit session; legacy rows retain match facts. */
export function parentMatchHref(match: Pick<ParentMatch, 'id' | 'session_id'>): string {
  return match.session_id
    ? `/parent/session/${encodeURIComponent(match.session_id)}/assessment`
    : `/parent/match/${encodeURIComponent(match.id)}`
}

export interface ParentDevelopment {
  details: ParentDetails | null
  assessments: ParentAssessment[]
  awards: ParentAward[]
  coachNames: Record<string, string>
  // No coach message: parents see the bands only (TRAK-63, 25 Sep).
}

export { fetchAwaitingConsent, type AwaitingConsentChild } from './parent-consent'

// TanStack Query owns retries; avoid stacking PostgREST network backoff underneath it.
export async function fetchParentChildren(parentId: string, signal: AbortSignal): Promise<ParentChild[]> {
  const { data: links, error } = await supabase.from('player_parent_links')
    .select('player_user_id').eq('parent_user_id', parentId).abortSignal(signal).retry(false)
  if (error) throw error
  const ids = [...new Set((links ?? []).map(link => link.player_user_id))].sort()
  if (!ids.length) return []
  const { data: profiles, error: profileError } = await supabase.from('profiles')
    .select('user_id, full_name').in('user_id', ids).abortSignal(signal).retry(false)
  if (profileError) throw profileError
  const names = new Map((profiles ?? []).map(profile => [profile.user_id, profile.full_name]))
  // A linked child with a temporarily unavailable profile is still a link.
  return ids.map((id, index) => ({ id, name: names.get(id)?.trim() || `Linked child ${index + 1}` }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}

export async function fetchParentMatches(childId: string, signal: AbortSignal): Promise<ParentMatch[]> {
  const { data, error } = await supabase.from('matches')
    .select('id, session_id, team_score, opponent_score, competition, venue, match_date, created_at, opponent, computed_rating')
    .eq('user_id', childId)
    .order('match_date', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false }).abortSignal(signal).retry(false)
  if (error) throw error
  return data ?? []
}

/**
 * The selected child's upcoming events (TRAK-131, J8.8) through child_events(),
 * which applies THAT child's consent: RLS alone would still list a squad's
 * events for a withdrawn sibling of a consented child.
 */
export async function fetchParentEvents(childId: string, signal: AbortSignal): Promise<PlayerEvent[]> {
  const { data, error } = await supabase.rpc('child_events', { p_child: childId })
    .or(upcomingEventsFilter())
    .order('event_date', { ascending: true, nullsFirst: false })
    .order('starts_at', { ascending: true })
    .limit(20).abortSignal(signal)
  if (error) throw error
  return (data ?? []).map(row => toPlayerEvent(row)).filter((e): e is PlayerEvent => e !== null)
}

/** One of the selected child's events, or null when that child can't see it. */
export async function fetchParentEvent(childId: string, eventId: string, signal: AbortSignal): Promise<PlayerEvent | null> {
  const { data, error } = await supabase.rpc('child_events', { p_child: childId })
    .eq('id', eventId).abortSignal(signal).maybeSingle()
  // An address that isn't a real id (a typo, a link cut short): the database refuses it as malformed (22P02). That's
  // not there, not a lost connection (TRAK-911).
  if (error?.code === '22P02') return null
  if (error) throw error
  return data ? toPlayerEvent(data) : null
}

export async function fetchParentDevelopment(childId: string, signal: AbortSignal): Promise<ParentDevelopment> {
  const [detailsResult, squadResult] = await Promise.all([
    supabase.from('player_details').select('position, current_club, age_group')
      .eq('user_id', childId).abortSignal(signal).retry(false).maybeSingle(),
    supabase.from('squad_players').select('id, age_group, status').eq('linked_player_id', childId).abortSignal(signal).retry(false),
  ])
  if (detailsResult.error) throw detailsResult.error
  if (squadResult.error) throw squadResult.error
  // TRAK-674: the age group shown is the squad the coach put the child in; the sign-up copy only while on no roster.
  const details = detailsResult.data && { ...detailsResult.data, age_group: rosterSquad(squadResult.data, detailsResult.data.age_group) }
  const ids = (squadResult.data ?? []).map(row => row.id)
  if (!ids.length) return { details, assessments: [], awards: [], coachNames: {} }

  const [assessmentResult, awardResult] = await Promise.all([
    supabase.from('coach_assessments')
      .select(PARENT_ASSESSMENT_COLUMNS)
      .in('squad_player_id', ids).order('created_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false }).limit(10).abortSignal(signal).retry(false),
    supabase.from('recognition_awards').select('id, created_at, coach_user_id, award_type, awarded_for, note')
      .in('squad_player_id', ids).order('created_at', { ascending: false }).limit(10).abortSignal(signal).retry(false),
  ])
  if (assessmentResult.error) throw assessmentResult.error
  if (awardResult.error) throw awardResult.error
  const assessments: ParentAssessment[] = assessmentResult.data ?? []
  const awards: ParentAward[] = awardResult.data ?? []
  // Filter only the optional name lookup, never the retained history records.
  const coachIds = [...new Set([...assessments, ...awards].map(row => row.coach_user_id)
    .filter((coachId): coachId is string => coachId !== null))]
  const coachNames = await fetchCoachNames(coachIds, signal)
  return { details, assessments, awards, coachNames }
}

export function matchResult(match: ParentMatch): 'W' | 'D' | 'L' | null {
  if (match.team_score == null || match.opponent_score == null) return null
  return match.team_score > match.opponent_score ? 'W' : match.team_score < match.opponent_score ? 'L' : 'D'
}

export function formatParentDate(value: string | null): string {
  if (!value) return i18n.t('family:dateUnavailable')
  // A calendar date is not a UTC instant: do not move it to the previous day.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value)
  return Number.isNaN(date.getTime()) ? i18n.t('family:dateUnavailable')
    : date.toLocaleDateString(currentLanguage() === SOURCE_LANGUAGE ? 'en-GB' : currentLanguage(), { day: 'numeric', month: 'short' })
}

export function formatParentAward(type: string): string {
  if (isAwardType(type)) return i18n.t(`family:alertAward_${type}`)
  return type.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

export interface ParentAlert {
  id: string
  kind: 'match' | 'assessment' | 'award' | 'event'
  targetId: string
  title: string
  description: string
  date: string | null
  /** An event the coach cancelled (TRAK-163: shown as a warning). */
  cancelled?: boolean
}

/**
 * One of the child's events in the bell (TRAK-134, J8.11), dated when the
 * coach last changed it. "Changed" means edited since the bell first had it
 * (eventsFirstSeen: per device, the sequence when first listed), so a family
 * that never saw the old version gets "New", and the title never flips back.
 */
export function eventAlert(event: PlayerEvent, firstSeen: Record<string, number>, changes: string[] = []): ParentAlert {
  // TRAK-963: "Sat 28 Nov at 19:00", as the coach's screens.
  const when = event.time ? dayAtTime(eventDay(event), event.time) : `${eventDay(event)}, ${i18n.t('family:timeTbcLower')}`
  const heading = eventHeading(event)
  const base = { id: `event-${event.id}`, kind: 'event' as const, targetId: event.id, date: event.updatedAt }
  if (event.status === 'cancelled') {
    return { ...base, cancelled: true, title: i18n.t('family:alertCancelled', { heading }), description: [when, event.cancelReason].filter(Boolean).join('. ') }
  }
  const changed = firstSeen[event.id] !== undefined && event.sequence > firstSeen[event.id]
  return {
    ...base,
    title: i18n.t(changed ? 'family:alertChanged' : 'family:alertNew', { heading }),
    // Fix 6 (Kostas, 1 Dec): a changed event says what moved, as its page does ("Time: 18:00 → 19:00"), from this
    // device's copy (changesSinceSeen). With no copy to compare, or when something else changed, "Now …" as before.
    description: changed && changes.length ? changes.join('. ')
      : [changed ? i18n.t('family:alertNow', { when }) : when, venueName(event.venue)].filter(Boolean).join(', '),
  }
}

/**
 * The bell's assessment title, for parent and player (TRAK-202, Imad 18 Oct):
 * "New assessment from Coach <name>". fetchCoachNames turns an empty name into
 * 'Coach', so that reads as no name too: "your coach", never "Coach Coach".
 */
export function assessmentAlertTitle(coachName: string | null | undefined): string {
  const name = coachName?.trim()
  return name && name !== 'Coach' ? i18n.t('family:assessmentFrom', { name }) : i18n.t('family:assessmentFromYourCoach')
}

/** Newest first. Awards are left out on Home's bell while awards are parked (TRAK-31); assessments in the new look,
 *  where the bell says the latest report instead (TRAK-530). */
export function parentAlerts(matches: ParentMatch[], development: ParentDevelopment | undefined,
  { awards = true, assessments = true, events = [], eventsFirstSeen = {}, eventChanges }:
  { awards?: boolean, assessments?: boolean, events?: PlayerEvent[], eventsFirstSeen?: Record<string, number>,
    /** Fix 6: what moved since this device's copy (changesSinceSeen), for a changed event's line. */
    eventChanges?: (event: PlayerEvent) => string[] } = {}): ParentAlert[] {
  const byCoach = (id: string | null) => {
    const name = id ? development?.coachNames[id]?.trim() : null
    return name && name !== 'Coach' ? i18n.t('family:alertAwardBy', { name }) : i18n.t('family:alertAwardByCoach')
  }
  return [
    // Activity is ordered by when it was recorded, including backfilled games.
    // Copy first: the shared query cache remains in match-date order.
    ...[...matches]
      .sort((a, b) => (Date.parse(b.created_at ?? '') || 0) - (Date.parse(a.created_at ?? '') || 0))
      .slice(0, 20).map((match): ParentAlert => ({
        id: `match-${match.id}`, kind: 'match', targetId: match.id, title: i18n.t('family:alertMatchLogged'), date: match.created_at,
        description: `${i18n.t('events:vs', { opponent: match.opponent || match.competition || i18n.t('family:alertUnknownOpponent') })}${match.team_score != null && match.opponent_score != null ? `, ${match.team_score}–${match.opponent_score}` : ''}`,
      })),
    ...(assessments ? development?.assessments ?? [] : []).map((assessment): ParentAlert => ({
      id: `assessment-${assessment.id}`, kind: 'assessment', targetId: assessment.id, date: assessment.created_at,
      title: assessmentAlertTitle(assessment.coach_user_id ? development?.coachNames[assessment.coach_user_id] : null),
      // TRAK-815: stages have no band; the alert names each one's stage.
      description: assessment.scale === 'stages' ? areasLine(assessment as unknown as Record<AreaKey, number>, FOUR_STAGES)
        : assessment.coach_rating == null ? i18n.t('family:alertNotAssessed') : bandWord(bandConfig(scoreToBand(assessment.coach_rating)).word),
    })),
    ...(awards ? development?.awards ?? [] : []).map((award): ParentAlert => ({
      id: `award-${award.id}`, kind: 'award', targetId: award.id, title: formatParentAward(award.award_type), date: award.created_at,
      description: [award.awarded_for, byCoach(award.coach_user_id)].filter(Boolean).join(', '),
    })),
    ...events.map(event => eventAlert(event, eventsFirstSeen, eventChanges?.(event))),
  ].sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))
}
