import { format, isValid, parse } from 'date-fns'
import { currentLanguage, dateLocale, i18n, SOURCE_LANGUAGE } from '@/lib/i18n'
import refusals from '@/locales/en/refusals.json'

/* TRAK-791 (Languages extra 3, TRAK-201, Kostas 9 Dec): when Trak's database says no (a register that isn't open yet,
   an evaluation with no score, a report day sent twice), it says why in one English sentence, and the screen shows
   that sentence. Here each sentence a coach, player or parent can meet reads in the language showing.

   src/locales/en/refusals.json holds the database's own English, word for word, with a {{blank}} where it fills in a
   value (a squad, a score, a day). Each other language's refusals.json says the same in its words. Nothing here names
   a language: a new language is one more refusals.json. English shows the database's sentence untouched; a sentence
   not in the file shows as the database said it. Nothing is machine-translated ("No AI", Kostas 8 Dec). */

export type RefusalKey = keyof typeof refusals

const BLANK = /\{\{(\w+)\}\}/g
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Each English sentence as a pattern: its own words exactly, any text in each blank. */
const SENTENCES = (Object.entries(refusals) as [RefusalKey, string][]).map(([key, english]) => ({
  key,
  blanks: [...english.matchAll(BLANK)].map(found => found[1]),
  pattern: new RegExp(`^${english.split(BLANK).map((part, index) => (index % 2 ? '(.*?)' : escape(part))).join('')}$`),
}))

/** Which sentence the database said, with the values it filled in; null for a sentence Trak doesn't know. */
export function refusalOf(message: string): { key: RefusalKey; values: Record<string, string> } | null {
  for (const { key, blanks, pattern } of SENTENCES) {
    const found = pattern.exec(message)
    if (found) return { key, values: Object.fromEntries(blanks.map((blank, index) => [blank, found[index + 1]])) }
  }
  return null
}

/** The database writes a day as "9 Dec" (to_char 'FMDD Mon'); the language showing names the month. The year isn't
 *  shown: 2000 is any leap year, so "29 Feb" reads too. */
function shownDay(day: string) {
  const date = parse(day, 'd MMM', new Date(2000, 0, 1))
  return isValid(date) ? format(date, 'd MMM', { locale: dateLocale() }) : day
}

/** A database refusal as the reader sees it: in the language showing, when Trak knows the sentence; else as said. */
export function refusalText(message: string): string
export function refusalText(message: string | null | undefined): string | null | undefined
export function refusalText(message: string | null | undefined) {
  if (!message || currentLanguage() === SOURCE_LANGUAGE) return message
  const refusal = refusalOf(message)
  if (!refusal) return message
  const values = refusal.values.date ? { ...refusal.values, date: shownDay(refusal.values.date) } : refusal.values
  return i18n.t(`refusals:${refusal.key}`, { replace: values })
}
