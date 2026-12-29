/**
 * TRAK-1056: "Add my own" only ever adds a skill from the list. What is typed searches it, in the reader's language;
 * nonsense, swearing and names find nothing. The English cases are the mockup's (checks/skills.check.js).
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { showLanguage } from '@/lib/i18n'
import { ANSWERS, REASONS, YOUNG_ANSWERS, answerWord } from '@/lib/self-reflection'
import { MORE_SKILLS, findSkills, skillList } from '@/lib/skill-search'
import en from '@/locales/en/reflection.json'
import el from '@/locales/el/reflection.json'

const found = (typed: string, young = false, taken: string[] = []) => findSkills(typed, young, taken).map(answerWord)

/** Every skill is found by its own name, first, and no two read the same. */
const byName = () => {
  for (const young of [false, true]) {
    const names = skillList(young).map(answerWord)
    expect(new Set(names).size).toBe(names.length)
    expect(names.filter(name => found(name, young)[0] !== name)).toEqual([])
    expect(names.filter(name => found(name.toUpperCase(), young)[0] !== name)).toEqual([])
  }
}

describe('TRAK-1056: finding a skill in English', () => {
  it('is the 20 skills, or the younger list, and 48 more', () => {
    expect(MORE_SKILLS).toHaveLength(48)
    expect(skillList(false)).toEqual([...ANSWERS, ...MORE_SKILLS])
    // Corners and Throw-ins are on the younger list already.
    expect(skillList(true)).toEqual([...YOUNG_ANSWERS, ...MORE_SKILLS.filter(skill => skill !== 'm_corners' && skill !== 'm_throwIns')])
  })

  it('finds every skill by its own name, first', byName)

  // trak_private.reflection_list() refuses an answer over 40 characters; the reason goes to hard_why, 280 at most.
  it.each([['English', en], ['Greek', el]])('every skill and reason fits what the database keeps, in %s', (_, file) => {
    const words = file as Record<string, string>, skills = [...ANSWERS, ...YOUNG_ANSWERS, ...MORE_SKILLS]
    expect(skills.filter(skill => !words[skill] || words[skill].length > 40)).toEqual([])
    expect(new Set(REASONS.map(reason => words[reason])).size).toBe(7)
    expect(REASONS.filter(reason => !words[reason] || words[reason].length > 280)).toEqual([])
  })

  it.each(['wijthne', 'asdf', 'qwerty', 'hjkl', 'blah blah', 'xx', '12345', '!!!', 'poo', 'fuck', 'f*ck', 'fuuuck', 'fucking', 'shit', 'sh1t', 'cunt',
    'dick', 'bitch', 'wanker', 'arsehole', 'my coach is ugly', 'lol', 'μαλακας', 'Lamine', 'Aitana Bonmatí', '', '  '])('finds nothing for "%s"', junk => {
    expect(found(junk)).toEqual([])
    expect(found(junk, true)).toEqual([])
  })

  it.each([['throw', 'Throw-ins'], ['thorw ins', 'Throw-ins'], ['penalty', 'Penalties'], ['penaltys', 'Penalties'], ['heading', 'Going up for headers'],
    ['left foot', 'Using my weaker foot'], ['speed', 'Speed'], ['being fast', 'Speed'], ['freekicks', 'Free kicks'], ['  Free   kick ', 'Free kicks'],
    ['1v1', '1v1 defending'], ['staying calm', 'Staying calm'], ['calmness', 'Staying calm'], ['nutmegs', 'Skill moves'], ['saves', 'Shot stopping'],
    ['scoring', 'Finishing'], ['controling', 'First touch'], ['leadership', 'Leading the team'], ['passing', 'Short passing'], ['corner', 'Corners'],
    ['dribling', 'Dribbling at a defender'], ['marking', 'Marking'], ['positioning', 'Positioning']])('"%s" finds %s', (typed, skill) => {
    expect(found(typed)).toContain(skill)
  })

  it('shows four at most, and never one already picked', () => {
    expect(found('pass').length).toBe(4)
    expect(found('tackling')).toEqual(['Tackling'])
    expect(found('tackling', false, ['a_tackling'])).toEqual([])
    // Its whole name brings no other in its place; part of it still finds the rest.
    expect(found('throw-ins', false, ['m_throwIns'])).toEqual([])
    expect(found('throw', false, ['m_throwIns'])).toEqual(['Throwing the ball out'])
  })
})

describe('TRAK-1056: finding a skill in Greek', () => {
  beforeEach(() => showLanguage('el'))

  it('has its own search words for every skill', () => {
    const words = (file: Record<string, string>) => Object.keys(file).filter(key => key.startsWith('find_')).sort()
    expect(words(el)).toEqual(words(en))
    expect(words(en)).toEqual([...ANSWERS, ...YOUNG_ANSWERS, ...MORE_SKILLS].map(skill => `find_${skill}`).sort())
  })

  it('finds every skill by its own name, first', byName)

  it.each(['μαλάκας', 'μαλακία', 'γαμώτο', 'γαμημένε', 'σκατά', 'πούτσα', 'μουνί', 'πουτάνα', 'κώλος', 'βλάκας', 'ηλίθιος', 'ασδφ', 'φδσα', 'ο προπονητής είναι άσχημος',
    'Γιώργος', 'Αγγελική', 'Νίκος', 'wijthne', 'fuck'])('finds nothing for "%s"', junk => {
    expect(found(junk)).toEqual([])
    expect(found(junk, true)).toEqual([])
  })

  it.each([['πλαγια', 'Πλάγια'], ['Πλάγιο', 'Πλάγια'], ['πεναλτι', 'Πέναλτι'], ['ΠΈΝΑΛΤΙ', 'Πέναλτι'], ['ταχυτητα', 'Ταχύτητα'], ['γρήγορος', 'Ταχύτητα'],
    ['γκολ', 'Τελειώματα'], ['τελειωματα', 'Τελειώματα'], ['αριστερό πόδι', 'Το αδύναμο πόδι μου'], ['ντριπλα', 'Ντρίμπλα σε αμυντικό'], ['κεφαλιά', 'Κεφαλιές σε ψηλές μπάλες'],
    ['άγχος', 'Ψυχραιμία'], ['αρχηγος', 'Να ηγούμαι στην ομάδα'], ['κοντρολ', 'Πρώτο κοντρόλ'], ['πάσα', 'Κοντινές πάσες'], ['σπριντ', 'Ταχύτητα'],
    ['αποκρουση', 'Αποκρούσεις σε σουτ']])('"%s" finds %s, with or without accents', (typed, skill) => {
    expect(found(typed)).toContain(skill)
  })
})
