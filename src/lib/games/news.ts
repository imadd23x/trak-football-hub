import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { eventDay, eventHeading, toPlayerEvent, type PlayerEvent } from '@/lib/player-events'
import { rosterRows } from './shared-plans'
import { noteSeenWrite } from '@/lib/seen-marks'
import { i18n } from '@/lib/i18n'
import { dayAtTime } from '@/lib/day-at-time'

/* TRAK-441 slice 2 ("For you", Imad 12 Nov) and TRAK-436: what the coach sent a child that the family hasn't opened
   yet: a game plan shared or changed, and a match review published. Read from the same copies the match page reads
   (the database opens only this child's). A review replaces its match's plan. A card goes once the match page has
   shown it, on this device, as the bell remembers what's been read; a later change makes the plan new again. */

export type News = { kind: 'plan' | 'plan_changed' | 'review'; eventId: string; at: string }
/** With its match, the child's role in the plan (starter, bench, not_selected), the coach's name and the score. */
export type NewsItem = News & { event: PlayerEvent; role: string | null; coachName: string | null; score: [number, number] | null }
/** TRAK-706: 'card' is My card's "Your card was updated", shown once per report. TRAK-832: 'welcome', a squad's welcome.
 *  TRAK-1047: 'badge', the first badge, shown once. */
type Opened = 'plan' | 'review' | 'evaluation' | 'report' | 'card' | 'welcome' | 'badge'

// ponytail: a fixed window, so a first visit isn't every past match; a per-reader "seen since" if families ask for older.
const RECENT_MS = 14 * 86_400_000

