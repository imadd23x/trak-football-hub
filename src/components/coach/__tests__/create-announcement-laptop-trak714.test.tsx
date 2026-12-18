import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

/**
 * TRAK-714 (TRAK-711 step 3, Imad 3 Dec): on a laptop, Create › Post announcement opens the New announcement form in
 * Create's pop-up, over the page the coach is on; they don't leave it. Same fields, buttons and rules. Post posts, says
 * "Posted to …" and closes; Announcements then lists it. Escape posts nothing and focus goes back to Create. A phone
 * still goes to the Announcements page. Test people are named after footballers.
 */
let n = 0
let COACH = { id: 'coach-714' }
let posted: Record<string, unknown>[]
let list: Record<string, unknown>[]

const realMatchMedia = window.matchMedia
const screenIs = (laptop: boolean) => {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
}

beforeEach(() => {
  // A new id per test: the app's query cache is keyed by user.
  COACH = { id: `coach-714-${++n}` }
  signInAs(COACH)
  posted = []
  list = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
    ]),
    rpc('feature_on', ({ p_feature }) => ['events', 'tasks', 'announcements'].includes(p_feature as string)),
    rpc('coach_announcements', () => list),
    rpc('publish_announcement', args => {
      posted.push(args)
      list = [{ id: 'a-1', squad: 'U16', body: args.p_body, link: null, got_it_by: null, published_at: new Date().toISOString(), withdrawn_at: null }]
      return 'a-1'
    }),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

async function openFromCreate() {
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }, { timeout: 5_000 }))
  const menu = await screen.findByRole('menu', { name: 'Create' })
  await userEvent.click(within(menu).getByRole('menuitem', { name: 'Post announcement' }))
  return screen.findByRole('dialog', { name: 'New announcement' })
}

describe('TRAK-714: Post announcement on a laptop opens in the pop-up', { timeout: 20_000 }, () => {
  it('opens over the page, posts, says so, closes; Announcements then lists it', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openFromCreate()
    expect(dialog.closest('[data-card]')).not.toBeNull()
    // The coach stays on their page.
    expect(window.location.pathname).toBe('/coach/schedule')
    // The same form; the pop-up's title is its heading.
    expect(within(dialog).getAllByRole('heading').map(h => h.textContent)).toEqual(['New announcement'])
    expect(within(dialog).getByRole('textbox', { name: 'Message' })).toBeInTheDocument()
    expect(within(dialog).getByRole('textbox', { name: 'Link (optional)' })).toBeInTheDocument()
    expect(within(dialog).getByRole('checkbox', { name: 'Ask for confirmation' })).toBeInTheDocument()
    // The same rules: a message is needed.
    await userEvent.click(within(dialog).getByRole('button', { name: 'Post' }))
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Write the message.')
    expect(posted).toEqual([])
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Message' }), 'No training on Friday.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Post' }))
    await waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0]).toMatchObject({ p_squad: 'U16', p_body: 'No training on Friday.' })
    expect(await screen.findByText('Posted to U16')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New announcement' })).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
    // Announcements, from the side menu, lists what was posted.
    await userEvent.click(screen.getByRole('button', { name: 'Announcements' }))
    expect(await screen.findByText('No training on Friday.')).toBeInTheDocument()
  })

  it('Escape closes it and posts nothing; focus goes back to Create', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openFromCreate()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Message' }), 'Draft')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New announcement' })).toBeNull())
    expect(posted).toEqual([])
    expect(window.location.pathname).toBe('/coach/schedule')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
  })

  it('a phone still goes to the Announcements page', async () => {
    screenIs(false)
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Quick add' }, { timeout: 5_000 }))
    const menu = await screen.findByRole('menu', { name: 'Quick add' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Post announcement' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/announcements'))
    expect(screen.queryByRole('dialog', { name: 'New announcement' })).toBeNull()
  })
})
