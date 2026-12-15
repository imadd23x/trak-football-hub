import { describe, expect, it } from 'vitest'
import { toObjectivesPayload, type ObjectivesEntry } from '@/lib/objective-progress'
import { homeworkName } from '@/lib/training/library/homework'

// TRAK-841 (coach fixes 2/6): on report day the coach can write their own homework for a low band: a name and what to do.

describe('TRAK-841 the coach’s own homework', () => {
  const entry: ObjectivesEntry = { progress: {}, add: [], homework: {
    technical: { title: 'Juggling against the garage door', steps: 'Weaker foot only. Count your best run.', per_week: 2 },
    physical: { drill: 'skipping', per_week: 3 } } }

  it('goes with the report beside a set drill, name and words as written', () => {
    expect(toObjectivesPayload(['pedri'], () => [], { pedri: entry }, () => ['technical', 'physical'])).toEqual([
      { squad_player_id: 'pedri', progress: [], add: [], homework: [
        { area: 'technical', title: 'Juggling against the garage door', steps: 'Weaker foot only. Count your best run.', per_week: 2 },
        { area: 'physical', drill: 'skipping', per_week: 3 }] }])
  })

  it('is named by the coach’s name, a set drill by the drill’s', () => {
    expect(homeworkName({ drill: null, title: 'Juggling against the garage door' })).toBe('Juggling against the garage door')
    expect(homeworkName({ drill: 'skipping', title: null })).toBe('Skipping, 3 × 1 minute')
  })
})
