import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { openedAt } from '@/lib/games/news'
import { movedUp, ratingsOn, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { objectiveBand, type Band } from '@/lib/self-reflection'
import { noteSeenWrite, useSeenMarks } from '@/lib/seen-marks'
import type { SectionRead } from '@/components/player/Section'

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
/** TRAK-887: for each count, the days it went up by one, oldest first (yyyy-mm-dd); a badge whose target is N was
 *  earned on the Nth. A count still at nought has none; a day not known is null. */
export type BadgeDays = Partial<Record<CountKey, (string | null)[]>>
export type BadgeCounts = Record<CountKey, number> & { days?: BadgeDays }

export type Badge = { id: string; set: BadgeSet; count: CountKey; target: number }

const b = (id: string, set: BadgeSet, count: CountKey, target = 1): Badge => ({ id, set, count, target })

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
  b('look1', 'look', 'looks'), b('look3', 'look', 'looks', 3), b('early', 'look', 'early'), b('choice', 'look', 'picks'),
  b('always', 'look', 'always'),
  b('bday', 'moment', 'bday'), b('opener', 'moment', 'opener'), b('moved', 'moment', 'moved'), b('pos3', 'moment', 'pos', 3),
  b('pos4', 'moment', 'pos', 4),
  b('moct', 'month', 'moct', 3), b('mnov', 'month', 'mnov', 8), b('mdec', 'month', 'mdec', 8),
]

export const earned = (badge: Badge, counts: BadgeCounts) => counts[badge.count] >= badge.target
/** The day an earned badge was earned, where it's known: [year, month, day], engraved on the pin's back. */
export function earnedOn(badge: Badge, counts: BadgeCounts): [number, number, number] | undefined {
  const day = earned(badge, counts) ? counts.days?.[badge.count]?.[badge.target - 1] : undefined
  const parts = day?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return parts ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : undefined
}
/** How far along, at most the target ("3 of 5"). */
export const progressOf = (badge: Badge, counts: BadgeCounts) => Math.min(counts[badge.count], badge.target)

/** What my_badge_counts() returns: every count but the app's own, and the objectives met with the band it knows. */
export type ServerCounts = Omit<BadgeCounts, 'kickoff' | 'report1' | 'up' | 'pillars'>
  & { met_objectives: { title: string; band: Band | null; on?: string | null }[] }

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
  const opened = reports.map(one => openedAt(userId, userId, 'report', one.evaluation_id)).filter((at): at is number => at != null)
  const up = reports.filter(wentUp)
  // TRAK-887: the day each band was first met, for All four.
  const firstMet = new Map<string, string>()
  for (const o of met_objectives.filter(o => o.on).sort((a, b) => a.on!.localeCompare(b.on!))) {
    const band = o.band ?? objectiveBand(o.title)
    if (band && !firstMet.has(band)) firstMet.set(band, o.on!)
  }
  return {
    ...server, kickoff: 1, pillars: bands.size, up: up.length, report1: opened.length,
    days: {
      ...server.days, pillars: [...firstMet.values()], up: up.map(one => one.report.report_day).sort(),
      report1: opened.sort((a, b) => a - b).map(at => new Date(at).toLocaleDateString('en-CA')),
    },
  }
}

/** The player's counts, as a section reads them: null for anyone else, with the switch off or consent missing. Reports
 *  that fail to load count for nothing; a failed count read is the section's Retry. */
export function useBadgeCounts(userId: string | undefined, enabled: boolean): SectionRead<BadgeCounts | null> {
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
  const list = reports.data ?? (reports.isError ? [] : undefined)
  const data = !on || server.data === null ? null : server.data && list ? badgeCounts(server.data, list, userId!) : undefined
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
 *  is just there (the welcome shows Kick-off). */
export const freshBadges = (seen: Record<string, number>, counts: BadgeCounts) =>
  Object.keys(seen).length ? BADGES.filter(badge => earned(badge, counts) && seen[badge.id] === undefined) : []

/** My card's Next up: the three badges with a number to reach that are closest to it. */
export const nextUp = (counts: BadgeCounts) => BADGES.filter(badge => badge.target > 1 && !earned(badge, counts))
  .sort((a, b) => progressOf(b, counts) / b.target - progressOf(a, counts) / a.target).slice(0, 3)
