/**
 * TRAK-677 (Makis's rules for every player screen, checked 1 Dec): each task card says who it's from plus what it's
 * about ("From Coach, training plan"), and My tasks, its cards and the bell's announcements follow the language
 * switch. English stays word for word as it was. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { dueLabel } from '@/lib/tasks'
import { showLanguage } from '@/lib/i18n'

/** TRAK-963: after a comma the due day starts small, "due Fri 4 Dec". */
const low = (text: string) => text.charAt(0).toLocaleLowerCase() + text.slice(1)

let n = 0
let PLAYER = { id: 'player-677' }
let answered: Record<string, boolean> = {}
// TRAK-684: whether the database sends the coach's name (the plan's task carries the "Coach" placeholder).
let named = false
const nameOf = (id: string) => (named ? (id === 'plan' ? 'Coach' : 'Alex Ferguson') : null)

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString()
const DUE = inDays(2)
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const NOTICE = { id: 'an-1', body: 'Bring your passport.', link: 'https://example.org/passport', published_at: ago(1), time_zone: 'Asia/Dubai' }
const TASKS = [
  { task_id: 'by-hand', title: 'Bring water', source_type: 'manual', source_id: null, answer_kind: 'done' },
  { task_id: 'plan', title: 'Training plan: Finishing', source_type: 'training_plan', source_id: 'tuesday', answer_kind: 'got_it' },
  { task_id: 'notice', title: NOTICE.body, source_type: 'announcement', source_id: NOTICE.id, answer_kind: 'got_it' },
].map((t, i) => ({ ...t, due_at: DUE, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false, sent_at: ago(3 - i) }))

