import { lineName } from './formations'

/* TRAK-947: Home's Preview plan, the line-up at a glance. */

export type PreviewLine = { word: 'Goalkeeper' | 'Defender' | 'Midfielder' | 'Forward' | null; names: string[] }

/** The formation's lines from the keeper (lineName: the lines between the back and the front are one Midfielder line),
 *  each with the starters in its places, in place order; a line no one is in yet stays, empty. With no formation, the
 *  starters in place order, unnamed; so too a formation that isn't a shape (it is free text in the database). */
export function linesOf(formation: string | null, starters: ReadonlyMap<number, string>): PreviewLine[] {
  if (!formation || !/^\d+(-\d+)+$/.test(formation)) return starters.size ? [{ word: null, names: [...starters].sort(([a], [b]) => a - b).map(([, name]) => name) }] : []
  const places = 1 + formation.split('-').reduce((sum, count) => sum + Number(count), 0)
  const lines: PreviewLine[] = []
  for (let slot = 1; slot <= places; slot++) {
    const word = lineName(formation, slot) as NonNullable<PreviewLine['word']>
    if (lines.at(-1)?.word !== word) lines.push({ word, names: [] })
    const name = starters.get(slot)
    if (name) lines.at(-1)!.names.push(name)
  }
  return lines
}

/** First names, as the app shows players; two in the plan with the same first name also get their surname's initial. */
export function shortNames(roster: readonly { id: string; player_name: string }[], ids: readonly string[]): Map<string, string> {
  const words = roster.filter(p => ids.includes(p.id)).map(p => [p.id, p.player_name.trim().split(/\s+/)] as const).filter(([, [first]]) => first)
  const same = (first: string) => words.filter(([, [other]]) => other === first).length > 1
  return new Map(words.map(([id, [first, ...rest]]) => [id, same(first) && rest.length ? `${first} ${[...rest.at(-1)!][0]}.` : first]))
}
