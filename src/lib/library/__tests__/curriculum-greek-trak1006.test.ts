/**
 * TRAK-1006 (Play It Right, new look 14/15, index TRAK-1011): the topics in Greek. Every topic, round and practice has its
 * Greek (the first test lists every id that hasn't); what isn't words is the English file's; a word with no Greek shows
 * in English.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import ENGLISH from '../curriculum.json'
import GREEK from '../curriculum.el.json'
import PRACTICES from '../practices.json'
import PRACTICES_EL from '../practices.el.json'
import { curriculumIn, loadCurriculum, topicById, whyBeyondIdea, type Curriculum, type Round, type Topic } from '../curriculum'

let en: Curriculum
let el: Curriculum
beforeAll(async () => { [en, el] = await Promise.all([loadCurriculum(), loadCurriculum('el')]) })

type Words = Record<string, string>
const NOT_WORDS = new Set(['id', 'code', 'area', 'type', 'homework', 'view', 'moves', 'english'])
/** Every word of a topic or a round, by where it is: "options.0.text". */
function wordsOf(item: object, path = ''): Words {
  return Object.assign({}, ...Object.entries(item).map(([key, value]) =>
    key === 'rounds' || NOT_WORDS.has(key) ? {} : typeof value === 'string' ? { [path + key]: value }
      : value && typeof value === 'object' ? wordsOf(value, `${path}${key}.`) : {}))
}
const all = (c: Curriculum): [string, Topic | Round][] => c.topics.flatMap(t => [[t.id, t], ...t.rounds.map((r): [string, Round] => [r.id, r])])
const pairs = () => all(en).map(([id, item], i) => ({ id, item, en: wordsOf(item), el: wordsOf(all(el)[i][1]) }))

describe('TRAK-1006: the topics in Greek', () => {
  it('has Greek for every word of every topic, round and practice, and no English left in it', () => {
    const missing = pairs().flatMap(({ id, en, el }) => Object.keys(en).filter(at => !/[Ͱ-Ͽ]/.test(el[at]) && /[a-z]/i.test(en[at])).map(at => `${id} ${at}`))
    expect(missing).toEqual([])
    const latin = pairs().flatMap(({ id, el }) => Object.entries(el).filter(([, words]) => /[a-z]/i.test(words.replace(/Trak/g, ''))).map(([at, words]) => `${id} ${at}: ${words}`))
    expect(latin).toEqual([])
    expect(el.tacticalNote).toMatch(/[Ͱ-Ͽ]/)
  })

  it('has nothing in it the topics no longer have', () => {
    expect(Object.keys(GREEK.topics)).toEqual(ENGLISH.topics.map(t => t.id))
    expect(Object.keys(GREEK.rounds)).toEqual(ENGLISH.topics.flatMap(t => t.rounds.map(r => r.id)))
    for (const { id, en, el } of pairs()) expect(Object.keys(el), id).toEqual(Object.keys(en))
    const own = { ...GREEK.topics, ...GREEK.rounds } as Record<string, object>
    for (const { id, en } of pairs()) expect(Object.keys(wordsOf(own[id])).sort(), id).toEqual(Object.keys(en).sort())
  })

  it('leaves everything that is not words as it is: ages, numbers, spots, which card goes where, the plan', () => {
    const bare = (c: Curriculum) => JSON.parse(JSON.stringify(c, (key, value) =>
      key === 'english' || key === 'tacticalNote' || (typeof value === 'string' && !NOT_WORDS.has(key) && !/^(tec|tac|phy|att)\d+$/.test(value)) ? undefined : value))
    expect(bare(el)).toEqual(bare(en))
    for (const { id, en, el } of pairs()) for (const at of Object.keys(en)) {
      expect(el[at].match(/\d+/g)?.sort() ?? [], `${id} ${at}`).toEqual(en[at].match(/\d+/g)?.sort() ?? [])
    }
  })

  it('Finish the line has one gap and three different words, and no two answers of a round read the same', () => {
    for (const round of el.topics.flatMap(t => t.rounds)) {
      const same = (words: string[]) => expect(new Set(words).size, round.id).toBe(words.length)
      if (round.type === 'fill') { expect(round.line.split('___'), round.id).toHaveLength(2); same(round.words) }
      if ('options' in round) same(round.options.map(o => o.text))
      if (round.type === 'swipe') { same(round.labels); same(round.cards.map(card => card.text)) }
      if ('steps' in round) same(round.steps)
    }
    expect(new Set(el.topics.map(t => t.name)).size).toBe(el.topics.length)
  })

  it("a topic's idea fits the coach's line on why it helps, which starts as it (90 letters, as the database checks)", () => {
    expect(el.topics.filter(t => t.idea.length > 90).map(t => t.id)).toEqual([])
  })

  it('why it matters leaves out the idea said again, for the same topics as in English', () => {
    for (const topic of en.topics) expect(!whyBeyondIdea(topicById(el, topic.id)!), topic.id).toBe(!whyBeyondIdea(topic))
  })

  it('shows English where a word, a round or a whole topic has no Greek', () => {
    const some = curriculumIn(en, { tacticalNote: 'Σ', topics: { tec05: { name: 'Κοντρόλ', good: ['ναι'] } }, rounds: { tec051: { options: [{ text: 'Α' }] } } })
    const topic = topicById(some, 'tec05')!
    const was = topicById(en, 'tec05')!
    expect(topic).toMatchObject({ name: 'Κοντρόλ', english: was.name, idea: was.idea, good: ['ναι', ...was.good.slice(1)] })
    const [round, before] = [topic.rounds[0], was.rounds[0]] as Extract<Round, { type: 'clock' }>[]
    expect(round.options).toEqual([{ text: 'Α', why: before.options[0].why }, ...before.options.slice(1)])
    expect(topicById(some, 'tac01')).toEqual({ ...topicById(en, 'tac01'), english: topicById(en, 'tac01')!.name })
  })

  it("practices.el.json is the same practices' names and first steps in Greek, as scripts/practices-data.mjs writes it", () => {
    const expected = Object.fromEntries(PRACTICES.map(({ id }) => {
      const topic = topicById(el, id)!
      const practice = topic.rounds.find(r => r.type === 'do')
      return [id, { name: topic.name, step: practice?.type === 'do' && practice.steps[0] }]
    }))
    expect(PRACTICES_EL, 'the topics changed: run node scripts/practices-data.mjs').toEqual(expected)
  })
})
