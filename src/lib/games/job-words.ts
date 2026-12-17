import { i18n } from '@/lib/i18n'
import type { Position } from '@/lib/positions'
import type jobs from '@/locales/en/jobs.json'

/* TRAK-878 (the 17 Dec mockup; Imad: "Add a 'Custom' option in these job dropdowns"): a player's job is picked from a few
   ready-made jobs for their place, or Custom, the coach's own words. The job is still free text in the database. A
   ready-made job is saved in the words the coach saw and shown in the reader's language, as Trak's ready-made objectives
   are (objective-words); a custom job shows as written (4a-11: families see it like any job). */

export type JobKey = keyof typeof jobs

export const JOBS: Record<Position, JobKey[]> = {
  Goalkeeper: ['gk1', 'gk2', 'gk3'],
  Defender: ['def1', 'def2', 'def3', 'def4'],
  Midfielder: ['mid1', 'mid2', 'mid3', 'mid4'],
  Attacker: ['att1', 'att2', 'att3', 'att4'],
}

// Every language's jobs, so a job saved in Greek is known on an English screen too.
const FILES = import.meta.glob<{ default: Record<string, string> }>('../../locales/*/jobs.json', { eager: true })
const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const KEY_OF = new Map<string, JobKey>()
for (const file of Object.values(FILES)) {
  for (const [key, words] of Object.entries(file.default)) KEY_OF.set(plain(words), key as JobKey)
}

/** Which ready-made job these words are, in any language; null for a coach's own words. */
export const jobKey = (text: string | null | undefined): JobKey | null => (text ? KEY_OF.get(plain(text)) ?? null : null)

/** A ready-made job's words in the language showing. */
export const jobWords = (key: JobKey) => i18n.t(`jobs:${key}`)

/** A saved job as the reader sees it: a ready-made one in the language showing, a coach's own as written. */
export function shownJob(text: string): string
export function shownJob(text: string | null | undefined): string | null | undefined
export function shownJob(text: string | null | undefined) {
  const key = jobKey(text)
  return key ? jobWords(key) : text
}
