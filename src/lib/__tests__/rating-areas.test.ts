/**
 * TRAK-813 (IDP 3/27): what a coach rates. Without the idp switch, six areas; with it, the four rating bands, in three
 * stages for a squad of U12 or younger. A saved row keeps its own shape, and the report day starts each player from
 * their latest ratings in the squad's scheme.
 */
import { describe, expect, it } from 'vitest'
import { FOUR_BANDS, FOUR_STAGES, SIX_AREAS, areaRows, areasLine, isStage, ratingColumns, schemeFor, schemeOf, youngSquad } from '@/lib/rating-areas'
import { allSet, bandMove, latestRatings, ratingsAverage, sameRatings, startEntry, toPublish, type Ratings } from '@/lib/evaluation'

const r = (n: number): Ratings => ({ work_rate: n, tactical: n, attitude: n, technical: n, physical: n, coachability: n })

describe('TRAK-813 the scheme a squad rates', () => {
  it('six without the switch, four with it, stages for U12 and under', () => {
    expect(schemeFor(false, 'U10')).toBe(SIX_AREAS)
    expect(schemeFor(true, 'U13')).toBe(FOUR_BANDS)
    expect(schemeFor(true, 'U12')).toBe(FOUR_STAGES)
    expect(schemeFor(true, 'U8')).toBe(FOUR_STAGES)
    // A label that isn't U<n> (seniors, a name) is not a young squad.
    expect(schemeFor(true, 'Seniors')).toBe(FOUR_BANDS)
    expect(schemeFor(true, null)).toBe(FOUR_BANDS)
    expect(youngSquad(' U12 ')).toBe(true)
  })

  it('a saved row keeps its shape', () => {
    expect(schemeOf({ work_rate: 6, scale: 'bands' })).toBe(SIX_AREAS)
    expect(schemeOf({ work_rate: null, scale: 'bands' })).toBe(FOUR_BANDS)
    expect(schemeOf({ work_rate: null, scale: 'stages' })).toBe(FOUR_STAGES)
    // A row read before the scale column existed is six.
    expect(schemeOf({ work_rate: 6 })).toBe(SIX_AREAS)
  })

  it('stages are 0, 1 or 2; the unset -1 is not one', () => {
    expect([0, 1, 2].every(isStage)).toBe(true)
    expect([-1, 3, 1.5, 5].some(isStage)).toBe(false)
  })

  it('four sends the four and the scale, with the other columns empty', () => {
    const values = { ...r(7), physical: 8 }
    expect(ratingColumns(SIX_AREAS, values)).toEqual(values)
    expect(ratingColumns(FOUR_STAGES, { ...r(1) })).toEqual({
      technical: 1, tactical: 1, physical: 1, attitude: 1, work_rate: null, coachability: null, scale: 'stages',
      consistency: null, impact: null, workrate: null, technique: null, spirit: null,
    })
  })

  it('TRAK-957: one row per area, a number or a stage word, blank for a stage not picked', () => {
    expect(areaRows({ ...r(7), physical: 8 }, FOUR_BANDS).map(row => [row.word, row.shown])).toEqual([['Technical', '7'], ['Tactical', '7'], ['Physical', '8'], ['Attitude', '7']])
    expect(areaRows({ ...r(1), physical: -1 }, FOUR_STAGES).map(row => row.shown)).toEqual(['Emerging', 'Emerging', '', 'Emerging'])
    expect(areaRows(r(6), SIX_AREAS).map(row => row.key)).toEqual(SIX_AREAS.keys)
  })

  it('TRAK-957: the one-line form joins the areas with commas, no dots', () => {
    expect(areasLine({ ...r(7), physical: 8 }, FOUR_BANDS)).toBe('Technical 7, Tactical 7, Physical 8, Attitude 7')
    expect(areasLine({ ...r(1), physical: -1 }, FOUR_STAGES)).toBe('Technical Emerging, Tactical Emerging, Physical, Attitude Emerging')
  })
})

describe('TRAK-813 report day in four areas', () => {
  it('the average and sameness count only the four; work rate and coachability are ignored', () => {
    const a = { ...r(6), work_rate: 0, coachability: 10 }
    expect(ratingsAverage(a, FOUR_BANDS)).toBe(6)
    expect(sameRatings(a, r(6), FOUR_BANDS)).toBe(true)
    expect(sameRatings(a, r(6))).toBe(false)
  })

  it('four start from a six-area row’s four; stages only from stages', () => {
    const rows = [
      { squad_player_id: 'six', created_at: '2026-11-01T10:00:00Z', ...r(7) },
      { squad_player_id: 'four', created_at: '2026-11-01T10:00:00Z', ...r(6), work_rate: null, coachability: null, scale: 'bands' },
      { squad_player_id: 'young', created_at: '2026-11-01T10:00:00Z', ...r(2), work_rate: null, coachability: null, scale: 'stages' },
    ]
    const four = latestRatings(rows, FOUR_BANDS)
    expect(four.get('six')).toEqual({ ...r(7), work_rate: 5, coachability: 5 })
    expect(four.get('four')).toEqual({ ...r(6), work_rate: 5, coachability: 5 })
    expect(four.has('young')).toBe(false)
    const stages = latestRatings(rows, FOUR_STAGES)
    expect([...stages.keys()]).toEqual(['young'])
    expect(stages.get('young')).toEqual({ ...r(2), work_rate: -1, coachability: -1 })
    // Six skips a four-area row, which has no work rate.
    expect([...latestRatings(rows).keys()]).toEqual(['six'])
  })

  it('a new player in stages starts unset and is not all set until every stage is picked', () => {
    const entry = startEntry(undefined, FOUR_STAGES)
    expect(entry.rated).toBe(false)
    expect(allSet(entry.ratings, FOUR_STAGES)).toBe(false)
    expect(allSet({ ...r(0) }, FOUR_STAGES)).toBe(true)
    expect(allSet(r(5), FOUR_BANDS)).toBe(true)
  })

  it('stages have no band to move', () => {
    expect(bandMove(r(2), r(0), FOUR_STAGES)).toBe(0)
    expect(bandMove(r(7), r(6), FOUR_BANDS)).toBe(1)
  })

  it('publishes the four and the scale, never work rate or coachability', () => {
    expect(toPublish(['a'], { a: { ratings: r(1), note: ' Well done ', rated: true } }, FOUR_STAGES))
      .toEqual([{ squad_player_id: 'a', technical: 1, tactical: 1, physical: 1, attitude: 1, scale: 'stages', report_note: 'Well done' }])
  })
})
