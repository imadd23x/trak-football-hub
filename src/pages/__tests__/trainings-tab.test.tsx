/**
 * [scope] Trainings tab: players get a Trainings tab in the bottom bar. It
 * shows the Coaching Session Catalogue exactly as it was designed: static HTML
 * under public/trainings, shown in a same-site iframe. TRAK-1007: Play It
 * Right's old page beside it is gone.
 */
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../tests/msw/supabase'

afterEach(cleanup)

const CATALOGUE = '/trainings/coaching-session-catalogue.html'

// TRAK-419: `training` is the academy's Training switch. Where it is on, the old Library's addresses open Drills.
// A coach of their own, so the app's cache never carries one switch's answer into the other.
function coach({ training = false } = {}) {
  const id = training ? 'coach-trainings-on' : 'coach-trainings'
  signInAs({ id })
  server.use(
    table('profiles', [{ id: 'p', user_id: id, role: 'coach', full_name: 'Synthetic Coach', invite_code: 'ABCD' }]),
    table('coach_sessions', []), table('squad_players', []), table('coach_details', []),
    rpc('feature_on', ({ p_feature }) => p_feature !== 'training' || training),
  )
}

function player() {
  signInAs({ id: 'player-trainings' })
  server.use(
    table('profiles', [{ user_id: 'player-trainings', role: 'player', full_name: 'Synthetic Player' }]),
    table('matches', []), table('player_details', []), table('squad_players', []), table('coach_assessments', []),
    rpcRows('child_events', []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('my_session_is_live', () => true),
  )
}

// TRAK-440: the bottom bar is the coach's glass tab bar, its tabs marked by aria-selected.
const navTab = (name: string) => within(screen.getByRole('tablist', { name: 'Player' })).getByRole('tab', { name: new RegExp(name, 'i') })

describe.each([
  ['player', player, '/player/trainings'],
] as const)('Trainings tab for a %s', (_role, signIn, path) => {
  it('is in the bottom bar and marked on its page', async () => {
    signIn()
    renderApp(path)
    await screen.findByRole('heading', { name: 'Trainings' })
    expect(navTab('Trainings')).toHaveAttribute('aria-selected', 'true')
    expect(navTab('Home')).toHaveAttribute('aria-selected', 'false')
  }, 20_000)

  it('shows the catalogue alone, at the full width of a tablet or desktop screen; the old Play It Right address too', async () => {
    signIn()
    renderApp(`${path}?page=play-it-right`)
    const frame = await screen.findByTitle('Coaching Session Catalogue')
    expect(frame).toHaveAttribute('src', CATALOGUE)
    expect(screen.queryByRole('tab', { name: 'Play It Right' })).toBeNull()
    // The rest of the app keeps to a 430px phone column; this page must not.
    expect(frame.closest('[class*="max-w-"]')).toBeNull()
    expect(frame).toHaveClass('w-full')
  }, 20_000)
})

describe('Trainings pages ship as static files', () => {
  const root = resolve(__dirname, '../../..')
  const page = (p: string) => readFileSync(resolve(root, 'public' + p), 'utf8')

  it('ships the catalogue with its own title and no third-party font host', () => {
    const html = page(CATALOGUE)
    expect(html).toContain('<title>Coaching Session Catalogue</title>')
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/)
    expect(html).toContain("url('/fonts/dm-sans-normal-variable-latin.woff2')")
  })

  it('widens the catalogue past its 760px phone/tablet column on a desktop screen', () => {
    expect(page(CATALOGUE)).toContain('@media (min-width: 1024px) { .wrap { max-width: 1180px; } }')
  })

  it('lets only /trainings run inline scripts and be framed, and only by this site', () => {
    const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))
    const rules = vercel.headers as { source: string; headers: { key: string; value: string }[] }[]
    const header = (source: string, key: string) =>
      rules.find(r => r.source === source)?.headers.find(h => h.key === key)?.value ?? ''

    const site = header('/(.*)', 'Content-Security-Policy')
    expect(site).toContain("frame-src 'self'")
    expect(site).toContain("frame-ancestors 'none'")
    expect(site).toMatch(/script-src 'self';/)
    expect(header('/(.*)', 'X-Frame-Options')).toBe('DENY')

    // Vercel lets a later matching rule override the same header, so the
    // /trainings rule must come after the site-wide one.
    const order = rules.map(r => r.source)
    expect(order.indexOf('/trainings/(.*)')).toBeGreaterThan(order.indexOf('/(.*)'))
    const trainings = header('/trainings/(.*)', 'Content-Security-Policy')
    expect(trainings).toContain("script-src 'self' 'unsafe-inline'")
    expect(trainings).toContain("frame-ancestors 'self'")
    expect(trainings).toContain("font-src 'self'")
    expect(trainings).toContain("connect-src 'self'")
    expect(header('/trainings/(.*)', 'X-Frame-Options')).toBe('SAMEORIGIN')
  })
})

describe('the catalogue opens on a theme from New event', () => {
  const { JSDOM, VirtualConsole } = createRequire(import.meta.url)('jsdom')
  const html = readFileSync(resolve(__dirname, '../../../public/trainings/coaching-session-catalogue.html'), 'utf8')
  const DEFENDING = 'Tactical – Defending'

  function open(query: string) {
    const errors: unknown[] = []
    const virtualConsole = new VirtualConsole()
    virtualConsole.on('jsdomError', (e: unknown) => errors.push(e))
    const dom = new JSDOM(html, { url: `http://localhost${CATALOGUE}${query}`, runScripts: 'dangerously', virtualConsole })
    const selected = dom.window.document.querySelector('.track-btn[aria-selected="true"]') as HTMLElement | null
    return { errors, lib: selected?.dataset.lib }
  }

  // TRAK-419 (11 Nov review): where Training is on, Drills is the one library; an old Library address opens it.
  it('with Training on, the old Library address opens Training › Drills, and a theme its drills', async () => {
    coach({ training: true })
    renderApp('/coach/trainings')
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/drills'))
    cleanup()
    coach({ training: true })
    renderApp('/coach/trainings/goalkeeping')
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/coach/training/drills/all?show=Goalkeeping'))
  }, 20_000)

  it('the catalogue selects that library', () => {
    const { errors, lib } = open(`?lib=${encodeURIComponent(DEFENDING)}`)
    expect(errors).toEqual([])
    expect(lib).toBe(DEFENDING)
  })

  it('an unknown or missing library shows every session', () => {
    expect(open('?lib=Nope').lib).toBe('')
    expect(open('').lib).toBe('')
  })
})
