import { describe, expect, it } from 'vitest'
import { FOUR_BANDS, FOUR_STAGES, SIX_AREAS, lowBands, type AreaKey } from '@/lib/rating-areas'
import { toObjectivesPayload, type ObjectivesEntry } from '@/lib/objective-progress'
import { homeworkTotal, homeworkWeek } from '@/lib/training/library/homework'

// TRAK-826 (IDP 16/27): homework is offered only on a band rated low, and goes only while the band is still low.

const rated = (values: Partial<Record<AreaKey, number>>) =>
  ({ work_rate: 5, tactical: 5, attitude: 5, technical: 5, physical: 5, coachability: 5, ...values }) as Record<AreaKey, number>

describe('TRAK-826 a low band', () => {
  it('is Developing or Difficult (4 or under) in bands, Exploring in stages, and never with six areas', () => {
    expect(lowBands(rated({ technical: 4, tactical: 5, physical: 0 }), FOUR_BANDS)).toEqual(['technical', 'physical'])
    expect(lowBands(rated({ technical: 0, tactical: 1, physical: -1, attitude: 2 }), FOUR_STAGES)).toEqual(['technical'])
    expect(lowBands(rated({ technical: 0, tactical: 0 }), SIX_AREAS)).toEqual([])
  })
})

describe('TRAK-826 what report day sends', () => {
  const entry: ObjectivesEntry = { progress: {}, add: [], homework: { technical: { drill: 'wall-passes', per_week: 3 }, attitude: { drill: 'pir-match', per_week: 1 } } }

  it('sends homework for a band still low, even for a player with no objectives', () => {
    expect(toObjectivesPayload(['pedri'], () => [], { pedri: entry }, () => ['technical'])).toEqual([
      { squad_player_id: 'pedri', progress: [], add: [], homework: [{ area: 'technical', drill: 'wall-passes', per_week: 3 }] }])
  })

  it('raising the band drops its homework, and no homework key goes without any', () => {
    expect(toObjectivesPayload(['pedri'], () => [], { pedri: entry }, () => [])).toEqual([])
    expect(toObjectivesPayload(['pedri'], () => [{ id: 'o1' }], { pedri: { ...entry, progress: { o1: 'on_track' } } })).toEqual([
      { squad_player_id: 'pedri', progress: [{ player_objective_id: 'o1', status: 'on_track' }], add: [] }])
  })
})

describe('TRAK-826 how much is done', () => {
  const given = { per_week: 3, starts_on: '2026-11-08', ends_on: '2026-12-06' }
  it('counts the weekly number times the weeks, as player_report() does', () => {
    expect(homeworkTotal(given)).toBe(12)
    expect(homeworkTotal({ ...given, per_week: 2, ends_on: '2026-12-09' })).toBe(10)
  })
  it('weeks start on the report day it was given', () => {
    expect(homeworkWeek(given, '2026-11-08')).toBe(0)
    expect(homeworkWeek(given, '2026-11-14')).toBe(0)
    expect(homeworkWeek(given, '2026-11-15')).toBe(1)
  })
})
