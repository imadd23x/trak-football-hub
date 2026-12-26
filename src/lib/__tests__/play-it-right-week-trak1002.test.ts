/**
 * TRAK-1002 (Play It Right, new look 7/15, index TRAK-1011): the topics of a player's week, and the stations every
 * topic sits under. A topic above their age gives way to the next of its area they may see and hadn't played when the
 * week started, and that one stays in the week once it's played. Read from the real curriculum.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { loadCurriculum, maySee, topicById, type Curriculum } from '@/lib/library/curriculum'
import { STATIONS } from '@/lib/library/play-it-right-stations'
import { weekTopics } from '@/lib/play-it-right-player'

let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })

/** Wednesday 23 December 2026; the week started on Monday 21. */
const TODAY = new Date(2026, 11, 23, 12)
/** An account whose plan is at this week today. */
const inWeek = (week: number) => new Date(2026, 11, 23 - 7 * (week - 1), 9)
const born = (age: number) => `${2026 - age}-01-01`
const at = (day: number) => new Date(2026, 11, day, 12).toISOString()
/** Each of these topics' rounds but its practice, played on this day of December. */
const played = (day: number, ...ids: string[]) =>
  ids.flatMap(id => topicById(c, id)!.rounds.filter(r => r.type !== 'do').map((r): [string, string] => [r.id, at(day)]))
const week = (n: number, age: number | null, position: string | null = 'Midfielder', plays: [string, string][] = [], today = TODAY) =>
  weekTopics(c, inWeek(n), { born: age === null ? null : born(age), position }, new Map(plays), today).map(t => t.id)

describe('TRAK-1002: a player\'s week', () => {
  it('is the plan\'s four, one of each area; a new player starts at week 1', () => {
    expect(week(1, 15)).toEqual(['tec05', 'tac01', 'phy01', 'att02'])
    expect(week(18, 15)).toEqual(['tec10', 'tac03', 'phy08', 'att19'])
    // After week 18 the plan goes round again.
    expect(week(19, 15)).toEqual(week(1, 15))
    expect(weekTopics(c, null, { born: born(15), position: null }, new Map(), TODAY).map(t => t.id)).toEqual(['tec05', 'tac01', 'phy01', 'att02'])
  })

  it('gives a goalkeeper Goalkeeping as a fifth topic, first, in the weeks that have it', () => {
    expect(week(3, 15, 'Goalkeeper')).toEqual(['tec13', 'tec07', 'tac02', 'phy03', 'att07'])
    expect(week(2, 15, 'Goalkeeper')).toHaveLength(4)
    expect(week(3, 15)).toHaveLength(4)
  })

  it('gives the next topic of the area in place of one above their age, and it stays once played', () => {
    // Week 6 has Crossing and finishing (10 and up) and Press together (12 and up); this player is 8.
    const young = week(6, 8)
    expect(young[0]).toBe('tec01')
    expect(young.slice(2)).toEqual(['phy11', 'att08'])
    expect(young.map(id => id.slice(0, 3))).toEqual(['tec', 'tac', 'phy', 'att'])
    // Played this week: still there. Played before this week: the next one.
    expect(week(6, 8, null, played(22, 'tec01'))[0]).toBe('tec01')
    expect(week(6, 8, null, played(19, 'tec01'))[0]).toBe('tec02')
    // Half played before this week is not played.
    expect(week(6, 8, null, played(19, 'tec01').slice(1))[0]).toBe('tec01')
    // On the Monday itself, from its first minute.
    expect(week(6, 8, null, played(19, 'tec01').map(([id]) => [id, new Date(2026, 11, 21).toISOString()]))[0]).toBe('tec01')
  })

  it('has never fewer than four, each once and each one they may see, at any age, even with everything played', () => {
    const everything = played(1, ...c.topics.map(t => t.id))
    for (const plays of [[], everything]) for (const age of [null, 8, 9, 10, 11, 12, 13, 14, 15, 17]) for (const position of ['Goalkeeper', 'Defender', null]) for (let n = 1; n <= 18; n++) {
      const ids = week(n, age, position, plays), topics = ids.map(id => topicById(c, id)!)
      const said = `week ${n}, age ${age}, ${position}`
      expect(new Set(ids).size, said).toBe(position === 'Goalkeeper' && [1, 3, 5].includes(n) ? 5 : 4)
      expect(topics.filter(t => !maySee(t, { age, position }) || t.alwaysOpen).map(t => t.id), said).toEqual([])
    }
  })

  it('keeps their age as it was on Monday, so a birthday changes nothing until the next week', () => {
    // 10 on the Wednesday: Crossing and finishing waits for a week that starts after it.
    const turns = (today: Date) => weekTopics(c, inWeek(6), { born: '2016-12-23', position: null }, new Map(), today).map(t => t.id)
    expect(turns(TODAY)[0]).toBe('tec01')
    expect(turns(new Date(2026, 11, 27, 12))[0]).toBe('tec01')
  })
})

describe('TRAK-1002: the stations', () => {
  it('has every topic under one station of its own area, six to an area, named in both languages', async () => {
    const all = Object.entries(STATIONS).flatMap(([area, stations]) => stations.flatMap(s => s.topics.map(id => [area, id])))
    expect(all.map(([, id]) => id).sort()).toEqual(c.topics.map(t => t.id).sort())
    expect(all.filter(([area, id]) => topicById(c, id)!.area !== area)).toEqual([])
    for (const language of ['en', 'el']) {
      const { station } = (await import(`../../locales/${language}/playItRight.json`)).default as { station: Record<string, string> }
      for (const stations of Object.values(STATIONS)) {
        expect(stations).toHaveLength(6)
        expect(stations.filter(s => !station[s.id]).map(s => s.id)).toEqual([])
      }
    }
  })
})
