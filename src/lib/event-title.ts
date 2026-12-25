import { i18n } from './i18n'

/* TRAK-413: when the coach leaves an event's title empty, Trak saves a title of its own, in English: "Training" for a
   training, "vs <opponent>" for a match (coach-events.ts eventTitle, fixture-import.ts). The database keeps those
   words as they are; a screen shows them in the language showing. In English that is the very same text. A title the
   coach typed shows exactly as typed, in whatever language they typed it. */

/** The title Trak saves for a training the coach left untitled. */
export const UNTITLED_TRAINING = 'Training'

type Titled = { title?: string | null; opponent?: string | null }

/** An event's title as a screen shows it: Trak's own titles in the language showing, the coach's own as typed. */
export function shownTitle(event: { title: string; opponent?: string | null }): string
export function shownTitle(event: Titled): string | null | undefined
export function shownTitle({ title, opponent }: Titled): string | null | undefined {
  if (title === UNTITLED_TRAINING) return i18n.t('events:kindTraining')
  if (opponent && title === `vs ${opponent}`) return i18n.t('coachSchedule:vsOpponent', { opponent })
  return title
}

/** TRAK-989: what an event is called in a list, the same for a coach, a parent and a player: a match by its opponent,
 *  anything else by its title, or its kind when it has none. */
export function eventName({ kind, title, opponent }: Titled & { kind: string }): string {
  if (kind === 'match' && opponent) return i18n.t('coachSchedule:vsOpponent', { opponent })
  return shownTitle({ title, opponent })?.trim() || i18n.t(KIND_WORD[kind as keyof typeof KIND_WORD] ?? KIND_WORD.other)
}
const KIND_WORD = { training: 'events:kindTraining', match: 'events:kindMatch', tournament: 'events:kindTournament', other: 'events:kindEvent' } as const
