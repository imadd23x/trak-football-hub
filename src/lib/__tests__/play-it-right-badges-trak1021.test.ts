/**
 * TRAK-1021 (Play It Right, new look 12/15, index TRAK-1011): the nine Play It Right badges, on the real topics. Each
 * count comes from topics finished and bests beaten; the safety topics count for nothing; "All" goes by what the player
 * may see, on the day; and a badge once earned stays, whatever a birthday or a new position opens later.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import en from '@/locales/en/badges.json'
import el from '@/locales/el/badges.json'
import { BADGES, badgeCounts, badgesIn, earned, earnedOn, markBadgesSeen, nextUp, stepsOf, type ServerCounts } from '@/lib/badges'
import { loadCurriculum, type Curriculum } from '@/lib/library/curriculum'
import { playItRightDays, weeksSoFar } from '@/lib/play-it-right-badges'
import { weekTopics, type TopicPlayer } from '@/lib/play-it-right-player'

const ME = '10210000-0000-4000-8000-000000000001'
const NINE = ['pirfirst', 'pirten', 'pirbest', 'pirweek', 'pirweek5', 'pirtec', 'pirtac', 'pirphy', 'piratt']
const server: ServerCounts = {
  about: 0, task1: 0, apps: 0, starts: 0, goals: 0, assists: 0, hat: 0, above: 0, homeaway: 0, tr: 0, fullmonth: 0, ever: 0, met: 0,
  hw: 0, hwweek: 0, hwall: 0, looks: 0, early: 0, picks: 0, always: 0, bday: 0, opener: 0, moved: 0, pos: 0, moct: 0, mnov: 0, mdec: 0,
  met_objectives: [],
}
/** Sixteen today and an attacker: every topic but Goalkeeping is open. */
const ADULTISH: TopicPlayer = { born: '2010-05-15', position: null }
const badge = (id: string) => BADGES.find(b => b.id === id)!
/** Counted in the content file on 25 Dec 2026: Technical, Tactical, Physical and Attitude, without safety and Goalkeeping. */
const EXPECTED_ALL = [12, 16, 13, 18], EXPECTED_8 = [8, 7, 8, 12]

let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })
afterEach(() => localStorage.clear())

/** Every round of these topics but the practice, played at noon on `day`. */
const playing = (topics: string[], day: string): [string, string][] => topics.flatMap(id =>
  c.topics.find(t => t.id === id)!.rounds.filter(r => r.type !== 'do').map((r): [string, string] => [r.id, `${day}T12:00:00Z`]))
/** Wednesday 24 February 2027. `started`: the day the account did, for its weeks. */
const TODAY = new Date(2027, 1, 24, 12)
const weeksAgo = (weeks: number) => new Date(2027, 1, 24 - 7 * weeks, 9)
const counts = (played: [string, string][], { beaten = [] as string[], player = ADULTISH, started = null as Date | null } = {}) =>
  badgeCounts(server, [], ME, undefined, playItRightDays(c, new Map(played), beaten, player,
    started ? weeksSoFar(c, started, player, new Map(played), TODAY) : []))
const got = (...args: Parameters<typeof counts>) => { const all = counts(...args); return NINE.filter(id => earned(badge(id), all)) }
/** An area's topics a coach's player can finish: safety left out. */
const area = (id: string, upTo = 99) => c.topics.filter(t => t.area === id && !t.alwaysOpen && !t.keepersOnly && t.minAge <= upTo).map(t => t.id)

describe('TRAK-1021: the nine badges', () => {
  it('are a set of their own after Homework, with their words in English and Greek', () => {
    expect(BADGES.filter(b => b.set === 'pir').map(b => b.id)).toEqual(NINE)
    for (const words of [en, el] as Record<string, string>[]) {
      expect(words.set_pir).toBeTruthy()
      for (const id of NINE) expect([words[`${id}_name`], words[`${id}_how`]].every(Boolean), id).toBe(true)
    }
  })

  it("aren't there while the topics can't be read: nothing earned ever shows as not earned", () => {
    expect(badgesIn(badgeCounts(server, [], ME)).filter(b => b.set === 'pir')).toEqual([])
    expect(nextUp(badgeCounts(server, [], ME)).some(b => b.set === 'pir')).toBe(false)
    expect(badgesIn(counts([])).filter(b => b.set === 'pir')).toHaveLength(9)
  })
})

