/**
 * TRAK-364 (Season plan 16/18): the evaluation's dates and ratings. Explicit dates and time zones throughout: the due
 * date follows the rhythm, counts from the day the plan was shared and after the last evaluation, in the academy's
 * day; a missed date stays due, and one evaluation closes every date that has passed.
 */
import { describe, expect, it } from 'vitest'
import {
  bandMove, evaluationDue, firstDateLine, latestRatings, nextDateLine, squadEvaluation,
  startEntry, toPublish, type Ratings,
} from '@/lib/evaluation'

const season = { startsOn: '2026-09-01', endsOn: '2027-01-31' }
const r = (n: number): Ratings => ({ work_rate: n, tactical: n, attitude: n, technical: n, physical: n, coachability: n })

// TRAK-816: the report days themselves are in report-rhythm-trak525.test.ts.
describe('TRAK-364 what is due', () => {
  const dates = ['2026-09-27', '2026-10-25', '2026-11-29', '2026-12-27']
  it('counts only from the day the plan was shared', () => {
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: null, today: '2026-10-20' }))
      .toEqual({ dueOn: null, since: null, next: '2026-10-25' })
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: null, today: '2026-10-25' }))
      .toEqual({ dueOn: '2026-10-25', since: '2026-10-25', next: '2026-11-29' })
  })

  it('a missed date stays due; with two passed, one evaluation closes both', () => {
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: null, today: '2026-11-10' }))
      .toEqual({ dueOn: '2026-10-25', since: '2026-10-25', next: '2026-11-29' })
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: null, today: '2026-12-01' }))
      .toEqual({ dueOn: '2026-11-29', since: '2026-10-25', next: '2026-12-27' })
  })

  it('once published, the next is due after it', () => {
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: '2026-11-29', today: '2026-12-01' }))
      .toEqual({ dueOn: null, since: null, next: '2026-12-27' })
    expect(evaluationDue({ dates, sharedOn: '2026-10-01', lastDueOn: '2026-12-27', today: '2027-01-05' }))
      .toEqual({ dueOn: null, since: null, next: null })
  })

  it('is the academy’s day: 21:30 UTC on 28 Nov is already the 29th in Dubai, still the 28th in Athens', () => {
    // Every 4 weeks back from 13 Jun: 1 Nov, 29 Nov, 27 Dec.
    const plan = { starts_on: '2026-09-01', ends_on: '2027-06-13', shared_at: '2026-10-01T08:00:00Z', eval_every: '4w' }
    const now = new Date('2026-11-28T21:30:00Z')
    expect(squadEvaluation({ plan, lastDueOn: '2026-11-01', zone: 'Asia/Dubai', now }))
      .toEqual({ today: '2026-11-29', sharedOn: '2026-10-01', due: { dueOn: '2026-11-29', since: '2026-11-29', next: '2026-12-27' } })
    expect(squadEvaluation({ plan, lastDueOn: '2026-11-01', zone: 'Europe/Athens', now }))
      .toEqual({ today: '2026-11-28', sharedOn: '2026-10-01', due: { dueOn: null, since: null, next: '2026-11-29' } })
  })

  it('counts the share day in the academy’s day too', () => {
    // Shared at 20:30 UTC on 25 Oct: already the 26th in Dubai (UTC+4), so that Sunday's date came before the share
    // there; still the 25th in Athens (UTC+2 from that morning), so it counts there.
    // Every 4 weeks back from 6 Jun: 25 Oct, 22 Nov.
    const plan = { starts_on: '2026-09-01', ends_on: '2027-06-06', shared_at: '2026-10-25T20:30:00Z', eval_every: '4w' }
    const now = new Date('2026-10-27T10:00:00Z')
    expect(squadEvaluation({ plan, lastDueOn: null, zone: 'Asia/Dubai', now }).due).toEqual({ dueOn: null, since: null, next: '2026-11-22' })
    expect(squadEvaluation({ plan, lastDueOn: null, zone: 'Europe/Athens', now }).due.dueOn).toBe('2026-10-25')
  })

  it('says it in words', () => {
    expect(nextDateLine({ dueOn: '2026-11-29', since: '2026-10-25', next: null }, '2026-12-01')).toBe('Due now, since Sun 25 Oct.')
    expect(nextDateLine({ dueOn: null, since: null, next: '2026-12-27' }, '2026-12-01')).toBe('Next report Sun 27 Dec 2026.')
    expect(nextDateLine({ dueOn: null, since: null, next: null }, '2027-01-05')).toBe('No report is left this season.')
    // Every 4 weeks back from 31 Jan: 11 Oct, 8 Nov, …
    expect(firstDateLine({ ...season, every: '4w', today: '2026-10-26' })).toMatch(/^First report Sun 8 Nov 2026: /)
    expect(firstDateLine({ startsOn: null, endsOn: null, every: '4w', today: '2026-10-26' })).toBe('Add the season’s dates to see your report days.')
  })
})

describe('TRAK-364 ratings', () => {
  it('each player starts from their latest six, however they were given', () => {
    const latest = latestRatings([
      { squad_player_id: 'a', created_at: '2026-10-01T10:00:00Z', ...r(4) },
      { squad_player_id: 'a', created_at: '2026-11-01T10:00:00Z', ...r(7) },
      { squad_player_id: 'a', created_at: '2026-09-01T10:00:00Z', ...r(2) },
      { squad_player_id: 'b', created_at: null, ...r(9) },
    ])
    expect(latest.get('a')).toEqual(r(7))
    expect(latest.has('b')).toBe(false)
  })

  it('a player with ratings is rated from the start; one without starts at 5 and isn’t', () => {
    expect(startEntry(r(7))).toEqual({ ratings: r(7), note: '', rated: true })
    expect(startEntry(undefined)).toEqual({ ratings: r(5), note: '', rated: false })
  })

  it('the band moves up or down from last time', () => {
    expect(bandMove(r(7), r(6))).toBe(1)
    expect(bandMove(r(4), r(6))).toBe(-1)
    expect(bandMove({ ...r(6), physical: 7 }, r(6))).toBe(0)
    expect(bandMove(r(7), null)).toBe(0)
  })

  // TRAK-531: as report_note, for the player and parents; `note` was the message to the player alone.
  it('sends each player once, with the six ratings and the note trimmed', () => {
    expect(toPublish(['a'], { a: { ratings: r(6), note: '  Keep going.  ', rated: true } }))
      .toEqual([{ squad_player_id: 'a', ...r(6), report_note: 'Keep going.' }])
  })
})
