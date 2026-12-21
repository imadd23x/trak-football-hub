/**
 * TRAK-669 (coach–player rename 2/6, Makis's contract): a task's card and its one answer are TaskCard and
 * ConfirmButton in src/components/trak/, and the app reads and answers tasks through fetchMyTasks, answerTask and
 * undoTask. Nothing on screen changes: the same words, buttons and names as My tasks had (TRAK-579).
 * TRAK-697: ConfirmButton is now AnswerButton under its contract name; answered says "You said …". The due day is
 * always five days ahead, so the card never turns into a "due today" one as the calendar moves.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse, type JsonBodyType } from 'msw'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'
import { ConfirmButton, TaskCard } from '@/components/trak'
import { answerTask, fetchMyTasks, undoTask, type MyTask } from '@/lib/tasks'

afterEach(() => cleanup())

const DUE = new Date(Date.now() + 5 * 86_400_000).toISOString()
const task = (over: Partial<MyTask> = {}): MyTask => ({
  task_id: 't-1', title: 'Bring water', source_type: 'manual', source_id: null, answer_kind: 'got_it',
  due_at: DUE, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false, coach_name: null, sent_at: '2026-11-30T09:00:00Z', ...over,
})

describe('TRAK-669: ConfirmButton', () => {
  it('asks with the answer the coach wants, named after its task', async () => {
    const onAnswer = vi.fn()
    render(<ConfirmButton label="Done" name="Bring shin pads" answered={false} onAnswer={onAnswer} onUndo={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Done: Bring shin pads' }))
    expect(onAnswer).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  // TRAK-697 (R8): answered says "You said …", as the bell does (TRAK-678).
  it('answered: "You said" and the word, and Undo beside it', async () => {
    const onUndo = vi.fn()
    render(<ConfirmButton label="Got it" name="Bring water" answered onAnswer={vi.fn()} onUndo={onUndo} />)
    expect(screen.getByText('You said “Got it”')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Undo Got it: Bring water' }))
    expect(onUndo).toHaveBeenCalledOnce()
  })

  it('outdated asks again, even when answered', () => {
    render(<ConfirmButton label="Got it" answered outdated onAnswer={vi.fn()} onUndo={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Got it' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('with no Undo, answered is only what was said', () => {
    render(<ConfirmButton label="Got it" answered onAnswer={vi.fn()} />)
    expect(screen.getByText('You said “Got it”')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('offline, its buttons wait', () => {
    render(<ConfirmButton label="Got it" name="Bring water" answered={false} disabled onAnswer={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Got it: Bring water' })).toBeDisabled()
  })
})

describe('TRAK-669: TaskCard', () => {
  it('says what, from whom and when, and answers through its ConfirmButton', async () => {
    const onAnswer = vi.fn()
    render(<MemoryRouter><TaskCard task={task()} offline={false} onAnswer={onAnswer} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Bring water' })).toBeInTheDocument()
    expect(screen.getByText(/^From Coach, due /)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Got it: Bring water' }))
    expect(onAnswer).toHaveBeenCalledWith(false)
  })

  it('a changed one says Updated and asks again; an answered one offers Undo', async () => {
    const onAnswer = vi.fn()
    const { rerender } = render(<MemoryRouter><TaskCard task={task({ answered: true, outdated: true })} offline={false} onAnswer={onAnswer} /></MemoryRouter>)
    expect(screen.getByText('Updated')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Got it: Bring water' })).toBeInTheDocument()
    rerender(<MemoryRouter><TaskCard task={task({ answered: true })} offline={false} onAnswer={onAnswer} /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: 'Undo Got it: Bring water' }))
    expect(onAnswer).toHaveBeenCalledWith(true)
  })

  it('TRAK-688: a training plan changed after the Got it says Updated, and the Got it stands', () => {
    render(<MemoryRouter><TaskCard task={task({ source_type: 'training_plan', source_id: 'ev-1', title: 'Training plan: Rondos', answered: true, updated: true })}
      offline={false} onAnswer={vi.fn()} /></MemoryRouter>)
    expect(screen.getByText('Updated')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo Got it: Training plan: Rondos' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Got it: Training plan: Rondos' })).toBeNull()
  })

  it("a training plan's task opens the plan", () => {
    render(<MemoryRouter><TaskCard task={task({ source_type: 'training_plan', source_id: 'ev-1', title: 'Training plan: Rondos' })} offline={false} onAnswer={vi.fn()} /></MemoryRouter>)
    expect(screen.getByRole('link', { name: 'Training plan: Rondos' })).toHaveAttribute('href', '/player/event/ev-1')
  })
})

describe('TRAK-669: fetchMyTasks, answerTask, undoTask', () => {
  const calls: { fn: string; body: unknown }[] = []
  const record = (fn: string, reply: JsonBodyType = null) => http.post(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, async ({ request }) => {
    calls.push({ fn, body: await request.json().catch(() => null) })
    return HttpResponse.json(reply)
  })

  it('call my_tasks, respond_to_task and undo_task_response, for the signed-in player or a named child', async () => {
    calls.length = 0
    server.use(record('my_tasks', [task()]), record('respond_to_task'), record('undo_task_response'))
    expect(await fetchMyTasks()).toEqual([task()])
    await answerTask('t-1')
    await undoTask('t-1', 'child-1')
    expect(calls).toEqual([
      { fn: 'my_tasks', body: {} },
      { fn: 'respond_to_task', body: { p_task_id: 't-1' } },
      { fn: 'undo_task_response', body: { p_task_id: 't-1', p_child: 'child-1' } },
    ])
  })

  it('a refusal is an error the caller sees', async () => {
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/respond_to_task`, () =>
      HttpResponse.json({ code: '42501', message: "This task isn't open for you" }, { status: 403 })))
    await expect(answerTask('t-1')).rejects.toMatchObject({ code: '42501' })
  })
})