describe('TRAK-1021: finished topics', () => {
  it('a topic counts when all its rounds but the practice are played, on the day of the last one', () => {
    const rounds = playing(['tec01'], '2027-02-01')
    expect(got(rounds.slice(1))).toEqual([])
    const all = counts([...rounds.slice(1), [rounds[0][0], '2027-02-03T12:00:00Z']])
    expect(earned(badge('pirfirst'), all)).toBe(true)
    expect(earnedOn(badge('pirfirst'), all)).toEqual([2027, 2, 3])
  })

  it('10 topics is earned on the tenth; before that it says how far', () => {
    const nine = playing(area('att').slice(0, 9), '2027-02-01')
    expect(stepsOf(badge('pirten'), counts(nine))).toEqual([{ n: 9, of: 10 }])
    const ten = counts([...nine, ...playing(['tec01'], '2027-02-09')])
    expect(earnedOn(badge('pirten'), ten)).toEqual([2027, 2, 9])
  })

  it('the safety topics count for nothing, and what was played in the old moments neither', () => {
    expect(got([...playing(['phy14', 'phy15', 'att17'], '2027-02-01'), ['c1', '2026-12-01T12:00:00Z']])).toEqual([])
  })
})

describe('TRAK-1021: New best', () => {
  it('is earned by beating a best, not by setting the first', () => {
    expect(got([], { beaten: [] })).toEqual([])
    const all = counts([], { beaten: ['2027-03-09', '2027-03-04'] })
    expect(earnedOn(badge('pirbest'), all)).toEqual([2027, 3, 4])
  })
})

describe('TRAK-1021: full weeks', () => {
  const plan = (week: number) => weekTopics(c, weeksAgo(week - 1), ADULTISH, new Map(), TODAY).map(t => t.id)
  const full = (all: ReturnType<typeof counts>) => stepsOf(badge('pirweek5'), all)[0].n

  it('a week is full when all its topics are finished, however late, on the day of the last', () => {
    const [last, ...rest] = plan(1), started = weeksAgo(6)
    expect(got(playing(rest, '2027-01-14'), { started })).toEqual(['pirfirst'])
    const all = counts([...playing(rest, '2027-01-14'), ...playing([last], '2027-02-23')], { started })
    expect(earnedOn(badge('pirweek'), all)).toEqual([2027, 2, 23])
    expect(stepsOf(badge('pirweek5'), all)).toEqual([{ n: 1, of: 5 }])
  })

  it('this week counts, and the ones still to come do not', () => {
    const two = playing([...plan(1), ...plan(2)], '2027-02-23')
    expect([full(counts(two, { started: weeksAgo(0) })), full(counts(two, { started: weeksAgo(1) }))]).toEqual([1, 2])
  })

  it('5 full weeks is earned on the day the fifth is full', () => {
    const four = playing([1, 2, 3, 4].flatMap(plan), '2027-02-01'), fifth = plan(5).filter(id => ![1, 2, 3, 4].flatMap(plan).includes(id))
    const all = counts([...four, ...playing(fifth, '2027-02-24')], { started: weeksAgo(4) })
    expect(earnedOn(badge('pirweek5'), all)).toEqual([2027, 2, 24])
    expect(earned(badge('pirweek5'), counts(four, { started: weeksAgo(4) }))).toBe(false)
  })

  it('the plan coming round again counts no week twice', () => {
    const first = playing(plan(1), '2026-10-01')
    expect(full(counts(first, { started: weeksAgo(17) }))).toBe(full(counts(first, { started: weeksAgo(18) })))
    expect(full(counts(first, { started: weeksAgo(40) }))).toBe(1)
  })

  it('goes by the week as this player got it: another topic in place of one above their age', () => {
    // Eight years old, in week 6: Crossing and finishing and Press together open later.
    const player: TopicPlayer = { born: '2018-06-01', position: null }, started = weeksAgo(5)
    const mine = weekTopics(c, started, player, new Map(), TODAY).map(t => t.id)
    expect(mine).not.toEqual(plan(6))
    const days = (ids: string[]) => new Map(playing(ids, '2027-02-23'))
    const isFull = (ids: string[]) => playItRightDays(c, days(ids), [], player, [weeksSoFar(c, started, player, days(ids), TODAY)[5]]).weeks.length === 1
    expect([isFull(mine), isFull(plan(6))]).toEqual([true, false])
  })

  it('a goalkeeper needs Goalkeeping too; a player who becomes one keeps a badge they opened', () => {
    const week = playing(plan(1), '2027-02-23'), started = weeksAgo(0), player: TopicPlayer = { ...ADULTISH, position: 'Goalkeeper' }
    expect(got(week, { started })).toContain('pirweek')
    expect(got(week, { started, player })).not.toContain('pirweek')
    expect(got([...week, ...playing(['tec13'], '2027-02-24')], { started, player })).toContain('pirweek')
    markBadgesSeen(ME, ['pirweek'])
    expect(earned(badge('pirweek'), counts(week, { started, player }))).toBe(true)
    expect(earned(badge('pirweek5'), counts(week, { started, player }))).toBe(false)
  })
})