beforeEach(() => {
  answered = {}
  named = false
  PLAYER = { id: `player-677-${++n}` }
  signInAs(PLAYER)
  server.use(
    table('profiles', [{ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Angelos Basinas' }]),
    table('player_details', [{ position: 'Midfielder', current_club: 'Rehearsal Athens', age_group: 'U16' }]),
    table('matches', []), table('squad_players', []),
    table('coach_assessments', []), table('coach_shared_feedback', []), table('recognition_awards', []),
    rpcRows('child_events', []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('season_plan_for_player', () => []),
    rpc('my_announcements', () => [{ ...NOTICE, coach_name: named ? 'Alex Ferguson' : null }]),
    rpc('my_tasks', () => TASKS.map(t => ({ ...t, coach_name: nameOf(t.task_id), answered: answered[t.task_id] ?? t.answered }))),
    rpc('respond_to_task', ({ p_task_id }) => { answered[p_task_id as string] = true; return null }),
    rpc('undo_task_response', ({ p_task_id }) => { answered[p_task_id as string] = false; return null }),
  )
})
afterEach(async () => { cleanup(); await showLanguage('en') })

/** A bell row's toggle, by a line it shows (TRAK-685: several rows are "From Coach" now). TRAK-413: the bell's own
 *  words follow the language too, so in Greek a row's name ends "Εμφάνιση λεπτομερειών". */
const SHOW_DETAILS = /(Show details|Εμφάνιση λεπτομερειών)$/
const row = async (panel: HTMLElement, text: string) => {
  await within(panel).findAllByRole('button', { name: SHOW_DETAILS })
  return within(panel).getAllByRole('button', { name: SHOW_DETAILS }).find(b => b.textContent?.includes(text))!
}
const card = (region: HTMLElement, title: string) =>
  within(region).getAllByRole('article').find(article => within(article).getByRole('heading').textContent === title)!

describe('TRAK-677: My tasks says what each task is about, in the language showing', { timeout: 20_000 }, () => {
  it('a training plan\'s card and an announcement\'s say what they are about; a task from "+" says only who', async () => {
    renderApp('/player/home')
    const region = await screen.findByRole('region', { name: 'My tasks' }, { timeout: 5000 })
    const due = dueLabel(DUE, 'Asia/Dubai')
    expect(within(card(region, 'Bring water')).getByText(`From Coach, ${low(due)}`)).toBeInTheDocument()
    expect(within(card(region, 'Training plan: Finishing')).getByText(`From Coach, training plan, ${low(due)}`)).toBeInTheDocument()
    expect(within(card(region, NOTICE.body)).getByText(`From Coach, announcement, ${low(due)}`)).toBeInTheDocument()
  })

  it('in Greek: the heading, who and what, the due day, the answers and Undo', async () => {
    await showLanguage('el')
    renderApp('/player/home')
    const region = await screen.findByRole('region', { name: 'Οι εργασίες μου' }, { timeout: 5000 })
    const due = dueLabel(DUE, 'Asia/Dubai')
    expect(due).toMatch(/^Έως /)
    expect(within(card(region, NOTICE.body)).getByText(`Από τον προπονητή, ανακοίνωση, ${low(due)}`)).toBeInTheDocument()
    expect(within(card(region, 'Training plan: Finishing')).getByText(`Από τον προπονητή, πλάνο προπόνησης, ${low(due)}`)).toBeInTheDocument()
    expect(within(region).getByRole('button', { name: 'Έγινε: Bring water' })).toBeInTheDocument()
    expect(within(region).getByRole('button', { name: `Εντάξει: ${NOTICE.body}` })).toBeInTheDocument()
    await userEvent.click(within(region).getByRole('button', { name: 'Έγινε: Bring water' }))
    expect(await within(region).findByRole('button', { name: 'Αναίρεση Έγινε: Bring water' })).toHaveTextContent('Αναίρεση')
    expect(within(region).getByRole('status')).toHaveTextContent('Έγινε: Bring water')
    expect(region.textContent).not.toMatch(/From Coach|Due |Got it|Undo/)
  })

  it('in Greek: the bell\'s announcement says who it\'s from, its link and its Got it', async () => {
    await showLanguage('el')
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'Οι εργασίες μου' }, { timeout: 5000 })
    await userEvent.click(await screen.findByRole('button', { name: /^Ειδοποιήσεις/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ειδοποιήσεις' })
    const item = await row(panel, NOTICE.body)
    expect(item).toHaveAccessibleName(/^Από τον προπονητή, /)
    await userEvent.click(item)
    expect(within(panel).getByRole('link', { name: 'Άνοιγμα συνδέσμου' })).toHaveAttribute('href', NOTICE.link)
    expect(within(panel).getByRole('button', { name: `Εντάξει: ${NOTICE.body}` })).toHaveTextContent('Εντάξει')
  })

  it('TRAK-678 in Greek: an answered announcement says so in words in the bell, with no tick', async () => {
    answered = { notice: true }
    await showLanguage('el')
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'Οι εργασίες μου' }, { timeout: 5000 })
    await userEvent.click(await screen.findByRole('button', { name: /^Ειδοποιήσεις/ }))
    const panel = await screen.findByRole('dialog', { name: 'Ειδοποιήσεις' })
    await userEvent.click(await row(panel, NOTICE.body))
    const said = within(panel).getByText('Απαντήσατε «Εντάξει»')
    expect(said.querySelector('svg')).toBeNull()
    // Kostas, 1 Dec: the bell's own detail size, smaller than the link beside it.
    expect(said).toHaveClass('text-note')
    expect(said.parentElement?.querySelector('svg')).toBeNull()
    expect(within(panel).queryByRole('button', { name: /Εντάξει/ })).toBeNull()
  })

  it('TRAK-684: a card and the bell name the coach who sent it; with no name, "From Coach"', async () => {
    named = true
    renderApp('/player/home')
    const region = await screen.findByRole('region', { name: 'My tasks' }, { timeout: 5000 })
    const due = dueLabel(DUE, 'Asia/Dubai')
    expect(within(card(region, 'Bring water')).getByText(`From Coach Alex Ferguson, ${low(due)}`)).toBeInTheDocument()
    expect(within(card(region, NOTICE.body)).getByText(`From Coach Alex Ferguson, announcement, ${low(due)}`)).toBeInTheDocument()
    // The "Coach" placeholder is no name: never "Coach Coach".
    expect(within(card(region, 'Training plan: Finishing')).getByText(`From Coach, training plan, ${low(due)}`)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    expect(await row(panel, NOTICE.body)).toHaveAccessibleName(/^From Coach Alex Ferguson, /)
  })

  it('TRAK-685: the bell lists a task from "+" and a training plan, answers the task, and opens the plan', async () => {
    named = true
    renderApp('/player/home')
    const region = await screen.findByRole('region', { name: 'My tasks' }, { timeout: 5000 })
    await userEvent.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    const due = dueLabel(DUE, 'Asia/Dubai')
    expect(within(panel).getByText(`Bring water, ${low(due)}`)).toBeInTheDocument()
    expect(within(panel).getByText(`Training plan: Finishing, ${low(due)}`)).toBeInTheDocument()
    // Newest first: the announcement (sent an hour ago), the plan, then the task from "+".
    const titles = within(panel).getAllByRole('button', { name: /^From Coach.*Show details$/ }).map(b => b.getAttribute('aria-label'))
    expect(titles).toEqual([expect.stringMatching(/^From Coach Alex Ferguson, /), expect.stringMatching(/^From Coach, /), expect.stringMatching(/^From Coach Alex Ferguson, /)])
    await userEvent.click(within(panel).getAllByRole('button', { name: /^From Coach Alex Ferguson, .*Show details$/ })[1])
    await userEvent.click(within(panel).getByRole('button', { name: 'Done: Bring water' }))
    // One answer in both places: My tasks shows it answered.
    expect(await within(region).findByRole('button', { name: 'Undo Done: Bring water' })).toBeInTheDocument()
  })

  it('TRAK-685: the plan in the bell opens the training', async () => {
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'My tasks' }, { timeout: 5000 })
    await userEvent.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    await userEvent.click(await row(panel, 'Training plan: Finishing'))
    expect(within(panel).getByRole('button', { name: 'Open plan' })).toBeInTheDocument()
    // A plan is read before its Got it, on the training's page: no Got it in the bell.
    expect(within(panel).queryByRole('button', { name: /^Got it: Training plan/ })).toBeNull()
  })
})
