/**
 * TRAK-991 (Imad, 22 Dec): a safe save shows first. The screen changes while the server is still answering; when the
 * save fails, only that change goes back and a toast says so. Here: the coach's own to-dos, a player's homework, and
 * Can't make it with its Undo. Squad > Availability is in squad-views-trak250.test.tsx. Footballers' names.
 */
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '@/lib/query-client'
import { useLinkedTodos, useOwnTodos, useRemoveTodo, useSetUrgent, useTickTodo, useUntickTodo } from '@/components/coach/home/useOwnTodos'
import { useMarkHomeworkDone, useMyHomework } from '@/lib/my-homework'
import { CantMakeItButton, UndoCantMakeIt } from '@/components/parent/CantMakeIt'
import type { PlayerEvent } from '@/lib/player-events'
import { server } from '../../tests/msw/server'
import { SUPABASE_URL } from '../../tests/msw/supabase'

const said = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: said.error, success: vi.fn() }) }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me-991' }, profile: null }) }))

const at = (path: string) => `${SUPABASE_URL}/rest/v1/${path}`
let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

/** The server's answer waits until the test lets it go. */
let answer: (ok: boolean) => void
let held: Promise<boolean>
const hold = () => { held = new Promise(resolve => { answer = resolve }) }
const reply = async (change: () => void) => {
  if (!await held) return HttpResponse.json({ message: 'unavailable' }, { status: 500 })
  change()
  return new HttpResponse(null, { status: 204 })
}
beforeEach(() => { client = createQueryClient(); said.error.mockClear(); hold() })
afterEach(() => { cleanup(); client.clear() })

describe("the coach's own to-dos", () => {
  type Row = { id: string; title: string; due_on: string; urgent: boolean; done_at: string | null; created_at: string; calendar_event_id: string | null }
  let rows: Row[]
  beforeEach(() => {
    rows = ['a', 'b'].map((id, i) => ({ id, title: `To-do ${id}`, due_on: '2026-12-24', urgent: false, done_at: i ? '2026-12-24T08:00:00Z' : null,
      created_at: `2026-12-2${i}T08:00:00Z`, calendar_event_id: `ev-${id}` }))
    const idOf = (request: Request) => new URL(request.url).searchParams.get('id')!.slice(3)
    server.use(
      http.get(at('coach_todos'), () => HttpResponse.json(rows)),
      http.patch(at('coach_todos'), async ({ request }) => {
        const body = await request.json() as Partial<Row>
        return reply(() => { rows = rows.map(row => row.id === idOf(request) ? { ...row, ...body } : row) })
      }),
      http.delete(at('coach_todos'), ({ request }) => reply(() => { rows = rows.filter(row => row.id !== idOf(request)) })),
    )
  })
  const show = async () => {
    const { result } = renderHook(() => ({ own: useOwnTodos('me-991'), linked: useLinkedTodos('me-991'), tick: useTickTodo(), untick: useUntickTodo(),
      urgent: useSetUrgent(), remove: useRemoveTodo() }), { wrapper })
    await waitFor(() => expect(result.current.own.data && result.current.linked.data).toHaveLength(2))
    return result
  }
  type Screen = Awaited<ReturnType<typeof show>>
  const row = (result: Screen, id: string) => result.current.own.data!.find(todo => todo.id === id)
  const cases: [string, (result: Screen) => void, (result: Screen) => unknown, unknown, unknown][] = [
    ['ticking one', r => r.current.tick.mutate('a'), r => [!!row(r, 'a')!.doneAt, !!r.current.linked.data!.find(t => t.id === 'a')!.doneAt], [false, false], [true, true]],
    ['taking the tick off', r => r.current.untick.mutate('b'), r => row(r, 'b')!.doneAt, '2026-12-24T08:00:00Z', null],
    ['marking one urgent', r => r.current.urgent.mutate({ id: 'a', urgent: true }), r => row(r, 'a')!.urgent, false, true],
    ['removing one', r => r.current.remove.mutate('a'), r => r.current.own.data!.map(todo => todo.id), ['a', 'b'], ['b']],
  ]
  it.each(cases)('%s shows before the server answers, and goes back when it fails', async (_what, act_, read, before, after) => {
    const result = await show()
    expect(read(result)).toEqual(before)
    act(() => act_(result))
    await waitFor(() => expect(read(result)).toEqual(after))
    answer(false)
    await waitFor(() => expect(read(result)).toEqual(before))
  })

  it('a second tap made meanwhile keeps its change when the first one fails', async () => {
    const result = await show()
    act(() => result.current.tick.mutate('a'))
    await waitFor(() => expect(row(result, 'a')!.doneAt).toBeTruthy())
    const first = answer
    hold()
    act(() => result.current.untick.mutate('b'))
    await waitFor(() => expect(row(result, 'b')!.doneAt).toBeNull())
    first(false)
    await waitFor(() => expect(row(result, 'a')!.doneAt).toBeNull())
    expect(row(result, 'b')!.doneAt).toBeNull()
    answer(true)
    await waitFor(() => expect(rows.find(r => r.id === 'b')!.done_at).toBeNull())
  })
})

