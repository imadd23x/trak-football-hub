/**
 * TRAK-834 (IDP 24/27, index TRAK-810): the badge list and the app's side of the counts. 43 badges in 8 sets (the v7
 * mockup's), each with its words in English and Greek; the database's counts plus Kick-off, the reports read, the
 * reports with a band up and the rating bands of the objectives met; the badges seen ride with the account's seen marks.
 */
import { afterEach, describe, expect, it } from 'vitest'
import en from '@/locales/en/badges.json'
import el from '@/locales/el/badges.json'
import { BADGES, BADGE_SETS, badgeCounts, earned, progressOf, type ServerCounts } from '@/lib/badges'
import { markOpened } from '@/lib/games/news'
import { mergeFor } from '@/lib/seen-marks'
import type { FamilyReport, PlayerReport, ReportAssessment } from '@/lib/player-report'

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

describe('TRAK-834: the badge list', () => {
  it('43 badges in 8 sets, the nine months of TRAK-848 and the nine of TRAK-1021, each once, every one with its words in English and Greek', () => {
    expect(BADGES).toHaveLength(61)
    expect(new Set(BADGES.map(b => b.id)).size).toBe(61)
    expect(BADGE_SETS.map(set => BADGES.filter(b => b.set === set).length)).toEqual([4, 10, 6, 5, 5, 9, 5, 5, 12])
    for (const words of [en, el] as Record<string, string>[]) {
      for (const set of BADGE_SETS) expect(words[`set_${set}`]).toBeTruthy()
      for (const badge of BADGES) expect([words[`${badge.id}_name`], words[`${badge.id}_how`]].every(Boolean)).toBe(true)
    }
    expect(Object.keys(el).sort()).toEqual(Object.keys(en).sort())
  })

  it('a badge is earned at its target; progress stops there', () => {
    const five = BADGES.find(b => b.id === 'starts5')!, ten = BADGES.find(b => b.id === 'starts10')!
    const atFive = badgeCounts(server({ starts: 5 }), [], 'me'), atTwelve = badgeCounts(server({ starts: 12 }), [], 'me')
    expect([earned(five, atFive), earned(ten, atFive), progressOf(ten, atFive)]).toEqual([true, false, 5])
    expect(progressOf(five, atTwelve)).toBe(5)
  })
})

describe('TRAK-834: the app adds what it knows', () => {
  it('Kick-off once Trak is open; a report read on this account; a report with a band up since the one before', () => {
    const first = sent('2026-11-01', null, [at('2026-10-20', four(4))])
    const up = sent('2026-12-01', '2026-11-01', [at('2026-10-20', four(4)), at('2026-11-30', four(7))])
    const same = sent('2026-12-15', '2026-12-01', [at('2026-11-30', four(7)), at('2026-12-14', four(8))])
    expect(badgeCounts(server(), [first, up, same], 'me')).toMatchObject({ kickoff: 1, report1: 0, up: 1 })
    markOpened('me', 'me', 'report', up.evaluation_id)
    expect(badgeCounts(server(), [first, up, same], 'me').report1).toBe(1)
    expect(badgeCounts(server(), [first, up, same], 'someone-else').report1).toBe(0)
  })

  it('the rating bands of the objectives met: the player’s own choice’s from the database, a ready-made one’s from the list, none for the coach’s own words', () => {
    const counts = badgeCounts(server({ met: 4, met_objectives: [
      { title: 'Wins their headers', band: 'physical' }, { title: 'Wins it back in midfield within 5 seconds', band: null },
      { title: 'Plays forward on the half-turn', band: null }, { title: 'Stays calm after a mistake', band: null },
    ] }), [], 'me')
    // libMidfielder0 is tactical, libMidfielder1 technical: physical, tactical, technical.
    expect(counts.pillars).toBe(3)
    expect(counts.met).toBe(4)
    expect('met_objectives' in counts).toBe(false)
  })

  it('the badges seen ride with the account, the first time seen kept', () => {
    const merge = mergeFor('trak:badges-seen:98340000-0000-0000-0000-000000000020')!
    expect(merge({ kickoff: 200, debut: 300 }, { kickoff: 100 })).toEqual({ kickoff: 100, debut: 300 })
    expect(mergeFor('trak:badges-other:98340000-0000-0000-0000-000000000020')).toBeNull()
  })
})
