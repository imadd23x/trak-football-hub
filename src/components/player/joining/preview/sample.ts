import type { PlayerEvent } from '@/lib/player-events'
import type { LineUp } from '@/lib/games/share'
import { i18n } from '@/lib/i18n'

/* TRAK-1050: the match in the welcome's preview. The player, the coach, the team-mates and both clubs are invented, in
   the language showing (src/locales, reflection:preview…). Nothing of the player's own is read. */

const FORMATION = '4-3-3'
/** The player's own place: the midfielder in the middle. */
export const OWN = { formation: FORMATION, slot: 7 }

const names = (key: 'previewStarters' | 'previewBench') => i18n.t(`reflection:${key}`).split(', ')

export const sampleMatch = (): PlayerEvent => ({
  id: 'preview', kind: 'match', title: null, date: '2027-01-09', time: '10:30', meetTime: null, venue: null, kit: null,
  opponent: i18n.t('reflection:previewOpponent'), homeAway: 'home', status: 'scheduled', cancelReason: null, sequence: 0,
  updatedAt: null, familyNote: null,
})

export const sampleLineUp = (): LineUp => ({
  formation: FORMATION,
  starters: new Map(names('previewStarters').map((name, i) => [i + 1, { name, you: i + 1 === OWN.slot }])),
  bench: names('previewBench').map(name => ({ name, you: false })),
})