describe("a player's homework", () => {
  it('Done counts at once, and the count goes back when the save fails', async () => {
    const today = new Date().toISOString().slice(0, 10)
    server.use(
      http.get(at('player_homework'), () => HttpResponse.json([{ id: 'hw-1', area: 'physical', drill: 'skipping', title: null, steps: null, per_week: 2,
        starts_on: today, ends_on: '2099-01-01', homework_done: [] }])),
      http.post(at('rpc/mark_homework_done'), () => reply(() => {})),
    )
    const { result } = renderHook(() => ({ read: useMyHomework(), mark: useMarkHomeworkDone() }), { wrapper })
    await waitFor(() => expect(result.current.read.data).toHaveLength(1))
    act(() => result.current.mark.mutate({ id: 'hw-1', week: 0 }))
    await waitFor(() => expect(result.current.read.data![0].weeks).toEqual([0]))
    answer(false)
    await waitFor(() => expect(result.current.read.data![0].weeks).toEqual([]))
  })
})

describe("Can't make it", () => {
  const EVENT = { id: 'ev-1', kind: 'training', title: 'Training', date: '2099-11-14', time: '10:00', startsAt: '2099-11-14T06:00:00Z', status: 'scheduled' } as PlayerEvent
  const CHILD = { id: 'child-1', name: 'Paolo Maldini' }
  const LIST = ['parent', 'absence', 'child-1', 'coming-up', 'ev-0,ev-1']
  const answers = () => Object.fromEntries(client.getQueryData<Map<string, string | null>>(LIST)!)
  beforeEach(() => {
    server.use(
      http.get(at('squad_players'), () => HttpResponse.json([{ id: 'sq-1' }])),
      http.get(at('event_absences'), () => HttpResponse.json(null)),
      http.post(at('rpc/report_cant_make_it'), () => reply(() => {})),
      http.post(at('rpc/undo_cant_make_it'), () => reply(() => {})),
    )
  })

  it("closes its sheet and marks the event at once; a failed save takes the mark off and a toast says so", async () => {
    client.setQueryData(LIST, new Map([['ev-0', 'holiday']]))
    const user = userEvent.setup()
    render(<CantMakeItButton event={EVENT} child={CHILD} />, { wrapper })
    await user.click(screen.getByRole('button', { name: "Can't make it" }))
    await user.click(await screen.findByRole('radio', { name: 'School' }, { timeout: 5000 }))
    await user.click(screen.getByRole('button', { name: 'Tell the coach' }))
    await waitFor(() => expect(answers()).toEqual({ 'ev-0': 'holiday', 'ev-1': 'school' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(said.error).not.toHaveBeenCalled()
    answer(false)
    await waitFor(() => expect(answers()).toEqual({ 'ev-0': 'holiday' }))
    expect(said.error).toHaveBeenCalledWith("Couldn't send. Check your connection and try again.")
  })

  it('Undo on a row does the same, and a failure brings the reason back', async () => {
    client.setQueryData(LIST, new Map([['ev-1', 'school']]))
    render(<UndoCantMakeIt event={EVENT} child={CHILD} label="Undo" />, { wrapper })
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(answers()).toEqual({}))
    answer(false)
    await waitFor(() => expect(answers()).toEqual({ 'ev-1': 'school' }))
    expect(said.error).toHaveBeenCalledWith("Couldn't send. Check your connection and try again.")
  })
})
