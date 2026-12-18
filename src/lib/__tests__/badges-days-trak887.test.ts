/**
 * TRAK-887 (part 2): the day a badge was earned, engraved on the back of the premium pin. The database gives the days
 * each count went up; the app adds its own (a report opened on this account, a report with a band up, the day each
 * rating band was first met); a badge whose target is N was earned on the Nth day.
 */
import { afterEach, expect, it } from 'vitest'
import { BADGES, badgeCounts, earnedOn, type ServerCounts } from '@/lib/badges'
import { markOpened } from '@/lib/games/news'
import type { FamilyReport, PlayerReport, ReportAssessment } from '@/lib/player-report'

const badge = (id: string) => BADGES.find(b => b.id === id)!
const four = (n: number) => ({ work_rate: null, coachability: null, technical: n, tactical: n, physical: n, attitude: n, scale: 'bands' as const })
const at = (day: string, r: object): ReportAssessment => ({ id: day, day, ...r }) as ReportAssessment
const sent = (day: string, last: string | null, assessments: ReportAssessment[]): FamilyReport => ({
  evaluation_id: `ev-${day}`, sent_at: `${day}T10:00:00Z`, note: '', coachName: null,
  report: { squad_player_id: 'sq', player_name: 'Bukayo Saka', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-11-01',
    report_day: day, last_report_day: last, assessments, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 } } as PlayerReport,
})
const server = (changes: Partial<ServerCounts> = {}): ServerCounts => ({
  about: 0, task1: 0, apps: 0, starts: 0, goals: 0, assists: 0, hat: 0, above: 0, homeaway: 0, tr: 0, fullmonth: 0, ever: 0, met: 0,
  hw: 0, hwweek: 0, hwall: 0, looks: 0, early: 0, picks: 0, always: 0, bday: 0, opener: 0, moved: 0, pos: 0, moct: 0, mnov: 0, mdec: 0,
  met_objectives: [], ...changes,
})

afterEach(() => localStorage.clear())

it('a badge whose target is N was earned on the Nth day; none before it is earned, or with no day known', () => {
  const counts = badgeCounts(server({ starts: 5, tr: 2, goals: 1,
    days: { starts: ['2026-10-04', '2026-10-11', '2026-10-18', '2026-11-01', '2026-11-08'] } }), [], 'me')
  expect(earnedOn(badge('starts5'), counts)).toEqual([2026, 11, 8])
  expect(earnedOn(badge('starts10'), counts)).toBeUndefined()
  expect(earnedOn(badge('train10'), counts)).toBeUndefined()
  expect(earnedOn(badge('goal1'), counts)).toBeUndefined()
  expect(earnedOn(badge('debut'), badgeCounts(server({ apps: 1, days: { apps: [null] } }), [], 'me'))).toBeUndefined()
})

it('the app adds its own days: a report opened here, a report with a band up, the day each band was first met', () => {
  const first = sent('2026-11-01', null, [at('2026-10-20', four(4))])
  const up = sent('2026-12-01', '2026-11-01', [at('2026-10-20', four(4)), at('2026-11-30', four(7))])
  markOpened('me', 'me', 'report', up.evaluation_id, new Date(2026, 11, 3, 20, 0).getTime())
  markOpened('me', 'me', 'report', first.evaluation_id, new Date(2026, 10, 2, 9, 0).getTime())
  const counts = badgeCounts(server({ met: 5, met_objectives: [
    { title: 'Wins their headers', band: 'physical', on: '2026-11-20' },
    { title: 'Wins it back in midfield within 5 seconds', band: null, on: '2026-10-15' },
    { title: 'Plays forward on the half-turn', band: null, on: '2026-12-02' },
    { title: 'Keeps going to the end', band: 'physical', on: '2026-10-01' },
    { title: 'Stays calm after a mistake', band: null, on: '2026-12-10' },
  ] }), [first, up], 'me')
  expect(counts.days?.report1).toEqual(['2026-11-02', '2026-12-03'])
  expect(earnedOn(badge('report1'), counts)).toEqual([2026, 11, 2])
  expect(earnedOn(badge('up'), counts)).toEqual([2026, 12, 1])
  // Physical first on 1 Oct, tactical on 15 Oct, technical on 2 Dec: three bands, so All four isn't earned yet.
  expect(counts.days?.pillars).toEqual(['2026-10-01', '2026-10-15', '2026-12-02'])
  expect(earnedOn(badge('all4'), counts)).toBeUndefined()
})
