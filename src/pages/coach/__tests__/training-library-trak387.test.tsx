/**
 * TRAK-387 (Drill Library 3/11, parent TRAK-384): Training › Drills is the new Library, from the 8 Nov mockup (TRAK-929
 * and TRAK-935 reshaped its landing). Find a drill, My drills and All drills, the three kinds of practice, a practice page, All drills with its filters, and a
 * drill's page. Every picture is fitted to the coach's squad. No coach-made drills. Test people are named after
 * footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { LIBRARY, type LibraryDrill as Drill } from '@/lib/training/library'

let n = 0
let COACH = { id: 'coach-387' }
const player = (i: number, age_group = 'U14') => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `Player ${i}`, age_group, status: 'active' })

/** The coach's roster: `count` players in one squad. */
function roster(count: number) {
  server.use(table('squad_players', Array.from({ length: count }, (_, i) => player(i + 1))))
}

beforeEach(() => {
  COACH = { id: `coach-387-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Pep Guardiola', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U14', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([])),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('event_absences', []),
    table('training_plans', []),
    table('training_notes', []),
    table('training_plan_drafts', []),
    table('coach_drill_bookmarks', []),
    table('coach_drills', []),
    rpc('feature_on', () => true),
  )
  roster(12)
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

const cardNames = (list: HTMLElement) => within(list).getAllByRole('link').map(link => link.querySelector('span > span')?.textContent)
const drillLinks = (list: HTMLElement) => within(list).queryAllByRole('link').map(link => link.getAttribute('href')).filter(href => href?.startsWith('/coach/training/drills/d/'))

describe('TRAK-387: the Library home', { timeout: 20_000 }, () => {
  // TRAK-929: the landing is "Build a session" over every drill. TRAK-935: in rows of five with Show all, each drill in
  // one row; the filter (All drills or one row) in place of the menu.
  const ROWS = { 'Get ready': (d: Drill) => d.kind === 'warmup', Technical: (d: Drill) => d.kind === 'technical' && d.focus === 'team',
    Skill: (d: Drill) => d.kind === 'skill' && d.focus === 'team', 'Game related': (d: Drill) => d.kind === 'game' && d.focus === 'team',
    'Individual work': (d: Drill) => d.focus === 'individual', Goalkeeping: (d: Drill) => d.focus === 'goalkeeping' }
  const counts = Object.values(ROWS).map(keep => LIBRARY.filter(keep).length)

  it('Build a session over every drill in rows of five, each drill in one row; the filter; no coach-made drills', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    expect(await screen.findByRole('region', { name: 'Build a session' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Search drills' })).toBeInTheDocument()
    const list = await screen.findByRole('region', { name: new RegExp(`^All drills\\s*${LIBRARY.length}$`) })
    expect(counts.reduce((a, b) => a + b)).toBe(LIBRARY.length)
    await waitFor(() => expect(drillLinks(list)).toHaveLength(counts.reduce((a, c) => a + Math.min(5, c), 0)))
    expect(new Set(drillLinks(list)).size).toBe(drillLinks(list).length)
    expect(within(list).getAllByRole('heading', { level: 3 }).map(h => h.textContent?.replace(/\d+$/, ''))).toEqual(Object.keys(ROWS))
    expect(within(list).getAllByRole('button', { name: /^Show all / }).map(b => b.getAttribute('aria-label')))
      .toEqual(Object.keys(ROWS).flatMap((name, i) => counts[i] > 5 ? [`Show all ${counts[i]}: ${name}`] : []))
    // Browsing, a card only opens its drill: no Add.
    expect(within(list).queryByRole('button', { name: /^Add: / })).toBeNull()
    // Kostas, 8 Nov: no coach-made drills for the pilot.
    expect(screen.queryByRole('button', { name: /New drill/ })).toBeNull()
    expect(screen.queryByRole('searchbox', { name: 'Search my drills' })).toBeNull()
    // TRAK-394: the old FA Library's tiles left. TRAK-929: so did the kinds' tiles. TRAK-935: and Change any practice.
    expect(screen.queryByRole('region', { name: 'What kind of practice?' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'From the Library' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Play It Right|Programmes/ })).toBeNull()
    expect(screen.queryByText(/Change any practice/)).toBeNull()
    // Kostas, 9 Nov: Steve checks the wording after the pilot, so no page says it's unchecked.
    expect(screen.queryByText(/coaching lead|not yet checked/)).toBeNull()
    // The filter: All drills, then each row with its count (no club drills here, so no Club drills).
    await user.click(screen.getByRole('button', { name: 'All drills' }))
    const menu = await screen.findByRole('menu')
    expect(within(menu).getAllByRole('menuitem').map(item => item.textContent)).toEqual([`All drills${LIBRARY.length}`, 'For your objectives0', ...Object.keys(ROWS).map((name, i) => `${name}${counts[i]}`)])
    expect(within(menu).getByRole('menuitem', { name: /^All drills/ })).toHaveAttribute('aria-current', 'true')
    await user.click(within(menu).getByRole('menuitem', { name: /^Individual work/ }))
    const individual = await screen.findByRole('region', { name: new RegExp(`^Individual work\\s*${LIBRARY.filter(ROWS['Individual work']).length}$`) })
    expect(window.location.search).toBe('?show=individual')
    expect(drillLinks(individual)).toHaveLength(LIBRARY.filter(ROWS['Individual work']).length)
    // Show all opens a whole row.
    // The filter's button (it opens a menu) now reads Individual work.
    await user.click(screen.getByRole('button', { name: /Individual work/, expanded: false }))
    await user.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^All drills/ }))
    await user.click(await screen.findByRole('button', { name: `Show all ${counts[2]}: Skill` }))
    expect(drillLinks(await screen.findByRole('region', { name: new RegExp(`^Skill drills\\s*${counts[2]}$`) }))).toHaveLength(counts[2])
    expect(window.location.search).toBe('?show=skill')
  })

  // TRAK-935: Arc's Expanding search opens a drill; it no longer narrows the list.
  it('the search opens a drill: found by another name, best first; nothing found says so; Escape folds it', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    await screen.findByRole('region', { name: /^All drills/ })
    await user.click(screen.getByRole('button', { name: 'Search drills' }))
    const field = screen.getByRole('combobox', { name: 'Search drills' })
    expect(field).toHaveFocus()
    await user.type(field, 'piggy in the middle')
    const rondos = LIBRARY.filter(d => d.type === 'Rondos')
    await waitFor(() => expect(screen.getAllByRole('option').map(o => o.textContent?.split(/\d/)[0])).toEqual(rondos.slice(0, 6).map(d => d.name)))
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true')
    // The list on the page stays as it was.
    expect(drillLinks(screen.getByRole('region', { name: /^All drills/ })).length).toBeGreaterThan(6)
    await user.keyboard('{Enter}')
    await waitFor(() => expect(window.location.pathname).toBe(`/coach/training/drills/d/${rondos[0].id}`))
  })

  it('a search that finds nothing says so, and Escape folds it back to its button', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    await screen.findByRole('region', { name: /^All drills/ })
    await user.click(screen.getByRole('button', { name: 'Search drills' }))
    await user.type(screen.getByRole('combobox', { name: 'Search drills' }), 'zzzz')
    expect((await screen.findAllByText('No drills match “zzzz”')).length).toBeGreaterThan(0)
    expect(screen.getByText('Try a shorter word or check the spelling.')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Search drills' })).toHaveFocus())
  })

  it('every picture is fitted to the squad picked, kept to 8–20 players', async () => {
    roster(15)
    renderApp('/coach/training/drills/kind/skill')
    // TRAK-520: the pictures say it; no "Each picture is set for 15 players." line.
    expect((await screen.findAllByText('15 players, 6v2 and 5v2, 11x11 m each')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Each picture is set for/)).toBeNull()
  })

  it('a big squad is drawn for 20, the most a picture holds', async () => {
    roster(30)
    renderApp('/coach/training/drills/kind/skill')
    expect((await screen.findAllByText(/^20 players/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^2[1-9] players|^30 players/)).toBeNull()
  })

  it('Sessions and Drills switch the view', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training')
    await screen.findByText('No training coming up')
    await user.click(screen.getByRole('radio', { name: 'Drills' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/drills'))
    expect(await screen.findByRole('region', { name: 'Build a session' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Sessions' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training'))
  })
})

describe('TRAK-387: the Library’s pages', { timeout: 20_000 }, () => {
  it('a practice page: its drill types simple to complex, then one type at a time; Back keeps the type', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills/kind/skill')
    expect(await screen.findByRole('heading', { name: 'Skill practices', level: 1 })).toBeInTheDocument()
    const types = ['Rondos', 'Attack in turns', 'Win it and get out', 'Possession', 'Whole squad']
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(types))
    await user.click(screen.getByRole('button', { name: 'Possession' }))
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Possession']))
    expect(window.location.search).toBe('?type=Possession')
    await user.click(screen.getByRole('link', { name: /^Keep it with spare players/ }))
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/coach\/training\/drills\/d\/lib-/))
    window.history.back()
    await waitFor(() => expect(window.location.search).toBe('?type=Possession'))
    expect(await screen.findByRole('heading', { name: 'Possession', level: 2 })).toBeInTheDocument()
  })

  it('Game related says 11 v 11 has no sample yet', async () => {
    renderApp('/coach/training/drills/kind/game')
    expect(await screen.findByText('Needs 22 players and a full pitch. None yet.')).toBeInTheDocument()
  })

  it('All drills: grouped Get ready → Technical → Skill → Game related, with filters and its own search', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills/all')
    expect(await screen.findByRole('heading', { name: 'All drills', level: 1 })).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent))
      .toEqual(['Get ready', 'Technical practices', 'Skill practices', 'Game related practices']))
    await user.click(screen.getByRole('button', { name: 'Goalkeeping' }))
    expect(await screen.findByRole('heading', { name: 'Goalkeeping', level: 1 })).toBeInTheDocument()
    // TRAK-520 (Imad, 20 Nov): no "N drills. Each picture…" line; the goalkeeping drills are the cards.
    expect(screen.queryByText(/^\d+ drills?\./)).toBeNull()
    for (const d of LIBRARY.filter(d => d.focus === 'goalkeeping')) expect(screen.getAllByRole('link', { name: new RegExp(`^${d.name}`) }).length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search drills' }), 'posession')
    const found = await screen.findByRole('list', { name: 'Drills found' })
    expect(cardNames(found)[0]).toBe('Keep it with spare players')
  })

  // TRAK-935: My drills is Saved drills, on the Drills page; its old address opens it.
  it('Saved drills says how to save one while none are saved; My drills\' old address opens it', async () => {
    renderApp('/coach/training/drills/mine')
    expect(await screen.findByText('No saved drills yet. Save one with its bookmark.')).toBeInTheDocument()
    expect(window.location.pathname + window.location.search).toBe('/coach/training/drills?show=saved')
    expect(screen.getByRole('button', { name: /^Saved drills/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a drill’s page: the picture with a description, its key, the five details, why, how and what to watch for (TRAK-389 adds more)', async () => {
    const keep = LIBRARY.find(d => d.name === 'Keep the ball')!
    renderApp(`/coach/training/drills/d/${keep.id}`)
    expect(await screen.findByRole('heading', { name: 'Keep the ball', level: 1 })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /^Keep the ball set-up\. Area shape and size: 13x13 m\. Numbers: 12 players, 9v3\./ })).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Key' })).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Attackers', 'Defenders'])
    expect(screen.getByText('Area shape and size').nextSibling).toHaveTextContent('13x13 m')
    expect(screen.getByRole('heading', { name: 'Why this works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How to play' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Watch for' })).toBeInTheDocument()
  })

  it('an old or unknown drill goes back to the Library', async () => {
    renderApp('/coach/training/drills/d/r1')
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/drills'))
  })
})
