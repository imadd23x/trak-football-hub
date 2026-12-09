import { i18n } from '@/lib/i18n'
import type objectives from '@/locales/en/objectives.json'

/* TRAK-784 (Languages extra 1/2, Kostas 8 Dec): Trak's ready-made objectives (the six season objectives and what each
   looks like, the 24 player objectives, the four quick picks) are saved in the words the coach saw (TRAK-407). Shown,
   each reads in the reader's language, whichever language it was saved in. Words a coach wrote show as written:
   nothing is machine-translated ("No AI", Kostas 8 Dec).

   Every language's objectives.json comes with the app (40 short lines each), not only the language showing, so a
   title saved in Greek is recognised on an English screen too. */

export type ObjectiveKey = keyof typeof objectives

const FILES = import.meta.glob<{ default: Record<string, string> }>('../locales/*/objectives.json', { eager: true })

/** Words as compared: trimmed, single spaces, any case (a coach's own line is saved that way, TRAK-354). */
const plain = (text: string) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase()

const KEY_OF = new Map<string, ObjectiveKey>()
for (const file of Object.values(FILES)) {
  for (const [key, words] of Object.entries(file.default)) KEY_OF.set(plain(words), key as ObjectiveKey)
}

/** Which ready-made objective these words are, in any language; null for words a coach wrote. */
export function objectiveKey(text: string | null | undefined): ObjectiveKey | null {
  return text ? KEY_OF.get(plain(text)) ?? null : null
}

/** Saved objective words as the reader sees them: a ready-made one in the language showing, a coach's own as written. */
export function shownObjective(text: string): string
export function shownObjective(text: string | null | undefined): string | null | undefined
export function shownObjective(text: string | null | undefined) {
  const key = objectiveKey(text)
  return key ? i18n.t(`objectives:${key}`) : text
}

/** The same objective: the same words (any case), or one ready-made objective saved in two languages. */
export function sameObjective(a: string, b: string) {
  const [first, second] = [objectiveKey(a), objectiveKey(b)]
  return first || second ? first === second : plain(a) === plain(b)
}
