import type { Tables } from '@/integrations/supabase/types'
import { DRILLS_PATH } from './library/paths'

/* TRAK-638 (Club drills 2/7, parent TRAK-636; Kostas, 28 Nov): a club's own drills, beside Trak's Library. They live in
   the database (public.club_drills, TRAK-637), never in this code: only the academy's coaches read them, while the
   operator switch club_drills is on, so an academy without them simply has none. A club drill keeps the staff's own
   wording: their name for it, its time as they write it ("4×2′"), players, pitches and area as text. */

/** Where it fits in Plan session, as a Library drill's kind does, plus set pieces. */
export type ClubKind = 'warmup' | 'technical' | 'skill' | 'game' | 'setpieces'
/** The staff's own grouping, which the Club drills page shows (Kostas, 28 Nov: keep his groups). */
export type ClubGroup = 'attacking' | 'defending' | 'both' | 'setpieces'
export const CLUB_GROUPS: readonly ClubGroup[] = ['attacking', 'defending', 'both', 'setpieces']

export type ClubDrill = {
  id: string
  name: string
  /** The staff's own name for it, often in their language. */
  theirName: string
  kind: ClubKind
  group: ClubGroup
  /** The time as the staff write it, e.g. "4×2′"; empty when they gave none. */
  timeLabel: string
  minutes: number
  players: string
  pitches: string
  area: string
  why: string
  how: string[]
  watch: string[]
  /** Picture names in the private club-drills bucket, in order; the first is the card's. */
  pictures: string[]
}

const KINDS: readonly ClubKind[] = ['warmup', 'technical', 'skill', 'game', 'setpieces']

export function clubDrillFromRow(row: Tables<'club_drills'>): ClubDrill {
  return {
    id: row.id, name: row.name, theirName: row.their_name,
    kind: (KINDS as readonly string[]).includes(row.kind) ? row.kind as ClubKind : 'game',
    group: (CLUB_GROUPS as readonly string[]).includes(row.club_group) ? row.club_group as ClubGroup : 'both',
    timeLabel: row.time_label, minutes: row.minutes, players: row.players, pitches: row.pitches, area: row.area,
    why: row.why, how: row.how ?? [], watch: row.watch ?? [], pictures: row.pictures ?? [],
  }
}

/** Each kind's word, in the language showing (the Library's own words). */
export const CLUB_KIND_WORD = {
  warmup: 'coachTraining:libGroupWarmup', technical: 'coachTraining:libShowTechnical', skill: 'coachTraining:libShowSkill',
  game: 'coachTraining:libShowGame', setpieces: 'coachTraining:part_setpieces',
} as const satisfies Record<ClubKind, string>

/** Each group's word: the staff's own groups, which the Club drills page shows. */
export const CLUB_GROUP_WORD = {
  attacking: 'coachTraining:clubGroupAttacking', defending: 'coachTraining:clubGroupDefending',
  both: 'coachTraining:clubGroupBoth', setpieces: 'coachTraining:part_setpieces',
} as const satisfies Record<ClubGroup, string>

/** A club drill in My drills (coach_drill_bookmarks.drill, at most 40 characters): "c:" and its id. Library ids start
 *  "lib-", so the two never meet. */
export const clubBookmarkId = (id: string) => `c:${id}`

export const CLUB_DRILLS_PATH = `${DRILLS_PATH}/club`
export const clubDrillPath = (id: string) => `${CLUB_DRILLS_PATH}/${id}`

/** "29 players · 4×2′": players and time in the staff's wording, whichever there are. */
export const playersAndTime = (d: Pick<ClubDrill, 'players' | 'timeLabel'>) => [d.players, d.timeLabel].filter(Boolean).join(', ')

/** Lower case, no accents, so "contencao" finds "contenção". */
const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Club drills where every word typed appears in the name, the staff's name for it or its text, in the club's order. */
export function searchClubDrills(query: string, drills: readonly ClubDrill[]): ClubDrill[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return drills.filter(d => {
    const text = plain([d.name, d.theirName, d.why, ...d.how, ...d.watch].join(' '))
    return words.every(w => text.includes(w))
  })
}
