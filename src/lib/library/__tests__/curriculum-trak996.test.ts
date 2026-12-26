import { beforeAll, describe, expect, it } from 'vitest'
import { loadCurriculum, maySee, roundById, topicById, topicDone, topicsOf, weekOf, whyBeyondIdea, type Curriculum, type Round, type RoundOf } from '../curriculum'

/* TRAK-996 (Play It Right, new content 1/12): the new topics, and the rules their file has to keep. */

let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })

const filled = (...texts: string[]) => texts.every(text => typeof text === 'string' && text.trim() !== '')

/** A round shows what is best: its first answer, its order, its number, or what to do. */
function hasBest(r: Round): boolean {
  switch (r.type) {
    case 'call': case 'clock': case 'reply': return r.options.length === 3 && r.options.every(o => filled(o.text, o.why))
    case 'pitch': return r.options.length === 3 && r.options.every(o => filled(o.text, o.why)) && r.pitch.spots.length === r.options.length
    case 'fill': return r.words.length === 3 && filled(...r.words) && r.line.includes('___')
    // TRAK-1012: a situation, a question, and two answers that differ, each with a card of its own.
    case 'swipe': return filled(r.ask) && r.scene?.length > 0 && r.scene.every(line => typeof line === 'string' ? filled(line) : filled(line.who, line.say))
      && r.labels.length === 2 && filled(...r.labels) && r.labels[0].trim().toLowerCase() !== r.labels[1].trim().toLowerCase()
      && [true, false].every(side => r.cards.some(card => card.right === side)) && r.cards.every(card => filled(card.text, card.why))
    case 'order': return r.steps.length >= 3 && filled(...r.steps)
    case 'guess': return r.min <= r.answer[0] && r.answer[0] <= r.answer[1] && r.answer[1] <= r.max
    case 'know': return filled(r.action)
    case 'do': return r.steps.length > 0 && filled(...r.steps)
    default: return false
  }
}

/** The first swipe round, to spoil. */
const swipe = (file: Curriculum) => roundById(file, 'tec015')!.round as RoundOf<'swipe'>

/** Everything wrong with a curriculum, in words. */
function problemsIn(file: Curriculum): string[] {
  const rounds = file.topics.flatMap(t => t.rounds)
  const problems: string[] = []
  const seen = new Set<string>()
  for (const { id } of [...file.topics, ...rounds]) {
    if (seen.has(id)) problems.push(`${id} repeats`)
    seen.add(id)
    if (!/^[a-z]{1,3}[0-9]{1,3}$/.test(id)) problems.push(`${id} can't be saved`)
  }
  for (const topic of file.topics) for (const round of topic.rounds) {
    if (round.id.slice(0, -1) !== topic.id) problems.push(`${round.id} isn't ${topic.id}'s`)
    if ((round.type === 'do') !== round.id.endsWith('9')) problems.push(`${round.id}: only practice ends in 9`)
    if (!hasBest(round)) problems.push(`${round.id} has no best answer`)
  }
  file.plan.forEach((week, i) => {
    if (week.week !== i + 1) problems.push(`week ${i + 1} is missing`)
    const topics = week.topics.map(id => file.topics.find(t => t.id === id))
    if (topics.map(t => t?.area).join() !== file.areas.map(a => a.id).join()) problems.push(`week ${week.week} isn't one topic from each area`)
    const again = (week.again ?? []).map(id => file.topics.find(t => t.rounds.some(r => r.id === id)))
    const keepers = week.keepers ? [file.topics.find(t => t.id === week.keepers)] : []
    for (const topic of [...topics, ...again, ...keepers]) {
      if (!topic) problems.push(`week ${week.week} asks for something that isn't there`)
      else if (topic.alwaysOpen) problems.push(`${topic.id} is a safety topic in week ${week.week}`)
    }
    if (keepers.some(t => t && !t.keepersOnly)) problems.push(`week ${week.week}'s goalkeeper topic isn't one`)
  })
  return problems
}

describe('TRAK-996: the curriculum file', () => {
  it('holds 63 topics, 352 rounds and 18 weeks, with nothing wrong', () => {
    expect(c.topics).toHaveLength(63)
    expect(c.topics.flatMap(t => t.rounds)).toHaveLength(352)
    expect(c.plan).toHaveLength(18)
    expect(problemsIn(c)).toEqual([])
  })

  it('keeps the three safety topics open to all and never homework', () => {
    const safety = c.topics.filter(t => t.alwaysOpen)
    expect(safety.map(t => t.name)).toEqual(['Head knocks', 'Heat, sun and storms', 'Ask for help'])
    for (const topic of safety) expect(topic.homework, topic.id).toBe('none')
  })

  it("asks each swipe round's own question, never \"Do it or leave it?\" (TRAK-1012)", () => {
    const rounds = c.topics.flatMap(t => t.rounds).filter(r => r.type === 'swipe')
    expect(rounds).toHaveLength(60)
    expect(rounds.filter(r => /do it/i.test([r.ask, ...r.labels].join())).map(r => r.id)).toEqual([])
  })

  // The guard itself: each break has to be caught.
  it.each<[string, (file: Curriculum) => void, string]>([
    ['a topic id repeats', f => { f.topics[1].id = 'tec01' }, 'tec01 repeats'],
    ['a round id repeats', f => { f.topics[0].rounds[1].id = 'tec011' }, 'tec011 repeats'],
    ['a round has no best answer', f => { const r = f.topics[0].rounds[0]; if (r.type === 'call') r.options[0].text = '' }, 'tec011 has no best answer'],
    ['a safety topic is in the plan', f => { f.plan[0].topics[2] = 'phy14' }, 'phy14 is a safety topic in week 1'],
    ['a safety round comes back in a week', f => { f.plan[1].again = ['att171'] }, 'att17 is a safety topic in week 2'],
    ['a swipe round has no question', f => { swipe(f).ask = ' ' }, 'tec015 has no best answer'],
    ['a swipe round has no situation', f => { swipe(f).scene = [] }, 'tec015 has no best answer'],
    ["a swipe round's situation is empty", f => { swipe(f).scene = [''] }, 'tec015 has no best answer'],
    ['the two answers are the same', f => { swipe(f).labels = ['Yes', 'yes '] }, 'tec015 has no best answer'],
    ['every card has the same answer', f => { swipe(f).cards.forEach(card => { card.right = true }) }, 'tec015 has no best answer'],
  ])('fails if %s', (_, spoil, problem) => {
    const file = structuredClone(c)
    spoil(file)
    expect(problemsIn(file)).toContain(problem)
  })
})

