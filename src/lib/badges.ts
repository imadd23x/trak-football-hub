import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { openedAt } from '@/lib/games/news'
import { movedUp, ratingsOn, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { objectiveBand, type Band } from '@/lib/self-reflection'
import { noteSeenWrite, useSeenMarks } from '@/lib/seen-marks'
import { useAuth } from '@/contexts/AuthContext'
import { playItRightDays, weeksSoFar, type PlayItRightDays } from '@/lib/play-it-right-badges'
import { useBeaten } from '@/lib/play-it-right-best'
import { useCurriculum, usePlayed, useTopicPlayer } from '@/lib/play-it-right-player'
import type { SectionRead } from '@/components/player/Section'

/* TRAK-834 (IDP 24/27, index TRAK-810; spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the player's badges.
   43 in 8 sets (the v7 mockup's; the plan said 42), each earned by a count the player can already see; none compares
   two players. The database counts what it holds (my_badge_counts(), the player only, with the badges switch on and
   consent in place); the app adds Kick-off (Trak is open), a report read and a band up since the last report (from
   the reports it shows), and the rating bands of the objectives met. Private to the player: no new consent purpose.
   Words in badges.json.
   TRAK-848: nine more for January to September, each there once the database answers for it (my_month_challenges()).
   TRAK-1021: nine for Play It Right, counted by the app (play-it-right-badges.ts), there once the topics can be read. */

export const BADGE_SETS = ['start', 'match', 'train', 'obj', 'hw', 'pir', 'look', 'moment', 'month'] as const
export type BadgeSet = typeof BADGE_SETS[number]

export type CountKey = 'kickoff' | 'about' | 'task1' | 'report1' | 'apps' | 'starts' | 'goals' | 'assists' | 'hat' | 'above'
  | 'homeaway' | 'tr' | 'fullmonth' | 'ever' | 'met' | 'pillars' | 'up' | 'hw' | 'hwweek' | 'hwall' | 'looks' | 'early'
  | 'picks' | 'always' | 'bday' | 'opener' | 'moved' | 'pos' | 'moct' | 'mnov' | 'mdec' | 'pirtopics' | 'pirbests' | 'pirweeks'
/** TRAK-887: for each count, the days it went up by one, oldest first (yyyy-mm-dd); a badge whose target is N was
 *  earned on the Nth. A count still at nought has none; a day not known is null. */
export type BadgeDays = Partial<Record<CountKey, (string | null)[]>>
/** A way to earn a badge and how far along it is ("3 of 5"); `by` where a badge has more than one. */
export type Step = { by?: 'matches' | 'trainings' | 'weeks'; n: number; of: number }
/** TRAK-848: a month from January to September. The day it was earned is kept, whatever its counts say later.
 *  TRAK-1021: an area of Play It Right too. `kept`: earned before, on a day not known now. */
export type MonthChallenge = { month?: string; open: boolean; earned_on: string | null; kept?: boolean; routes: Step[] }
export type BadgeCounts = Record<CountKey, number> & { days?: BadgeDays; months?: Record<string, MonthChallenge> }

/** Earned at `target` of its count; a 'challenge' by its own rule (`months`). */
export type Badge = { id: string; set: BadgeSet; count: CountKey | 'challenge'; target: number }

const b = (id: string, set: BadgeSet, count: Badge['count'], target = 1): Badge => ({ id, set, count, target })

export const BADGES: readonly Badge[] = [
  b('kickoff', 'start', 'kickoff'), b('about', 'start', 'about'), b('task1', 'start', 'task1'), b('report1', 'start', 'report1'),
  b('debut', 'match', 'apps'), b('starts5', 'match', 'starts', 5), b('starts10', 'match', 'starts', 10),
  b('apps25', 'match', 'apps', 25), b('apps50', 'match', 'apps', 50), b('goal1', 'match', 'goals'),
  b('assist1', 'match', 'assists'), b('hat', 'match', 'hat'), b('above3', 'match', 'above', 3), b('homeaway', 'match', 'homeaway', 5),
  b('train10', 'train', 'tr', 10), b('train25', 'train', 'tr', 25), b('train50', 'train', 'tr', 50),
  b('train100', 'train', 'tr', 100), b('fullmonth', 'train', 'fullmonth'), b('ever', 'train', 'ever'),
  b('obj1', 'obj', 'met'), b('obj3', 'obj', 'met', 3), b('obj5', 'obj', 'met', 5), b('all4', 'obj', 'pillars', 4),
  b('up', 'obj', 'up'),
  b('hw1', 'hw', 'hw'), b('hwweek', 'hw', 'hwweek'), b('hw10', 'hw', 'hw', 10), b('hw25', 'hw', 'hw', 25), b('hwall', 'hw', 'hwall'),
  b('pirfirst', 'pir', 'pirtopics'), b('pirten', 'pir', 'pirtopics', 10), b('pirbest', 'pir', 'pirbests'),
  b('pirweek', 'pir', 'pirweeks'), b('pirweek5', 'pir', 'pirweeks', 5),
  b('pirtec', 'pir', 'challenge'), b('pirtac', 'pir', 'challenge'), b('pirphy', 'pir', 'challenge'), b('piratt', 'pir', 'challenge'),
  b('look1', 'look', 'looks'), b('look3', 'look', 'looks', 3), b('early', 'look', 'early'), b('choice', 'look', 'picks'),
  b('always', 'look', 'always'),
  b('bday', 'moment', 'bday'), b('opener', 'moment', 'opener'), b('moved', 'moment', 'moved'), b('pos3', 'moment', 'pos', 3),
  b('pos4', 'moment', 'pos', 4),
  b('moct', 'month', 'moct', 3), b('mnov', 'month', 'mnov', 8), b('mdec', 'month', 'mdec', 8),
  ...['mjan', 'mfeb', 'mmar', 'mapr', 'mmay', 'mjun', 'mjul', 'maug', 'msep'].map(id => b(id, 'month', 'challenge')),
]

/** The player's badges: every one but a month the database doesn't answer for, and Play It Right's while its topics
 *  can't be read (its areas come with them). */
export const badgesIn = (counts: BadgeCounts) => BADGES.filter(badge =>
  badge.set === 'pir' ? !!counts.months?.pirtec : badge.count !== 'challenge' || !!counts.months?.[badge.id])

export const earned = (badge: Badge, counts: BadgeCounts) =>
  badge.count === 'challenge' ? !!(counts.months?.[badge.id]?.earned_on || counts.months?.[badge.id]?.kept) : counts[badge.count] >= badge.target
/** The day an earned badge was earned, where it's known: [year, month, day], engraved on the pin's back. */
export function earnedOn(badge: Badge, counts: BadgeCounts): [number, number, number] | undefined {
  const day = !earned(badge, counts) ? undefined
    : badge.count === 'challenge' ? counts.months?.[badge.id]?.earned_on : counts.days?.[badge.count]?.[badge.target - 1]
  const parts = day?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return parts ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : undefined
}
/** How far along, at most the target ("3 of 5"). */
export const progressOf = (badge: Badge, counts: BadgeCounts) =>
  Math.min(badge.count === 'challenge' ? 0 : counts[badge.count], badge.target)
/** How far along, at most the target, by each way to earn it, the closest first. None for a badge without a number. */
export function stepsOf(badge: Badge, counts: BadgeCounts): Step[] {
  if (badge.count !== 'challenge') return badge.target > 1 ? [{ n: progressOf(badge, counts), of: badge.target }] : []
  return (counts.months?.[badge.id]?.routes ?? []).map(step => ({ ...step, n: Math.min(step.n, step.of) }))
    .sort((a, b) => b.n / b.of - a.n / a.of)
}

/** What my_badge_counts() returns: every count but the app's own, and the objectives met with the band it knows. */
export type ServerCounts = Omit<BadgeCounts, 'kickoff' | 'report1' | 'up' | 'pillars' | 'pirtopics' | 'pirbests' | 'pirweeks'>
  & { met_objectives: { title: string; band: Band | null; on?: string | null }[] }

/** A report whose ratings went up a band (a stage) since the report before, as its story shows it. */
const wentUp = (one: FamilyReport) => {
  const now = ratingsOn(one.report, one.report.report_day)
  const before = one.report.last_report_day ? ratingsOn(one.report, one.report.last_report_day) : null
  return !!now && movedUp(now, before).length > 0
}

/** The database's counts with the app's: Kick-off, reports read on this account, reports with a band up, and the rating
 *  bands of the objectives met (the database knows a player's own choice's; the ready-made ones have theirs here).
 *  `pir`: Play It Right's days, null while they can't be read. */
export function badgeCounts({ met_objectives, ...server }: ServerCounts, reports: FamilyReport[], userId: string,
  months?: Record<string, MonthChallenge>, pir?: PlayItRightDays | null): BadgeCounts {
  const bands = new Set(met_objectives.map(o => o.band ?? objectiveBand(o.title)).filter(Boolean))
  const opened = reports.map(one => openedAt(userId, userId, 'report', one.evaluation_id)).filter((at): at is number => at != null)
  const up = reports.filter(wentUp)
  // TRAK-887: the day each band was first met, for All four.
  const firstMet = new Map<string, string>()
  for (const o of met_objectives.filter(o => o.on).sort((a, b) => a.on!.localeCompare(b.on!))) {
    const band = o.band ?? objectiveBand(o.title)
    if (band && !firstMet.has(band)) firstMet.set(band, o.on!)
  }
  // ponytail: a position changed to Goalkeeper opens one more Technical topic, and adds it to some weeks, and no day tells
  // when; a badge the player has opened stays earned. Keep the days in the database if one is ever lost before it's opened.
  const seen = seenBadges(userId)
  const weeksKept = seen.pirweek5 !== undefined ? 5 : seen.pirweek !== undefined ? 1 : 0
  const areas = pir && Object.fromEntries(Object.entries(pir.areas).map(([area, { n, of, on }]) =>
    [`pir${area}`, { open: true, earned_on: on, kept: seen[`pir${area}`] !== undefined, routes: [{ n, of }] }]))
  return {
    ...server, kickoff: 1, pillars: bands.size, up: up.length, report1: opened.length, months: areas ? { ...months, ...areas } : months,
    pirtopics: pir?.topics.length ?? 0, pirbests: pir?.bests.length ?? 0, pirweeks: pir ? Math.max(pir.weeks.length, weeksKept) : 0,
    days: {
      ...server.days, pirtopics: pir?.topics, pirbests: pir?.bests, pirweeks: pir?.weeks,
      pillars: [...firstMet.values()], up: up.map(one => one.report.report_day).sort(),
      report1: opened.sort((a, b) => a - b).map(at => new Date(at).toLocaleDateString('en-CA')),
    },
  }
}

/** TRAK-1021: Play It Right's days for this player: undefined while they load, null when they can't be read. */
function usePlayItRightDays(userId: string | undefined): PlayItRightDays | null | undefined {
  const curriculum = useCurriculum(!!userId)
  const { playedAt, known, saved } = usePlayed(userId)
  const started = useAuth().user?.created_at
  const beaten = useBeaten(userId), player = useTopicPlayer(userId)
  return useMemo(() => {
    // What's already read stays when a later read fails.
    if (curriculum.data && known && beaten.data && player.data) return playItRightDays(curriculum.data, playedAt, beaten.data, player.data,
      weeksSoFar(curriculum.data, started ? new Date(started) : null, player.data, playedAt))
    return curriculum.isError || saved.isError || beaten.isError || player.isError ? null : undefined
  }, [curriculum.data, curriculum.isError, playedAt, known, saved.isError, started, beaten.data, beaten.isError, player.data, player.isError])
}

/** The player's counts, as a section reads them: null for anyone else, with the switch off or consent missing. Reports
 *  that fail to load count for nothing; a failed count read is the section's Retry. Play It Right that fails to load
 *  leaves its badges out, so none earned shows as not earned. */
export function useBadgeCounts(userId: string | undefined, enabled: boolean): SectionRead<BadgeCounts | null> {
  useSeenMarks()
  const on = enabled && !!userId
  const server = useQuery({
    queryKey: ['badge-counts', userId],
    enabled: on,
    queryFn: async () => {
      const [counts, months] = await Promise.all([supabase.rpc('my_badge_counts'), supabase.rpc('my_month_challenges')])
      if (counts.error) throw counts.error
      if (months.error) throw months.error
      return counts.data && { counts: counts.data as unknown as ServerCounts, months: (months.data ?? {}) as unknown as Record<string, MonthChallenge> }
    },
  })
  const reports = useFamilyReports(on ? userId : undefined, true)
  const list = reports.data ?? (reports.isError ? [] : undefined)
  const pir = usePlayItRightDays(on ? userId : undefined)
  const data = !on || server.data === null ? null : server.data && list && pir !== undefined
    ? badgeCounts(server.data.counts, list, userId!, server.data.months, pir) : undefined
  return { data, isError: on && server.isError, isFetching: server.isFetching, refetch: () => server.refetch() }
}

/* TRAK-835: the badges a player has opened, badge → when, on their account (seen-marks.ts). */
const seenKey = (userId: string) => `trak:badges-seen:${userId}`

export function seenBadges(userId: string): Record<string, number> {
  try {
    const seen = JSON.parse(localStorage.getItem(seenKey(userId)) ?? '{}')
    return seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {}
  } catch { return {} }
}

export function markBadgesSeen(userId: string, ids: string[], now = Date.now()) {
  const seen = seenBadges(userId)
  const add = ids.filter(id => seen[id] === undefined)
  if (!add.length) return
  try { localStorage.setItem(seenKey(userId), JSON.stringify({ ...seen, ...Object.fromEntries(add.map(id => [id, now])) })) } catch { return }
  noteSeenWrite(seenKey(userId))
}

/** Home's "New badge": earned and not opened yet. None before anything is seen: what's earned when badges first show
 *  is just there (Kick-off opens once the questions on joining are sent), but for `justEarned`. */
export function freshBadges(seen: Record<string, number>, counts: BadgeCounts, justEarned?: string) {
  const first = !Object.keys(seen).length
  return BADGES.filter(badge => earned(badge, counts) && seen[badge.id] === undefined && (!first || badge.id === justEarned))
}

/** My card's Next up: the three badges with a number to reach that are closest to it. Of the months from January to
 *  September, only the one that's on: another can't be earned today. */
export const nextUp = (counts: BadgeCounts) => badgesIn(counts)
  .filter(badge => !earned(badge, counts) && (badge.count !== 'challenge' || counts.months?.[badge.id]?.open))
  .flatMap(badge => stepsOf(badge, counts).slice(0, 1).map(step => ({ badge, share: step.n / step.of })))
  .sort((a, b) => b.share - a.share).slice(0, 3).map(({ badge }) => badge)
