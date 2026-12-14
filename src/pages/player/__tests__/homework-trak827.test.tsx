/**
 * TRAK-827 (IDP 17/27, index TRAK-810): the player does homework. It arrives with the report and runs until the next
 * report day; on Home it waits in From Coach (My tasks in the old look) with this week's count and Done, and opens the
 * drill page with its steps. Done counts up to the weekly number, then says "Done for this week". The report's story
 * shows it after the coach's message. Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format, parseISO } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { dayInZone } from '@/lib/evaluation'
import { storySteps, type PlayerReport } from '@/lib/player-report'
import { doneThisWeek, homeworkRuns } from '@/lib/training/library/homework'

const today = dayInZone('UTC', new Date())
const shift = (days: number) => format(addDays(parseISO(today), days), 'yyyy-MM-dd')
const day = (d: string) => format(parseISO(d), 'EEE d MMM')

type Row = { id: string; area: string; drill: string; per_week: number; starts_on: string; ends_on: string; homework_done: { week: number }[] }
/** Given 10 days ago (week 1 now), until the next report day in 18 days; done once last week and once this week. */
const running = (): Row => ({ id: 'hw-1', area: 'physical', drill: 'hop-and-stick', per_week: 2, starts_on: shift(-10), ends_on: shift(18),
  homework_done: [{ week: 0 }, { week: 1 }] })

describe('TRAK-827: the week and the run', () => {
  const h = { per_week: 2, starts_on: '2026-12-06', ends_on: '2027-01-03' }
  it("counts this week's Done only, from the day it was given until the next report day", () => {
    expect(doneThisWeek({ ...h, weeks: [0, 0, 1] }, '2026-12-12')).toBe(2)
    expect(doneThisWeek({ ...h, weeks: [0, 0, 1] }, '2026-12-13')).toBe(1)
    expect(doneThisWeek({ ...h, weeks: [] }, '2026-12-20')).toBe(0)
    expect(homeworkRuns(h, '2026-12-05')).toBe(false)
    expect(homeworkRuns(h, '2026-12-06')).toBe(true)
    expect(homeworkRuns(h, '2027-01-02')).toBe(true)
    expect(homeworkRuns(h, '2027-01-03')).toBe(false)
  })
  it("the story shows the homework after the coach's message, when the report has some", () => {
    const report = { objectives: [], next_period: null, homework: [{ id: 'x', area: 'physical', drill: 'skipping', per_week: 1, ends_on: '2027-01-03' }] } as unknown as PlayerReport
    expect(storySteps('Well done', report)).toEqual(['progress', 'coach', 'homework'])
    expect(storySteps('Well done', { ...report, homework: [] })).toEqual(['progress', 'coach'])
  })
})

