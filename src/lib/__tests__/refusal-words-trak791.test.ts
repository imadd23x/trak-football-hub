/**
 * TRAK-791 (Languages extra 3, TRAK-201, Kostas 9 Dec): when Trak's database says no, its sentence reads in each
 * person's language. English readers see the database's own words, untouched ("don't change any of the English");
 * a sentence Trak doesn't know shows as the database said it. Nothing is machine-translated.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, LANGUAGES, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { refusalOf, refusalText, type RefusalKey } from '@/lib/refusal-words'
import { lockedMessage, STARTED_LOCKED } from '@/lib/coach-events'
import { refusalWithNames } from '@/lib/event-register'
import english from '@/locales/en/refusals.json'
import greek from '@/locales/el/refusals.json'
import greekSchedule from '@/locales/el/coachSchedule.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const KEYS = Object.keys(english) as RefusalKey[]
const BLANK = /\{\{(\w+)\}\}/g
/** What the database fills each blank with, as it would. */
const VALUES: Record<string, string> = {
  squad: 'U14', player: 'sp-3', goals: '3', assists: '2', s: 's', score: '1', total: '9', minutes: '10', max: '4',
  team: '2', opponent: '1', date: '9 Dec', size: '7',
}
const fill = (text: string, values: Record<string, string>) => text.replace(BLANK, (_, blank: string) => values[blank])
/** The sentence as the database says it. */
const said = (key: RefusalKey) => fill(english[key], VALUES)

describe('TRAK-791: the database\'s refusals in the reader\'s language', () => {
  it('fills every blank with a value the database writes', () => {
    for (const key of KEYS) for (const [, blank] of english[key].matchAll(BLANK)) expect(VALUES[blank], `${key} {{${blank}}}`).toBeDefined()
  })

  it('shows English readers the database\'s own sentence, untouched', () => {
    for (const key of KEYS) expect(refusalText(said(key)), key).toBe(said(key))
    expect(refusalText('1 assist entered, but the team scored 0')).toBe('1 assist entered, but the team scored 0')
    expect(refusalText('')).toBe('')
    expect(refusalText(null)).toBeNull()
    expect(refusalText(undefined)).toBeUndefined()
  })

  it('knows only sentences the database says, word for word', () => {
    const folder = join(process.cwd(), 'supabase/migrations')
    const sql = readdirSync(folder).filter(file => file.endsWith('.sql')).map(file => readFileSync(join(folder, file), 'utf8')).join('\n')
    for (const key of KEYS) {
      // RAISE EXCEPTION '…', with % for each value and '' for an apostrophe.
      const raised = `'${english[key].replace(BLANK, '%').replace(/'/g, "''")}'`
      expect(sql.includes(raised), `${key}: ${raised}`).toBe(true)
    }
  })

  it('tells every sentence apart, with the values the database filled in', () => {
    for (const key of KEYS) {
      const blanks = [...english[key].matchAll(BLANK)].map(([, blank]) => blank)
      expect(refusalOf(said(key)), key).toEqual({ key, values: Object.fromEntries(blanks.map(blank => [blank, VALUES[blank]])) })
    }
    expect(refusalOf('1 assist entered, but the team scored 0')).toEqual({ key: 'logAssistsOverScore', values: { assists: '1', s: '', score: '0' } })
    expect(refusalOf('Something new the database says')).toBeNull()
  })

  it('shows Greek readers each sentence in Greek, with the database\'s values', async () => {
    await showLanguage('el')
    for (const key of KEYS) {
      const shown = refusalText(said(key))
      expect(shown, key).toBe(fill(greek[key], { ...VALUES, date: '9 Δεκ' }))
      expect(shown, key).not.toBe(said(key))
    }
    expect(refusalText('This is a U9 event: a player from another squad can\'t be on its register'))
      .toBe('Αυτή η δραστηριότητα είναι για την ομάδα U9: παίκτης άλλης ομάδας δεν μπαίνει στις παρουσίες της')
    expect(refusalText('Send the rest of the reports due 30 Jan first')).toBe('Στείλτε πρώτα τις υπόλοιπες αναφορές της 30 Ιαν')
    expect(refusalText('1 assist entered, but the team scored 0')).toBe('Καταχωρίστηκαν 1 ασίστ, αλλά η ομάδα σκόραρε 0')
  })

  it('shows a sentence Trak doesn\'t know as the database said it, in any language', async () => {
    await showLanguage('el')
    expect(refusalText('Something new the database says')).toBe('Something new the database says')
    expect(refusalText('Answer for every player who played before you publish, please')).toBe('Answer for every player who played before you publish, please')
  })

  it('ends each sentence as the English does, in every language, since some screens add a full stop', async () => {
    for (const { code } of LANGUAGES.filter(language => language.code !== SOURCE_LANGUAGE)) {
      await showLanguage(code)
      const words = i18n.getResourceBundle(code, 'refusals') as Record<string, string>
      for (const key of KEYS) expect(/\.$/.test(words[key]), `${code} ${key}`).toBe(/\.$/.test(english[key]))
    }
  })

  it('names the player in a register refusal, in either language', async () => {
    const names = new Map([['sp-3', 'Cal Moss']])
    const waiting = 'Waiting for parent: nothing is recorded about player sp-3 until a parent approves'
    expect(refusalWithNames(refusalText(waiting), names)).toBe('Waiting for parent: nothing is recorded about Cal Moss until a parent approves')
    await showLanguage('el')
    expect(refusalWithNames(refusalText(waiting), names)).toBe('Cal Moss: αναμονή γονέα. Δεν καταγράφεται τίποτα μέχρι να εγκρίνει γονέας')
  })

  it('says a started event can\'t change in the language showing', async () => {
    const refusal = { code: 'P0001', message: STARTED_LOCKED }
    expect(lockedMessage(refusal)).toBe(STARTED_LOCKED)
    await showLanguage('el')
    expect(lockedMessage(refusal)).toBe(greekSchedule.startedLocked)
    expect(lockedMessage({ code: 'P0001', message: 'Something else' })).toBeNull()
  })
})
