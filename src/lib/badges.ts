import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { openedAt } from '@/lib/games/news'
import { movedUp, ratingsOn, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { objectiveBand, type Band } from '@/lib/self-reflection'
import { useSeenMarks } from '@/lib/seen-marks'

/* TRAK-834 (IDP 24/27, index TRAK-810; spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the player's badges.
   43 in 8 sets (the v7 mockup's; the plan said 42), each earned by a count the player can already see; none compares
   two players. The database counts what it holds (my_badge_counts(), the player only, with the badges switch on and
   consent in place); the app adds Kick-off (Trak is open), a report read and a band up since the last report (from
   the reports it shows), and the rating bands of the objectives met. Private to the player: no new consent purpose.
   Words in badges.json. */

export const BADGE_SETS = ['start', 'match', 'train', 'obj', 'hw', 'look', 'moment', 'month'] as const
export type BadgeSet = typeof BADGE_SETS[number]

export type CountKey = 'kickoff' | 'about' | 'task1' | 'report1' | 'apps' | 'starts' | 'goals' | 'assists' | 'hat' | 'above'
  | 'homeaway' | 'tr' | 'fullmonth' | 'ever' | 'met' | 'pillars' | 'up' | 'hw' | 'hwweek' | 'hwall' | 'looks' | 'early'
  | 'picks' | 'always' | 'bday' | 'opener' | 'moved' | 'pos' | 'moct' | 'mnov' | 'mdec'
export type BadgeCounts = Record<CountKey, number>

/** `number`: the badge shows its target as its mark (5 starts, 25 matches). */
export type Badge = { id: string; set: BadgeSet; count: CountKey; target: number; number?: true }

const b = (id: string, set: BadgeSet, count: CountKey, target = 1, number?: true): Badge => ({ id, set, count, target, ...(number && { number }) })

export const BADGES: readonly Badge[] = [
  b('kickoff', 'start', 'kickoff'), b('about', 'start', 'about'), b('task1', 'start', 'task1'), b('report1', 'start', 'report1'),
  b('debut', 'match', 'apps'), b('starts5', 'match', 'starts', 5, true), b('starts10', 'match', 'starts', 10, true),
  b('apps25', 'match', 'apps', 25, true), b('apps50', 'match', 'apps', 50, true), b('goal1', 'match', 'goals'),
  b('assist1', 'match', 'assists'), b('hat', 'match', 'hat'), b('above3', 'match', 'above', 3), b('homeaway', 'match', 'homeaway', 5),
  b('train10', 'train', 'tr', 10, true), b('train25', 'train', 'tr', 25, true), b('train50', 'train', 'tr', 50, true),
  b('train100', 'train', 'tr', 100, true), b('fullmonth', 'train', 'fullmonth'), b('ever', 'train', 'ever'),
  b('obj1', 'obj', 'met'), b('obj3', 'obj', 'met', 3, true), b('obj5', 'obj', 'met', 5, true), b('all4', 'obj', 'pillars', 4),
  b('up', 'obj', 'up'),
  b('hw1', 'hw', 'hw'), b('hwweek', 'hw', 'hwweek'), b('hw10', 'hw', 'hw', 10, true), b('hw25', 'hw', 'hw', 25, true), b('hwall', 'hw', 'hwall'),
  b('look1', 'look', 'looks'), b('look3', 'look', 'looks', 3, true), b('early', 'look', 'early'), b('choice', 'look', 'picks'),
  b('always', 'look', 'always'),
  b('bday', 'moment', 'bday'), b('opener', 'moment', 'opener'), b('moved', 'moment', 'moved'), b('pos3', 'moment', 'pos', 3),
  b('pos4', 'moment', 'pos', 4),
  b('moct', 'month', 'moct', 3), b('mnov', 'month', 'mnov', 8), b('mdec', 'month', 'mdec', 8),
]

export const earned = (badge: Badge, counts: BadgeCounts) => counts[badge.count] >= badge.target
/** How far along, at most the target ("3 of 5"). */
export const progressOf = (badge: Badge, counts: BadgeCounts) => Math.min(counts[badge.count], badge.target)

/** What my_badge_counts() returns: every count but the app's own, and the objectives met with the band it knows. */
export type ServerCounts = Omit<BadgeCounts, 'kickoff' | 'report1' | 'up' | 'pillars'> & { met_objectives: { title: string; band: Band | null }[] }

/** A report whose ratings went up a band (a stage) since the report before, as its story shows it. */
const wentUp = (one: FamilyReport) => {
  const now = ratingsOn(one.report, one.report.report_day)
  const before = one.report.last_report_day ? ratingsOn(one.report, one.report.last_report_day) : null
  return !!now && movedUp(now, before).length > 0
}

/** The database's counts with the app's: Kick-off, reports read on this account, reports with a band up, and the rating
 *  bands of the objectives met (the database knows a player's own choice's; the ready-made ones have theirs here). */
export function badgeCounts({ met_objectives, ...server }: ServerCounts, reports: FamilyReport[], userId: string): BadgeCounts {
  const bands = new Set(met_objectives.map(o => o.band ?? objectiveBand(o.title)).filter(Boolean))
  return {
    ...server, kickoff: 1, pillars: bands.size, up: reports.filter(wentUp).length,
    report1: reports.filter(one => openedAt(userId, userId, 'report', one.evaluation_id) != null).length,
  }
}

/** The player's counts; null for anyone else, with the switch off or consent missing; undefined while they're read. */
export function useBadgeCounts(userId: string | undefined, enabled: boolean): BadgeCounts | null | undefined {
  useSeenMarks()
  const on = enabled && !!userId
  const server = useQuery({
    queryKey: ['badge-counts', userId],
    enabled: on,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_badge_counts')
      if (error) throw error
      return data as unknown as ServerCounts | null
    },
  })
  const reports = useFamilyReports(on ? userId : undefined, true)
  if (!on || server.isError || server.data === null) return null
  // Reports that failed to load count for nothing; the rest still shows.
  const list = reports.data ?? (reports.isError ? [] : undefined)
  if (!server.data || !list) return undefined
  return badgeCounts(server.data, list, userId)
}