export function newsOf({ plans, ownChanges = [], reviews }: {
  plans: { event_id: string; shared_at: string; changed_at: string | null }[]
  /** The player's own copy (his job, the note) changed: a change for him too. */
  ownChanges?: { event_id: string; changed_at: string | null }[]
  reviews: { event_id: string; published_at: string }[]
}, now = Date.now()): News[] {
  const reviewed = new Set(reviews.map(row => row.event_id))
  const own = new Map(ownChanges.flatMap(row => row.changed_at ? [[row.event_id, row.changed_at] as const] : []))
  const news: News[] = reviews.map(row => ({ kind: 'review', eventId: row.event_id, at: row.published_at }))
  for (const plan of plans) {
    if (reviewed.has(plan.event_id)) continue
    const changed = [plan.changed_at, own.get(plan.event_id)].filter((at): at is string => !!at).sort().pop()
    news.push(changed ? { kind: 'plan_changed', eventId: plan.event_id, at: changed } : { kind: 'plan', eventId: plan.event_id, at: plan.shared_at })
  }
  return news.filter(item => Date.parse(item.at) >= now - RECENT_MS).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

const storeKey = (readerId: string) => `trak:family-news-opened:${readerId}`
const openedKey = (childId: string, what: Opened, eventId: string) => `${childId}:${what}:${eventId}`

function readOpened(readerId: string): Record<string, number> {
  try {
    const stored = JSON.parse(localStorage.getItem(storeKey(readerId)) ?? '{}')
    return stored && typeof stored === 'object' ? stored : {}
  } catch { return {} }
}

/** The match page showed this plan or review to this reader. */
export function markOpened(readerId: string, childId: string, what: Opened, eventId: string, now = Date.now()) {
  try { localStorage.setItem(storeKey(readerId), JSON.stringify({ ...readOpened(readerId), [openedKey(childId, what, eventId)]: now })) } catch { /* private window: it stays new */ }
  // TRAK-681 fix 11: opened on one device is opened on all of them.
  noteSeenWrite(storeKey(readerId))
}

/** TRAK-700: when this reader's device last showed this thing, if it ever did. */
export const openedAt = (readerId: string, childId: string, what: Opened, id: string): number | undefined =>
  readOpened(readerId)[openedKey(childId, what, id)]

/** TRAK-441: this reader's device has shown this thing since `at` (an evaluation's page, for Home's "New"). */
export function wasOpened(readerId: string, childId: string, what: Opened, id: string, at: string): boolean {
  return (openedAt(readerId, childId, what, id) ?? -Infinity) >= Date.parse(at)
}

export function unopened<T extends News>(readerId: string, childId: string, news: T[]): T[] {
  const opened = readOpened(readerId)
  return news.filter(item => !(opened[openedKey(childId, item.kind === 'review' ? 'review' : 'plan', item.eventId)] >= Date.parse(item.at)))
}

export async function fetchNews(childId: string, asPlayer: boolean, signal: AbortSignal): Promise<NewsItem[]> {
  const ids = (await rosterRows(childId, signal)).map(row => row.id)
  if (!ids.length) return []
  const [plans, own, reviews] = await Promise.all([
    supabase.from('game_for_family').select('event_id, shared_at, changed_at, role, coach_name').in('squad_player_id', ids).abortSignal(signal).retry(false),
    asPlayer ? supabase.from('game_for_player').select('event_id, changed_at').in('squad_player_id', ids).abortSignal(signal).retry(false) : null,
    supabase.from('game_review_for_family').select('event_id, published_at, our_score, their_score, coach_name').in('squad_player_id', ids).abortSignal(signal).retry(false),
  ])
  for (const read of [plans, own, reviews]) if (read?.error) throw read.error
  const news = newsOf({ plans: plans.data ?? [], ownChanges: own?.data ?? [], reviews: reviews.data ?? [] })
  if (!news.length) return []
  // Each item's match, through the family's read of events (TRAK-164): one the child can't read is left out.
  const { data: rows, error } = await supabase.rpc('child_events', { p_child: childId }).in('id', [...new Set(news.map(item => item.eventId))])
    .abortSignal(signal).retry(false)
  if (error) throw error
  const events = new Map((rows ?? []).map(row => toPlayerEvent(row as Record<string, unknown>)).filter((e): e is PlayerEvent => !!e).map(e => [e.id, e]))
  const plan = new Map((plans.data ?? []).map(row => [row.event_id, row]))
  const review = new Map((reviews.data ?? []).map(row => [row.event_id, row]))
  return news.flatMap(item => {
    const event = events.get(item.eventId)
    if (!event) return []
    const done = item.kind === 'review' ? review.get(item.eventId) : undefined
    return [{ ...item, event, role: plan.get(item.eventId)?.role ?? null,
      coachName: ((done ?? plan.get(item.eventId))?.coach_name ?? '').trim() || null,
      score: done ? [done.our_score, done.their_score] as [number, number] : null }]
  })
}

/** TRAK-411: what the parent's alert says of the child's place in the plan, in the language showing. */
const ROLE_WORDS: Record<string, 'family:roleStarts' | 'family:roleBench' | 'family:roleNotSelected'> = {
  starter: 'family:roleStarts', bench: 'family:roleBench', not_selected: 'family:roleNotSelected',
}

/** The bell's alert for an item: a player reads his own plan and review; a parent what the match page tells them, the
 *  role and how it went, never the job or the note (TRAK-319). Opens the match page at the plan or the review. */
/** TRAK-963: the line under an item's match: how it went ("won 3–1") for a review, else when it is
 *  ("Sat 28 Nov at 19:00"). The match's own name when a review has no score. */
export function newsLine(item: NewsItem) {
  if (item.kind === 'review') {
    const [ours, theirs] = item.score ?? [0, 0]
    return item.score ? i18n.t(ours > theirs ? 'family:resultWon' : ours < theirs ? 'family:resultLost' : 'family:resultDrew', { score: `${ours}–${theirs}` }) : null
  }
  return item.event.time ? dayAtTime(eventDay(item.event), item.event.time) : `${eventDay(item.event)}, ${i18n.t('family:timeTbcLower')}`
}

export function newsAlert(item: NewsItem, as: 'player' | 'parent', childFirst: string) {
  const review = item.kind === 'review'
  const role = i18n.t(ROLE_WORDS[item.role ?? ''] ?? 'family:roleStarts', { name: childFirst })
  const title = as === 'player'
    // Fix 8 (Kostas, 1 Dec): one word for the match's evaluation, everywhere.
    ? review ? (item.coachName ? i18n.t('family:coachEvaluated', { name: item.coachName }) : i18n.t('family:yourCoachEvaluated'))
      : i18n.t(item.kind === 'plan_changed' ? 'family:planChanged' : 'family:planIn')
    : review ? i18n.t('family:howMatchWent', { name: childFirst })
      : item.kind === 'plan_changed' ? i18n.t('family:changedPrefix', { text: role }) : role
  return {
    id: `news-${review ? 'review' : 'plan'}-${item.eventId}`, title, date: item.at,
    description: [eventHeading(item.event), newsLine(item)].filter(Boolean).join(', '),
    path: `/${as}/event/${item.eventId}#${review ? 'review' : 'game-plan'}`,
    action: i18n.t(review ? 'family:readEvaluation' : as === 'player' ? 'family:openGamePlan' : 'family:openMatch'),
    // Kostas, 1 Dec: in the bell, "Read" (the title already says it's the evaluation), so it fits on one line beside
    // Mark read and Dismiss. A screen reader still hears the whole action.
    bellLabel: review ? i18n.t('family:bellRead') : undefined,
  }
}

/** What's new for this child, not yet opened by the person signed in. */
export function useFamilyNews(childId: string | undefined, asPlayer: boolean) {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['family-news', user?.id, childId, asPlayer],
    queryFn: ({ signal }) => fetchNews(childId!, asPlayer, signal),
    enabled: !!user && !!childId,
    networkMode: 'always',
  })
  // `news` (For you) leaves out what's been opened; `all` (the bell, which keeps its own read marks) doesn't.
  return { ...query, all: query.data ?? [], news: user && childId && query.data ? unopened(user.id, childId, query.data) : [] }
}

/** On the match page: once the plan or the review shows, it's no longer new for this reader. */
export function useMarkOpened(childId: string, what: Opened, eventId: string, shown: boolean) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!shown || !user) return
    // The item's own time when Home has read it: a phone whose clock runs slow still clears what it opened.
    const known = queryClient.getQueriesData<News[]>({ queryKey: ['family-news', user.id, childId] }).flatMap(([, data]) => data ?? [])
      .filter(item => item.eventId === eventId && (item.kind === 'review') === (what === 'review')).map(item => Date.parse(item.at))
    markOpened(user.id, childId, what, eventId, Math.max(Date.now(), ...known))
  }, [shown, user, childId, what, eventId, queryClient])
}

/** TRAK-436: an alert opens the match page at the plan (#game-plan) or the review (#review): once it shows, scroll to it. */
export function useScrollTo(anchor: string, shown: boolean) {
  const { hash } = useLocation()
  useEffect(() => { if (shown && hash === `#${anchor}`) document.getElementById(anchor)?.scrollIntoView?.({ block: 'start' }) }, [shown, hash, anchor])
}
