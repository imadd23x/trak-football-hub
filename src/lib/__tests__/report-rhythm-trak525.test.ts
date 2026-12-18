/**
 * TRAK-816 (IDP 6/27, Imad 14 Dec), replacing TRAK-525's rhythm: report days come every 4, 6, 8 or 12 weeks, counted
 * back from the season's last day, so the last report goes out on it. A day less than half a gap after the season's
 * first day is dropped: too soon to judge. Older values move as the migration moved them.
 */
import { describe, expect, it } from 'vitest'
import { evaluationDates, isEvalEvery, rhythmOf, rhythmText } from '@/lib/evaluation'

describe('TRAK-816 report days, counted back from the last day', () => {
  it('3 Jan to 6 Jun every 6 weeks: 31 Jan, 14 Mar, 25 Apr, 6 Jun', () => {
    expect(evaluationDates({ startsOn: '2027-01-03', endsOn: '2027-06-06', every: '6w' })).toEqual(['2027-01-31', '2027-03-14', '2027-04-25', '2027-06-06'])
  })
  it('every 4 weeks: a day 12 days in is under half a gap, so it goes', () => {
    expect(evaluationDates({ startsOn: '2026-09-01', endsOn: '2027-01-31', every: '4w' }))
      .toEqual(['2026-10-11', '2026-11-08', '2026-12-06', '2027-01-03', '2027-01-31'])
  })
  it('exactly half a gap is still too soon; a day more is kept', () => {
    // 31 Jan is 21 days after 10 Jan (half of 6 weeks), 22 after 9 Jan.
    expect(evaluationDates({ startsOn: '2027-01-10', endsOn: '2027-06-06', every: '6w' })[0]).toBe('2027-03-14')
    expect(evaluationDates({ startsOn: '2027-01-09', endsOn: '2027-06-06', every: '6w' })[0]).toBe('2027-01-31')
  })
  it('every 8 and 12 weeks', () => {
    expect(evaluationDates({ startsOn: '2026-09-01', endsOn: '2027-05-30', every: '8w' }))
      .toEqual(['2026-10-18', '2026-12-13', '2027-02-07', '2027-04-04', '2027-05-30'])
    expect(evaluationDates({ startsOn: '2026-09-01', endsOn: '2027-05-30', every: '12w' })).toEqual(['2026-12-13', '2027-03-07', '2027-05-30'])
  })
  it('has none without both dates, or with the end before the start', () => {
    expect(evaluationDates({ startsOn: null, endsOn: '2027-01-31', every: '6w' })).toEqual([])
    expect(evaluationDates({ startsOn: '2027-01-31', endsOn: '2026-09-01', every: '6w' })).toEqual([])
  })
})

describe('TRAK-816 the stored values', () => {
  it('accepts 4, 6, 8, 10 and 12 weeks, nothing else (TRAK-881: 10)', () => {
    for (const ok of ['4w', '6w', '8w', '10w', '12w']) expect(isEvalEvery(ok)).toBe(true)
    for (const no of ['month', '3m', '2w', '5w', '26w', 'weekly', '', null]) expect(isEvalEvery(no)).toBe(false)
  })
  it('moves an older value as the migration did, and anything else to every 6 weeks', () => {
    expect(rhythmOf({ eval_every: '8w' })).toEqual({ every: '8w' })
    expect(rhythmOf({ eval_every: 'month' })).toEqual({ every: '4w' })
    expect(rhythmOf({ eval_every: '3m' })).toEqual({ every: '12w' })
    expect(rhythmOf({ eval_every: '6m' })).toEqual({ every: '12w' })
    expect(['2w', '5w', '7w', '9w', '10w', '11w', '26w'].map(eval_every => rhythmOf({ eval_every }).every))
      .toEqual(['4w', '4w', '6w', '8w', '10w', '12w', '12w'])
    expect(rhythmOf({})).toEqual({ every: '6w' })
    expect(rhythmOf({ eval_every: 'weekly' })).toEqual({ every: '6w' })
  })
  it('says it on the weekday of the season’s last day', () => {
    expect(rhythmText('6w', '2027-06-06')).toBe('every 6 weeks, on Sunday')
    expect(rhythmText('12w', '2027-05-29')).toBe('every 12 weeks, on Saturday')
    expect(rhythmText('4w', null)).toBe('every 4 weeks')
  })
})
