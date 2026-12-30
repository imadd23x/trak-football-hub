import type { PlayerEvent } from '@/lib/player-events'
import type { LineUp } from '@/lib/games/share'
import type { PlayerMatch } from '@/lib/player-matches'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'
import { i18n } from '@/lib/i18n'

/* TRAK-1050: what the welcome's preview shows. The player, the coach, the team-mates and the clubs are invented, in the
   language showing (src/locales, reflection:preview…); the job, the homework and the objectives are Trak's ready-made ones.
   Nothing of the player's own is read. */

const FORMATION = '4-3-3'
/** The player's own place: the midfielder in the middle. */
export const OWN = { formation: FORMATION, slot: 7 }
export const SHIRT = 8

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

/** The match before it, played: the coach has said how it went. */
export const samplePlayed = (): PlayerMatch => ({
  event_id: 'preview-played', title: '', event_date: '2027-01-02', starts_at: '2027-01-02T10:30:00Z', published_at: '2027-01-02T18:00:00Z',
  opponent: i18n.t('reflection:previewPlayed'), home_away: 'away', our_score: 2, their_score: 1, played: true, started: true, goals: 1, assists: 0,
  job: i18n.t('jobs:mid2'), did_job: 'yes', against_expectation: 'above', note: i18n.t('reflection:previewAfter'), coach_name: i18n.t('reflection:previewCoach'),
})

export const REPORT_DAY = '2027-01-03'
const rated = (day: string, technical: number, tactical: number, physical: number, attitude: number): ReportAssessment =>
  ({ id: day, day, scale: 'bands', technical, tactical, physical, attitude, work_rate: null, coachability: null })

/** The report on that day, the third of the season: Tactical is a band up. */
export const sampleReport = (): PlayerReport => ({
  squad_player_id: 'preview', player_name: i18n.t('reflection:previewPlayer'), squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-11-16',
  report_day: REPORT_DAY, last_report_day: '2026-11-15', report_days: ['2026-10-04', '2026-11-15', REPORT_DAY],
  assessments: [rated('2026-10-04', 5, 5, 5, 7), rated('2026-11-15', 7, 6, 5, 7), rated(REPORT_DAY, 7, 7, 6, 8)],
  before_season: null, matches: [], objectives: [], trainings: { attended: 28, total: 30 },
})

export const SEASON = { played: 12, goals: 3, assists: 4, trainings: 28 }