let n = 0
function backend({ rows = [running()], idp = true, look = true, refuse = false }: { rows?: Row[]; idp?: boolean; look?: boolean; refuse?: boolean } = {}) {
  const me = { id: `player-827-${++n}` }
  signInAs(me)
  const done: string[] = []
  const season = {
    squad: 'U16', squad_player_id: 'sq-827', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
    starts_on: shift(-60), ends_on: shift(60), shared_at: `${shift(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
    last_evaluation_on: shift(-10), time_zone: 'UTC', objectives: [], season_objectives: [],
  }
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-827', coach_user_id: 'coach-827', age_group: 'U16', status: 'active', player_reflections: [{ report_day: null }] }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    table('player_reflections', []), table('game_lineup_for_players', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(look ? ['player_look'] : []), ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpcRows('season_plan_for_player', [season]), rpc('my_locked_reports', () => []),
    http.get(`${SUPABASE_URL}/rest/v1/player_homework`, () => HttpResponse.json(rows)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/mark_homework_done`, async ({ request }) => {
      const { p_homework_id } = await request.json() as { p_homework_id: string }
      if (refuse) return HttpResponse.json({ code: 'P0001', message: 'Done for this week', details: null, hint: null }, { status: 400 })
      done.push(p_homework_id)
      rows.find(r => r.id === p_homework_id)!.homework_done.push({ week: 1 })
      return HttpResponse.json(2)
    }),
  )
  return done
}

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-827: on Home', () => {
  it('waits in From Coach with the week\'s count; Done counts it, then "Done for this week" stays until Home opens again', async () => {
    const user = userEvent.setup()
    const ended = { ...running(), id: 'hw-old', drill: 'skipping', starts_on: shift(-38), ends_on: shift(-10) }
    const later = { ...running(), id: 'hw-later', drill: 'quick-feet', starts_on: shift(1) }
    const done = backend({ rows: [running(), ended, later] })
    renderApp('/player/home')
    const link = await screen.findByRole('link', { name: 'Hop and stick' }, { timeout: 8000 })
    const box = link.closest('section')!
    expect(box.querySelector('#home-from-coach')).toHaveTextContent('From Coach Xabi Alonso')
    const row = link.closest('article')!
    expect(row).toHaveTextContent('Homework · 1 of 2 this week')
    expect(within(box).queryByRole('link', { name: 'Skipping' })).toBeNull()
    expect(within(box).queryByRole('link', { name: 'Quick feet' })).toBeNull()

    await user.click(within(row).getByRole('button', { name: 'Done: Hop and stick' }))
    await waitFor(() => expect(done).toEqual(['hw-1']))
    expect(await within(row).findByText('Done for this week')).toBeInTheDocument()
    expect(row).toHaveTextContent('Homework · 2 of 2 this week')
    expect(within(row).queryByRole('button', { name: /^Done/ })).toBeNull()
  }, 20_000)

  it('none with idp off', async () => {
    backend({ idp: false })
    renderApp('/player/home')
    await screen.findByRole('heading', { name: 'Working on' }, { timeout: 8000 })
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(screen.queryByRole('link', { name: 'Hop and stick' })).toBeNull()
  }, 20_000)

  it('the old look puts it in My tasks', async () => {
    backend({ look: false })
    renderApp('/player/home')
    const tasks = (await screen.findByRole('heading', { name: 'My tasks' }, { timeout: 8000 })).closest('section')!
    expect(await within(tasks).findByRole('link', { name: 'Hop and stick' })).toBeInTheDocument()
    expect(tasks).toHaveTextContent('Homework · 1 of 2 this week')
  }, 20_000)
})

describe('TRAK-827: the drill page', () => {
  it('the band, the drill, its steps, how often until when, this week, and Done', async () => {
    const user = userEvent.setup()
    const done = backend()
    renderApp('/player/home/homework/hw-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Hop and stick' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText('Homework · Physical')).toBeInTheDocument()
    expect(screen.getByText('8 min')).toBeInTheDocument()
    expect(screen.getByText(`2× a week until ${day(shift(18))}`, { exact: false })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    const week = screen.getByRole('region', { name: 'This week' })
    expect(week).toHaveTextContent('1 of 2')
    await user.click(screen.getByRole('button', { name: 'Done: Hop and stick' }))
    await waitFor(() => expect(done).toEqual(['hw-1']))
    expect(await screen.findByText('Done for this week')).toBeInTheDocument()
    expect(week).toHaveTextContent('2 of 2')
    await user.click(screen.getByRole('button', { name: 'Home' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
  }, 20_000)

  it('a refusal shows in words', async () => {
    const user = userEvent.setup()
    backend({ refuse: true })
    renderApp('/player/home/homework/hw-1')
    await user.click(await screen.findByRole('button', { name: 'Done: Hop and stick' }, { timeout: 8000 }))
    expect(await screen.findByText('Done for this week')).toBeInTheDocument()
  }, 20_000)

  it('one the player was never given goes Home', async () => {
    backend()
    renderApp('/player/home/homework/hw-nope')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
  }, 20_000)
})
