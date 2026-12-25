import { beforeAll, describe, expect, it } from 'vitest'
import { loadCurriculum, topicById, type Curriculum } from '@/lib/library/curriculum'
import { PARTS } from '@/lib/library/play-it-right'
import { homeworkTitle, sendable, squadAs, squadWeek, stillOpen, topicIdeas } from '@/lib/play-it-right-homework'

/* TRAK-1003 (Play It Right, new look 11/15): which topics New task offers a coach, and which it never sends. */

let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })

const topic = (id: string) => topicById(c, id)!
const ids = (ideas: { topic: { id: string } }[]) => ideas.map(i => i.topic.id)
const U16 = { age: 15, position: 'Midfielder' }
const KEEPER = { age: 15, position: 'Goalkeeper' }

describe('TRAK-1003: the squad\'s week', () => {
  it('counts weeks from the season plan\'s first day, Monday to Monday, and goes round after 18', () => {
    // 7 Sep 2026 is a Monday.
    expect(squadWeek('2026-09-07', '2026-09-07')).toBe(1)
    expect(squadWeek('2026-09-07', '2026-09-13')).toBe(1)
    expect(squadWeek('2026-09-07', '2026-09-14')).toBe(2)
    expect(squadWeek('2026-09-07', '2027-01-10')).toBe(18)
    expect(squadWeek('2026-09-07', '2027-01-11')).toBe(1)
  })

  it('is week 1 with no season plan, and before the season starts', () => {
    expect(squadWeek(null, '2026-12-25')).toBe(1)
    expect(squadWeek('2027-02-01', '2026-12-25')).toBe(1)
  })
})

describe('TRAK-1003: who a topic can go to', () => {
  it('never offers the five that are never homework', () => {
    for (const id of ['tec11', 'tec12', 'phy14', 'phy15', 'att17']) {
      expect(sendable(topic(id), U16, false), id).toBe(false)
      expect(sendable(topic(id), U16, true), id).toBe(false)
    }
  })

  it('keeps a whole-squad topic from one player', () => {
    expect(sendable(topic('phy08'), U16, false)).toBe(true)
    expect(sendable(topic('phy08'), U16, true)).toBe(false)
  })

  it('sends Goalkeeping to a goalkeeper only, never to a squad', () => {
    expect(sendable(topic('tec13'), KEEPER, true)).toBe(true)
    expect(sendable(topic('tec13'), U16, true)).toBe(false)
    expect(sendable(topic('tec13'), squadAs([15, 15]), false)).toBe(false)
  })

  it('leaves out a topic above the age, and reads a squad as its youngest player', () => {
    expect(topic('tac14').minAge).toBe(12)
    expect(sendable(topic('tac14'), { age: 11, position: null }, true)).toBe(false)
    expect(sendable(topic('tac14'), { age: 12, position: null }, true)).toBe(true)
    expect(squadAs([14, 11, 13])).toEqual({ age: 11, position: null })
    // An age not on file counts as the youngest; so does a squad with nobody on it.
    expect(squadAs([14, null]).age).toBeNull()
    expect(squadAs([]).age).toBeNull()
    expect(sendable(topic('tac14'), squadAs([14, null]), false)).toBe(false)
  })

  it('can send every topic\'s rounds: 3 to 9, each the topic\'s id and one digit', () => {
    for (const t of c.topics) {
      expect(t.rounds.length, t.id).toBeGreaterThanOrEqual(3)
      expect(t.rounds.length, t.id).toBeLessThanOrEqual(9)
      expect(new Set(t.rounds.map(r => r.id)).size, t.id).toBe(t.rounds.length)
      for (const r of t.rounds) expect(r.id, t.id).toMatch(new RegExp(`^${t.id}[1-9]$`))
    }
  })
})

describe('TRAK-1003: the topics New task suggests', () => {
  it('gives a squad the four of its week', () => {
    expect(ids(topicIdeas(c, 1, squadAs([15, 16]), false))).toEqual(['tec05', 'tac01', 'phy01', 'att02'])
    // Each with the topic's own line.
    expect(topicIdeas(c, 1, squadAs([15]), false)[0]!.why).toBe(topic('tec05').idea)
  })

  it('leaves out of a squad\'s week what its youngest is too young for, and what is never homework', () => {
    // Week 6: tec10 is from 10, tac14 from 12.
    expect(ids(topicIdeas(c, 6, squadAs([15, 9]), false))).toEqual(['phy11', 'att08'])
    // Week 11: tec11 (Heading) is never homework; phy10 goes to a whole squad from 13.
    expect(ids(topicIdeas(c, 11, squadAs([15]), false))).toEqual(['tac09', 'phy10', 'att11'])
  })

  it('gives one player the three of their objective, each with its line', () => {
    const fits = [{ topic: 'tac01', why: 'You see the runner early.' }, { topic: 'tec04', why: 'Your pass is safe.' }, { topic: 'phy01', why: 'Your first steps.' }]
    expect(topicIdeas(c, 6, U16, true, fits).map(i => [i.topic.id, i.why])).toEqual([
      ['tac01', 'You see the runner early.'], ['tec04', 'Your pass is safe.'], ['phy01', 'Your first steps.']])
  })

  it('leaves out a suggestion above the player\'s age, and the next one takes its place', () => {
    const fits = [{ topic: 'tac14', why: 'a' }, { topic: 'tec04', why: 'b' }, { topic: 'phy01', why: 'c' }]
    // Week 1's first topic that isn't already there comes in third.
    expect(ids(topicIdeas(c, 1, { age: 10, position: 'Defender' }, true, fits))).toEqual(['tec04', 'phy01', 'tec05'])
  })

  it('gives a player with no ready-made objective this week\'s, a goalkeeper Goalkeeping first, never a whole-squad one', () => {
    expect(ids(topicIdeas(c, 1, U16, true))).toEqual(['tec05', 'tac01', 'phy01', 'att02'])
    expect(ids(topicIdeas(c, 1, KEEPER, true))).toEqual(['tec13', 'tec05', 'tac01', 'phy01', 'att02'])
    // Week 5 has phy08 (whole squad only).
    expect(ids(topicIdeas(c, 5, U16, true))).toEqual(['tec06', 'tac08', 'att10'])
  })
})

describe('TRAK-1003: a topic still open, and the sent list\'s title', () => {
  const open = [{ part: 'tec05', squad_player_id: null }, { part: 'tac01', squad_player_id: 'sp-1' }]

  it('is open for a player when it went to them or to their squad, and for the squad only when it went to the squad', () => {
    expect(stillOpen(open, 'tec05', null)).toBe(true)
    expect(stillOpen(open, 'tec05', 'sp-1')).toBe(true)
    expect(stillOpen(open, 'tac01', 'sp-1')).toBe(true)
    expect(stillOpen(open, 'tac01', 'sp-2')).toBe(false)
    expect(stillOpen(open, 'tac01', null)).toBe(false)
    expect(stillOpen(open, 'phy01', null)).toBe(false)
  })

  it('reads a topic\'s title as sent, since no topic has an old part\'s name', () => {
    const other = (part: { name: string }) => ({ ...part, name: 'ANOTHER LANGUAGE' }) as never
    for (const t of c.topics) {
      expect(PARTS.some(p => p.name === t.name), t.name).toBe(false)
      expect(homeworkTitle(`Play It Right: ${t.name}`, other)).toBe(`Play It Right: ${t.name}`)
    }
    expect(homeworkTitle('Play It Right: Match day', other)).toBe('Play It Right: ANOTHER LANGUAGE')
  })
})