describe('TRAK-1021: all of an area', () => {
  it('is every topic of it the player may see: their age, no safety, Goalkeeping for goalkeepers only', () => {
    const of = (id: string, player: TopicPlayer) => stepsOf(badge(id), counts([], { player }))[0].of
    expect(['pirtec', 'pirtac', 'pirphy', 'piratt'].map(id => of(id, ADULTISH))).toEqual(EXPECTED_ALL)
    expect(of('pirtec', { ...ADULTISH, position: 'Goalkeeper' })).toBe(EXPECTED_ALL[0] + 1)
    // No birth date on file: the youngest age's topics, as maySee() has it.
    expect(['pirtec', 'pirtac', 'pirphy', 'piratt'].map(id => of(id, { born: null, position: null }))).toEqual(EXPECTED_8)
  })

  it('says how far, and is earned on the last one', () => {
    const phy = area('phy')
    expect(stepsOf(badge('pirphy'), counts(playing(phy.slice(1), '2027-02-01')))).toEqual([{ n: phy.length - 1, of: phy.length }])
    const all = counts([...playing(phy.slice(1), '2027-02-01'), ...playing([phy[0]], '2027-02-08')])
    expect([earned(badge('pirphy'), all), earned(badge('pirtec'), all)]).toEqual([true, false])
    expect(earnedOn(badge('pirphy'), all)).toEqual([2027, 2, 8])
  })

  it('stays earned when a birthday opens more topics', () => {
    // Nine years old on 1 Feb 2027, ten from 1 March 2027: Tactical has topics that open at ten.
    const born = '2017-03-01', young = area('tac', 9)
    expect(young.length).toBeLessThan(area('tac', 10).length)
    const all = counts(playing(young, '2027-02-01'), { player: { born, position: null } })
    expect(earnedOn(badge('pirtac'), all)).toEqual([2027, 2, 1])
    // Finished only after the birthday: the newly opened ones are needed too.
    expect(got(playing(young, '2027-03-01'), { player: { born, position: null } })).not.toContain('pirtac')
  })

  it('stays earned when a new position opens Goalkeeping, once the player has opened the badge', () => {
    const tec = playing(area('tec'), '2027-02-01'), keeper = { ...ADULTISH, position: 'Goalkeeper' }
    expect(got(tec, { player: keeper })).not.toContain('pirtec')
    markBadgesSeen(ME, ['pirtec'])
    const all = counts(tec, { player: keeper })
    expect(earned(badge('pirtec'), all)).toBe(true)
    expect(earnedOn(badge('pirtec'), all)).toBeUndefined()
  })
})
