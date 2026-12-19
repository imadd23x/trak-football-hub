/**
 * TRAK-409 (Languages 4/8), part 3: the Library's groups and drill types (TRAK-935: Change any practice is gone), the "Also called" search
 * notes, the drill picture's sizes and Who's here's line about a Library drill, in Greek. The names Trak keeps (plans,
 * addresses, filters) stay English; only what the coach reads changes.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import {
  DETAILS, KINDS, LIBRARY, START_LEVEL, WARM_UP, fit, foundAs, kindLong, kindName, kindNote, layout, libraryDrill,
  score, searchDrills, shownDrill, typeName,
} from '@/lib/training/library'
import { fromLibrary, shownPlanDrill } from '@/lib/training/parts'
import { adapt, applySuggestion } from '@/lib/training/turnout'
import english from '@/locales/en/drillKinds.json'
import greek from '@/locales/el/drillKinds.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

// Words Greek coaches use as they are: joker (a spare player), overlap, and Trak itself.
const LOANWORDS = /\b(joker|overlap|Trak)\b/gi
const LATIN = { test: (s: string) => /[A-Za-z]{3,}/.test(s.replace(LOANWORDS, '')) }
const squad = { players: 14, level: START_LEVEL }
const keepTheBall = libraryDrill('lib-keep-the-ball')!
const ALL_TYPES = [...KINDS.flatMap(k => k.types), ...WARM_UP.types]

describe('TRAK-409: drill groups and types, in Greek', () => {
  it('has a Greek name and other names for every drill type, and the same {{…}} slots', () => {
    expect(Object.keys(english.types).sort()).toEqual([...ALL_TYPES].sort())
    expect(Object.keys(greek.types).sort()).toEqual(Object.keys(english.types).sort())
    expect(Object.keys(greek.also).sort()).toEqual(Object.keys(english.also).sort())
    for (const type of ALL_TYPES) expect((greek.also as Record<string, string>)[type].split(', ').every(Boolean), type).toBe(true)
    expect(greek.foundAs).toContain('{{name}}')
  })

  it('names the kinds, their notes and every drill type in Greek', async () => {
    await showLanguage('el')
    for (const k of KINDS) for (const words of [kindName(k.key), kindLong(k.key), kindNote(k.key)]) expect(LATIN.test(words), words).toBe(false)
    for (const type of ALL_TYPES) expect(LATIN.test(typeName(type)), type).toBe(false)
    expect(kindName('warmup')).toBe('Προετοιμασία')
    expect(typeName('Rondos')).toBe('Ρόντο')
    // The English names stay what plans and filters keep.
    expect(KINDS[1].name).toBe('Skill')
    expect(kindName('skill', 'en')).toBe('Skill')
  })

  it('writes the drill picture\'s sizes in Greek', async () => {
    await showLanguage('el')
    for (const d of LIBRARY) for (const n of [8, 14, 20]) {
      for (const shape of layout(d, fit(d, n, START_LEVEL), 'el')) if (shape.s === 'size') expect(LATIN.test(shape.text), `${d.id}: ${shape.text}`).toBe(false)
    }
  })
})

describe('TRAK-409: search in Greek', () => {
  it('finds a drill by its Greek type and kind, and by the Greek names coaches use', async () => {
    await showLanguage('el')
    expect(score(shownDrill(keepTheBall), 'ρόντο', squad)).toBeGreaterThanOrEqual(3)
    expect(score(shownDrill(keepTheBall), 'ροντο', squad)).toBeGreaterThanOrEqual(3)
    const ssg = searchDrills('διπλό', squad)
    expect(ssg.length).toBeGreaterThan(0)
    // The drills of the types called "διπλό" (and "διπλό ρόντο") come first; drills that only mention it follow.
    const named = LIBRARY.filter(d => ['Small-sided games', '11 v 11', 'Win it and get out'].includes(d.type))
    expect(ssg.slice(0, named.length).map(d => d.id).sort()).toEqual(named.map(d => d.id).sort())
    expect(foundAs(libraryDrill('lib-just-play')!, 'διπλό', squad)).toBe('Λέγεται επίσης διπλό')
  })

  it('still finds a drill by its English names with Greek showing', async () => {
    await showLanguage('el')
    expect(score(shownDrill(keepTheBall), 'Rondos', squad)).toBe(4)
    expect(score(shownDrill(keepTheBall), 'piggy in the middle', squad)).toBe(3)
    expect(foundAs(keepTheBall, 'piggy', squad)).toBe('Λέγεται επίσης piggy in the middle')
  })

  it('says "Also called" in English as before', () => {
    expect(foundAs(keepTheBall, 'piggy', squad)).toBe('Also called piggy in the middle')
  })
})

describe('TRAK-409: Who\'s here reads a planned Library drill in Greek, and saves English', () => {
  it('shows the saved drill\'s name and details in Greek while they are still the Library\'s own', async () => {
    const saved = fromLibrary(keepTheBall, 14, START_LEVEL)
    expect(shownPlanDrill(saved, 14)).toBe(saved)
    await showLanguage('el')
    const shown = shownPlanDrill(saved, 14), words = fit(keepTheBall, 14, START_LEVEL, 'el').details
    expect(shown.name).toBe(shownDrill(keepTheBall).name)
    for (const { key } of DETAILS) expect(shown[key]).toBe(words[key])
    // What the coach changed stays as they wrote it.
    const edited = shownPlanDrill({ ...saved, name: 'My rondo', numbers: '14 players, two squares' }, 14)
    expect(edited.name).toBe('My rondo')
    expect(edited.numbers).toBe('14 players, two squares')
    expect(edited.area).toBe(words.area)
  })

  it('suggests in Greek, and the suggestion used is the English drill', async () => {
    const saved = fromLibrary(keepTheBall, 14, START_LEVEL)
    const before = adapt(saved, 10, 14)
    expect(before.status).toBe('adjust')
    await showLanguage('el')
    const now = adapt(saved, 10, 14)
    expect(now.status).toBe('adjust')
    expect(LATIN.test(now.message), now.message).toBe(false)
    if (now.status !== 'adjust' || before.status !== 'adjust') throw new Error('expected adjust')
    expect(now.details).toEqual(before.details)
    expect(now.now.text).toBe(fit(keepTheBall, 10, START_LEVEL, 'el').details.numbers)
    const part = { key: 'p', type: 'rondo' as const, name: 'Rondo', minutes: 15, drill: saved }
    expect(applySuggestion(part, now)).toEqual(applySuggestion(part, before))
  })
})
