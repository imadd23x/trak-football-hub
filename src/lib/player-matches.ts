import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'
import type { Against, DidJob } from '@/lib/games/evaluation'
import { dateLocale, i18n } from '@/lib/i18n'
import type { Progress } from '@/lib/objective-progress'

/* TRAK-702 (Player frame 9/14, index TRAK-690): the player's own matches, newest first: each published evaluation of
   their squad's matches, played or not (matches_for_player, the caller's rows only). Stats (TRAK-705) and My card
   (TRAK-706) read the same. */

export type PlayerMatch = Database['public']['Functions']['matches_for_player']['Returns'][number]

export const usePlayerMatches = (playerId: string | undefined) => useQuery({
  queryKey: ['player-matches', playerId],
  queryFn: async ({ signal }) => {
    const { data, error } = await supabase.rpc('matches_for_player').abortSignal(signal)
    if (error) throw error
    return data ?? []
  },
  enabled: !!playerId,
})

export const matchTitle = (m: PlayerMatch) => (m.opponent ? i18n.t(m.home_away === 'away' ? 'common:atOpponent' : 'coachSchedule:vsOpponent', { opponent: m.opponent }) : m.title)
export const matchDay = (m: PlayerMatch, pattern: string) => format(parseISO(m.event_date ?? m.starts_at), pattern, { locale: dateLocale() })

/** TRAK-447: no job, no "did the job". */
export const didJobOf = (match: PlayerMatch) => (match.played && match.job?.trim() ? match.did_job as DidJob | null : null)
export const againstOf = (match: PlayerMatch) => (match.played ? match.against_expectation as Against | null : null)

/** This season: matches played of the squad's, jobs done (and how many partly), and the matches above what the coach
 *  expected. shortcut: every published match counts, as the pilot has one season; filter by the season's dates when a
 *  second season starts. */
export function matchCounts(matches: PlayerMatch[]) {
  const did = matches.map(didJobOf)
  return {
    played: matches.filter(m => m.played).length,
    of: matches.length,
    jobsDone: did.filter(d => d === 'yes').length,
    partly: did.filter(d => d === 'partly').length,
    above: matches.filter(m => againstOf(m) === 'above').length,
  }
}

/** TRAK-705 Stats' season so far: matches played of the squad's, and the starts, goals and assists in the ones played
 *  (as each match's pop-up shows them). Same one-season shortcut as matchCounts. */
export function seasonTotals(matches: PlayerMatch[]) {
  const played = matches.filter(m => m.played)
  return {
    played: played.length,
    of: matches.length,
    starts: played.filter(m => m.started).length,
    goals: played.reduce((sum, m) => sum + m.goals, 0),
    assists: played.reduce((sum, m) => sum + m.assists, 0),
  }
}

/** TRAK-734 Stats' strip: one square per match played, oldest first (the matches come newest first), with how the job
 *  went; null when the match had no job. */
export const jobStrip = (matches: PlayerMatch[]) => matches.filter(m => m.played).reverse().map(match => ({ match, did: didJobOf(match) }))

/* TRAK-730 (Player look 7/15, index TRAK-723): Matches in the look. */

export type Letter = 'W' | 'D' | 'L'
export const letterOf = (m: Pick<PlayerMatch, 'our_score' | 'their_score'>): Letter =>
  (m.our_score > m.their_score ? 'W' : m.our_score === m.their_score ? 'D' : 'L')

/** The squad's season: won, drawn and lost, and the last five results oldest first (so the newest is on the right).
 *  The matches come newest first. Same one-season shortcut as matchCounts. */
export function seasonRecord(matches: PlayerMatch[]) {
  const letters = matches.map(letterOf)
  return {
    won: letters.filter(l => l === 'W').length,
    drew: letters.filter(l => l === 'D').length,
    lost: letters.filter(l => l === 'L').length,
    lastFive: matches.slice(0, 5).reverse().map(m => ({ id: m.event_id, letter: letterOf(m) })),
  }
}

/** A played row's one line about the player: "Started. You did your job. 1 goal, 1 assist." Left out of the squad:
 *  "Not in the squad." Otherwise not played: "Didn't play." `role` is their place in the shared plan, when known. */
export function matchLine(m: PlayerMatch, role: string | undefined, didJobWords: Record<string, string>) {
  if (!m.played) return i18n.t(role === 'not_selected' ? 'common:lineNotInSquad' : 'common:lineDidntPlay')
  const did = didJobOf(m)
  const scored = [
    m.goals > 0 ? i18n.t('common:goalsCount', { count: m.goals }) : null,
    m.assists > 0 ? i18n.t('common:assistsCount', { count: m.assists }) : null,
  ].filter(Boolean).join(', ')
  return [i18n.t(m.started ? 'common:lineStarted' : 'common:lineCameOn'), did ? `${didJobWords[did]}.` : null, scored ? `${scored}.` : null]
    .filter(Boolean).join(' ')
}

/** The player's objectives as the evaluation on or before the match's day left them: the latest status by then and the
 *  one before it. An objective with no status by then is left out. */
export function objectivesAt<O extends { id: string; title: string; history: { due_on: string; status: Progress }[] }>(objectives: O[], day: string) {
  return objectives.flatMap(o => {
    const by = o.history.filter(h => h.due_on <= day).sort((a, b) => b.due_on.localeCompare(a.due_on))
    return by.length ? [{ id: o.id, title: o.title, now: by[0].status, before: by[1]?.status ?? null }] : []
  })
}
