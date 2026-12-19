import { describe, it, expect } from 'vitest'
import { openThenDone, upcomingSteps, weekStatus, type HomeMatch, type HomeTodo, type HomeTraining } from '../home-todos'
import { weeksLeft } from '../season-plan'

/* TRAK-922 (Coach reimagined 1/6): Home's To-do puts the open to-dos first and the done ones at the bottom; Next 7 days
   says where each training's and match's plan is; a season plan row shows its weeks left as a number. Athens time, as
   home-todos.test.ts: Wed 25 Nov 2026 is today, the events are on Fri 27 Nov. */
const Z = 'Europe/Athens'
const NOW = Date.parse('2026-11-25T10:00:00+02:00')

const todo = (key: string, done: boolean): { todo: HomeTodo } => ({
  todo: { key, kind: 'own', group: 'yours', rank: 9, urgent: false, done, squad: null, eventId: null, at: 0, opensAt: null, leavesAt: null },
})
const keys = (items: { todo: HomeTodo }[]) => items.map(item => item.todo.key)

describe('the To-do: open first, then done', () => {
  it('keeps the open ones in their order, then the done ones in theirs', () => {
    const items = [todo('a', true), todo('b', false), todo('c', true), todo('d', false)]
    const { open, done } = openThenDone(items)
    expect(keys(open)).toEqual(['b', 'd'])
    expect(keys(done)).toEqual(['a', 'c'])
  })

  it('every to-do lands in exactly one of the two', () => {
    expect(openThenDone([]).open).toEqual([])
    const { open, done } = openThenDone([todo('a', false)])
    expect(keys([...open, ...done])).toEqual(['a'])
  })
})

const training = (id: string, extra: Partial<HomeTraining> = {}): HomeTraining => ({
  id, squad: 'U17', starts_at: '2026-11-27T17:00:00+02:00', ends_at: '2026-11-27T18:15:00+02:00', start_time: '17:00',
  published: true, cancelled: false, planned: true, registeredAt: null, notedAt: null, ...extra,
})
const match = (id: string, extra: Partial<HomeMatch> = {}): HomeMatch => ({
  id, squad: 'U17', starts_at: '2026-11-27T16:00:00+02:00', ends_at: '2026-11-27T17:30:00+02:00', published: true, cancelled: false,
  plan: { drafted: true, shared: true }, evaluatedAt: null, publishedAt: null, remindAt: null, ...extra,
})
/** What Next 7 days says for one event: its step from upcomingSteps, or none when nothing is missing. */
const status = ({ trainings = [], matches = [] }: { trainings?: HomeTraining[]; matches?: HomeMatch[] }) =>
  weekStatus(upcomingSteps({ trainings, matches, now: NOW, zone: Z })[0])

describe('Next 7 days: the status word per event', () => {
  it('a training: No plan, Draft (planned, not shared), Ready', () => {
    expect(status({ trainings: [training('t', { planned: false })] })).toBe('noPlan')
    expect(status({ trainings: [training('t', { published: false })] })).toBe('draft')
    expect(status({ trainings: [training('t')] })).toBe('ready')
  })

  it('a match: its logistics, No plan, Draft, changes not shared, Ready', () => {
    expect(status({ matches: [match('m', { published: false })] })).toBe('logistics')
    expect(status({ matches: [match('m', { plan: { drafted: false, shared: false } })] })).toBe('noPlan')
    expect(status({ matches: [match('m', { plan: { drafted: true, shared: false } })] })).toBe('draft')
    expect(status({ matches: [match('m', { plan: { drafted: true, shared: true, sharedAt: '2026-11-24T10:00:00Z', changes: 2 } })] })).toBe('changes')
    expect(status({ matches: [match('m')] })).toBe('ready')
  })
})

describe('a season plan row: the weeks left', () => {
  const plan = { starts_on: '2026-09-01', ends_on: '2027-05-30' }
  it('counts whole weeks to the last day, at least 1', () => {
    expect(weeksLeft(plan, '2026-12-19')).toBe(24)
    expect(weeksLeft(plan, '2027-05-30')).toBe(1)
    expect(weeksLeft(plan, '2027-05-24')).toBe(1)
    expect(weeksLeft(plan, '2027-05-23')).toBe(1)
    expect(weeksLeft(plan, '2027-05-22')).toBe(2)
  })
  it('has no number before the season, after it, or without both dates', () => {
    expect(weeksLeft(plan, '2026-08-31')).toBeNull()
    expect(weeksLeft(plan, '2027-05-31')).toBeNull()
    expect(weeksLeft({ starts_on: null, ends_on: '2027-05-30' }, '2026-12-19')).toBeNull()
  })
})
