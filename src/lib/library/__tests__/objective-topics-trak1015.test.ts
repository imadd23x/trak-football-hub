import { beforeAll, describe, expect, it } from 'vitest'
import { LANGUAGES } from '@/lib/i18n'
import type { ObjectiveKey } from '@/lib/objective-words'
import { PLAYER_OBJECTIVE_LIBRARY } from '@/lib/player-objectives'
import { loadCurriculum, topicById, type Curriculum } from '../curriculum'
import { loadObjectiveTopics, type ObjectiveTopics } from '../objective-topics'

/* TRAK-1015 (Play It Right, new look 4/15): the topics that fit each ready-made objective, and the rules the list keeps. */

const WHY_MAX = 90

let c: Curriculum
let list: ObjectiveTopics
beforeAll(async () => { [c, list] = await Promise.all([loadCurriculum(), loadObjectiveTopics()]) })

const OBJECTIVES = Object.entries(PLAYER_OBJECTIVE_LIBRARY)
  .flatMap(([position, six]) => six.map((_, i) => ({ key: `lib${position}${i}` as ObjectiveKey, position })))

/** Everything wrong with a list, in words. */
function problemsIn(file: ObjectiveTopics): string[] {
  const problems: string[] = []
  for (const { key, position } of OBJECTIVES) {
    const ideas = file[key] ?? []
    if (new Set(ideas.map(i => i.topic)).size !== 3 || ideas.length !== 3) problems.push(`${key} doesn't have three topics`)
    for (const idea of ideas) {
      const topic = topicById(c, idea.topic)
      if (!topic) problems.push(`${key}: ${idea.topic} isn't a topic`)
      else if (topic.homework !== 'anyone') problems.push(`${key}: ${idea.topic} can't be sent to one player`)
      else if (topic.keepersOnly && position !== 'Goalkeeper') problems.push(`${key}: ${idea.topic} is for goalkeepers`)
      for (const { code } of LANGUAGES) {
        const why = idea[code]?.trim() ?? ''
        if (!why) problems.push(`${key}: ${idea.topic} has no ${code} line`)
        if (why.length > WHY_MAX) problems.push(`${key}: ${idea.topic}'s ${code} line is too long`)
      }
      if (!/\byour?\b/i.test(idea.en)) problems.push(`${key}: ${idea.topic}'s line isn't written to the player`)
    }
  }
  for (const key of Object.keys(file)) if (!OBJECTIVES.some(o => o.key === key)) problems.push(`${key} isn't a ready-made objective`)
  return problems
}

describe('TRAK-1015: topics for each ready-made objective', () => {
  it('has three topics for each of the 24, each with its line in every language', () => {
    expect(OBJECTIVES).toHaveLength(24)
    expect(problemsIn(list)).toEqual([])
  })

  it('gives even the youngest player a topic for any objective', () => {
    for (const { key } of OBJECTIVES) expect(list[key]!.some(i => topicById(c, i.topic)!.minAge === 8), key).toBe(true)
  })

  // The guard itself: each break has to be caught.
  it.each<[string, (file: ObjectiveTopics) => void, string]>([
    ['an objective has no list', f => { delete f.libDefender0 }, "libDefender0 doesn't have three topics"],
    ['a topic repeats', f => { f.libDefender0![1].topic = f.libDefender0![0].topic }, "libDefender0 doesn't have three topics"],
    ['a topic is not there', f => { f.libDefender0![0].topic = 'tac99' }, "libDefender0: tac99 isn't a topic"],
    ['a topic is never homework', f => { f.libDefender4![0].topic = 'tec11' }, "libDefender4: tec11 can't be sent to one player"],
    ['a topic goes to the whole squad only', f => { f.libDefender4![0].topic = 'phy08' }, "libDefender4: phy08 can't be sent to one player"],
    ['a topic is a safety one', f => { f.libDefender4![0].topic = 'phy14' }, "libDefender4: phy14 can't be sent to one player"],
    ['Goalkeeping is in another position', f => { f.libAttacker0![0].topic = 'tec13' }, 'libAttacker0: tec13 is for goalkeepers'],
    ['a Greek line is missing', f => { f.libMidfielder3![0].el = ' ' }, 'libMidfielder3: tac01 has no el line'],
    ['a line is too long', f => { f.libMidfielder3![0].en = 'You '.repeat(30) }, "libMidfielder3: tac01's en line is too long"],
    ["a line isn't written to the player", f => { f.libMidfielder3![0].en = 'The next pass is easier.' }, "libMidfielder3: tac01's line isn't written to the player"],
  ])('fails if %s', (_, spoil, problem) => {
    const file = structuredClone(list)
    spoil(file)
    expect(problemsIn(file)).toContain(problem)
  })
})