describe('TRAK-996: asking for content', () => {
  it('finds a topic and a round by id, and nothing for an id that is not there', () => {
    expect(topicById(c, 'tec05')?.name).toBe('First touch')
    expect(roundById(c, 'tec011')).toMatchObject({ topic: { id: 'tec01' }, round: { title: 'Crowded midfield' } })
    expect(topicById(c, 'c1')).toBeUndefined()
    expect(roundById(c, 'tec01')).toBeUndefined()
    expect(roundById(c, undefined)).toBeUndefined()
  })

  it("lists an area's topics", () => {
    expect(c.areas.map(a => [a.name, topicsOf(c, a.id).length])).toEqual([['Technical', 13], ['Tactical', 16], ['Physical', 15], ['Attitude', 19]])
  })

  it("gives a week's four topics, with the goalkeeper's and the rounds worth another go where it has them", () => {
    const first = weekOf(c, 1)!
    expect(first.topics.map(t => t.id)).toEqual(['tec05', 'tac01', 'phy01', 'att02'])
    expect(first.keepers?.id).toBe('tec13')
    expect(first.again).toEqual([])
    const second = weekOf(c, 2)!
    expect(second.keepers).toBeUndefined()
    expect(second.again.map(r => r.id)).toEqual(['tac011', 'att022'])
    expect(weekOf(c, 19)).toBeUndefined()
  })
})

describe('TRAK-996: which topics a player sees', () => {
  const seen = (age: number | null, position: string | null = null) => c.topics.filter(t => maySee(t, { age, position }))

  it('shows topics from their own age down, and the rest as they grow', () => {
    const heading = topicById(c, 'tec11')! // from 12
    expect(maySee(heading, { age: 11, position: null })).toBe(false)
    expect(maySee(heading, { age: 12, position: null })).toBe(true)
    expect(seen(17, 'Goalkeeper')).toHaveLength(63)
  })

  it('shows only the topics for age 8 with no date of birth on file, and the same to anyone younger', () => {
    expect(seen(null).every(t => t.minAge === 8)).toBe(true)
    expect(seen(null)).toHaveLength(38) // 39 from age 8, less Goalkeeping
    expect(seen(6)).toEqual(seen(null))
  })

  it('shows Goalkeeping only to a goalkeeper', () => {
    const goalkeeping = topicById(c, 'tec13')!
    expect(maySee(goalkeeping, { age: 14, position: 'Goalkeeper' })).toBe(true)
    for (const position of ['Defender', 'Midfielder', 'Attacker', null]) expect(maySee(goalkeeping, { age: 14, position })).toBe(false)
  })
})

describe('TRAK-1017: what a topic\'s own page needs', () => {
  it('is done once every round but the practice is played', () => {
    const topic = topicById(c, 'tec05')!, ids = topic.rounds.map(r => r.id), practice = topic.rounds.find(r => r.type === 'do')!.id
    expect(topicDone(topic, new Set(ids))).toBe(true)
    expect(topicDone(topic, new Set(ids.filter(id => id !== practice)))).toBe(true)
    expect(topicDone(topic, new Set(ids.slice(1)))).toBe(false)
    expect(topicDone(topic, new Set())).toBe(false)
  })

  it('never says the idea a second time in why it matters', () => {
    const words = (s: string) => s.toLowerCase().replace(/[^a-z' ]/g, '').trim()
    for (const topic of c.topics) expect(words(whyBeyondIdea(topic)), topic.id).not.toContain(words(topic.idea))
    expect(whyBeyondIdea(topicById(c, 'tec05')!)).toBe(topicById(c, 'tec05')!.why)
    // After it, before it, and nothing more than it.
    expect(whyBeyondIdea(topicById(c, 'att17')!)).toBe('It is never your fault.')
    expect(whyBeyondIdea(topicById(c, 'phy14')!)).toBe('After a knock to the head, the player is often the last one to know something is wrong.')
    expect(whyBeyondIdea(topicById(c, 'att19')!)).toBe('')
  })
})
