/** The Squad page's clusters, in the season plan's order (GK, DEF, MID, ATT), then anyone with no position yet, then
 *  anyone waiting for consent. Within a cluster, by shirt number; players with no number follow, by name. Empty
 *  clusters are left out. */
export type ClusterKey = 'GK' | 'DEF' | 'MID' | 'ATT' | 'NONE' | 'WAITING'

const LINE: Record<string, ClusterKey> = { Goalkeeper: 'GK', Defender: 'DEF', Midfielder: 'MID', Attacker: 'ATT', Forward: 'ATT' }
export const ORDER: ClusterKey[] =['GK', 'DEF', 'MID', 'ATT', 'NONE', 'WAITING']

type Clusterable = { id: string; player_name: string; position: string | null; shirt_number: number | null }

export function squadByPosition<P extends Clusterable>(players: P[], waiting: Set<string>): { key: ClusterKey; players: P[] }[] {
  const keyOf = (p: P): ClusterKey => (waiting.has(p.id) ? 'WAITING' : LINE[p.position ?? ''] ?? 'NONE')
  const byShirt = (a: P, b: P) => (a.shirt_number ?? Infinity) - (b.shirt_number ?? Infinity) || a.player_name.localeCompare(b.player_name)
  return ORDER.map(key => ({ key, players: players.filter(p => keyOf(p) === key).sort(byShirt) })).filter(g => g.players.length > 0)
}

type Sheetable = { name: string; shirt: number | null; group: string | null; waiting?: boolean }

/** TRAK-927: Squad's team sheet, one lane per line in ORDER, each player once. By number (with every squad in view, by
 *  squad first: U12, U16, U18), players with no number after, by name; or by name. Empty lanes are left out. */
export function teamSheet<P extends Sheetable>(players: P[], sort: 'number' | 'name', squadOf: (p: P) => string = () => '') {
  const byName = (a: P, b: P) => a.name.localeCompare(b.name)
  // Infinity - Infinity is NaN, which falls through to the name.
  const byNumber = (a: P, b: P) => squadOf(a).localeCompare(squadOf(b), undefined, { numeric: true }) || (a.shirt ?? Infinity) - (b.shirt ?? Infinity) || byName(a, b)
  const sorted = [...players].sort(sort === 'name' ? byName : byNumber)
  const keyOf = (p: P): ClusterKey => (p.waiting ? 'WAITING' : (p.group as ClusterKey | null) ?? 'NONE')
  return ORDER.map(key => ({ key, players: sorted.filter(p => keyOf(p) === key) })).filter(lane => lane.players.length > 0)
}
