import { describe, expect, it } from 'vitest'
import { evaluationDates } from '@/lib/evaluation'
import { rulerWeeks } from '@/lib/season-plan-page'

// TRAK-924: the season plan's week ruler. A season of 1 Sept 2026 – 30 May 2027 (a Sunday), a report every 4 weeks.
const startsOn = '2026-09-01', endsOn = '2027-05-30'
const days = evaluationDates({ startsOn, endsOn, every: '4w' })
const kinds = (weeks: ReturnType<typeof rulerWeeks>) => weeks.filter(w => w.report).map(w => `${w.report!.n}:${w.kind}`)

describe('rulerWeeks', () => {
  it('has one week per Monday, from the week the season starts to the week it ends', () => {
    const weeks = rulerWeeks({ startsOn, endsOn, days, lastSent: null, sharedOn: startsOn, today: '2026-08-01' })
    expect(days).toEqual(['2026-09-20', '2026-10-18', '2026-11-15', '2026-12-13', '2027-01-10', '2027-02-07', '2027-03-07', '2027-04-04', '2027-05-02', '2027-05-30'])
    expect(weeks).toHaveLength(39)
    expect(weeks[0].monday).toBe('2026-08-31')
    expect(weeks.at(-1)!.monday).toBe('2027-05-24')
    expect(weeks.every(w => new Date(`${w.monday}T12:00:00Z`).getUTCDay() === 1)).toBe(true)
    // Before the season every report is still to come, and no week has passed.
    expect(kinds(weeks).every(k => k.endsWith(':coming'))).toBe(true)
    expect(weeks.filter(w => !w.report).every(w => w.kind === 'plain')).toBe(true)
  })

  it('marks sent, the one due, and coming; this week; past and plain weeks', () => {
    const weeks = rulerWeeks({ startsOn, endsOn, days, lastSent: '2026-11-15', sharedOn: startsOn, today: '2026-12-19' })
    expect(kinds(weeks)).toEqual(['1:sent', '2:sent', '3:sent', '4:due', '5:coming', '6:coming', '7:coming', '8:coming', '9:coming', '10:coming'])
    expect(weeks.filter(w => w.kind === 'today').map(w => w.monday)).toEqual(['2026-12-14'])
    const plain = weeks.filter(w => !w.report)
    expect(plain.filter(w => w.monday < '2026-12-14').every(w => w.kind === 'past')).toBe(true)
    expect(plain.filter(w => w.monday > '2026-12-14').every(w => w.kind === 'plain')).toBe(true)
  })

  it('lets a report week win over this week', () => {
    const weeks = rulerWeeks({ startsOn, endsOn, days, lastSent: '2026-11-15', sharedOn: startsOn, today: '2026-12-13' })
    expect(weeks.find(w => w.monday === '2026-12-07')).toMatchObject({ kind: 'due', report: { n: 4, day: '2026-12-13' } })
    expect(weeks.some(w => w.kind === 'today')).toBe(false)
    // The day before, report 4 is still to come.
    const before = rulerWeeks({ startsOn, endsOn, days, lastSent: '2026-11-15', sharedOn: startsOn, today: '2026-12-12' })
    expect(before.find(w => w.monday === '2026-12-07')!.kind).toBe('coming')
  })

  it('leaves a report day that passed before the plan was shared as past: it was never due', () => {
    const weeks = rulerWeeks({ startsOn, endsOn, days, lastSent: null, sharedOn: '2026-10-01', today: '2026-12-19' })
    expect(kinds(weeks).slice(0, 5)).toEqual(['1:past', '2:due', '3:due', '4:due', '5:coming'])
  })

  it('names each month once, under the first week that starts in it', () => {
    const weeks = rulerWeeks({ startsOn, endsOn, days, lastSent: null, sharedOn: startsOn, today: '2026-12-19' })
    expect(weeks.filter(w => w.month).map(w => w.month)).toEqual([
      '2026-09-01', '2026-10-05', '2026-11-02', '2026-12-07', '2027-01-04', '2027-02-01', '2027-03-01', '2027-04-05', '2027-05-03',
    ])
  })

  it('redraws when the schedule changes', () => {
    const six = evaluationDates({ startsOn, endsOn, every: '6w' })
    const weeks = rulerWeeks({ startsOn, endsOn, days: six, lastSent: null, sharedOn: startsOn, today: '2026-08-01' })
    expect(weeks.filter(w => w.report).map(w => w.report!.day)).toEqual(six)
    expect(six).toHaveLength(6)
  })
})
