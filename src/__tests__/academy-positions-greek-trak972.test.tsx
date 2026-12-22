import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../tests/support/render-app'
import { signInAs } from '../../tests/support/session'
import { server } from '../../tests/msw/server'
import { rpc, SUPABASE_URL, table } from '../../tests/msw/supabase'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'

/* TRAK-972: academy Squads and Radar show each player's position in the language showing, as the coach's Squad does.
   A saved position stays English in the data ("Defender"); only the word shown changes. */

const ADMIN = 'academy-positions-admin'
const COACH = 'academy-positions-coach'
const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`
const player = (id: string, position: string, status = 'active') => ({
  id, player_name: `Synthetic ${position}`, position, age: 16, age_group: 'U16', linked_player_id: null, coach_user_id: COACH, status,
})
const assessment = (id: string, squadPlayer: string) => ({
  id, squad_player_id: squadPlayer, work_rate: 8, tactical: 8, attitude: 8, technical: 8, physical: 8, coachability: 8,
})

async function signIn(language: 'el' | 'en') {
  signInAs({ id: ADMIN })
  server.use(
    http.get(endpoint('profiles'), () => HttpResponse.json([{ id: ADMIN, user_id: ADMIN, role: 'club', full_name: 'Synthetic Director', language }])),
    rpc('get_children_awaiting_consent', () => []),
    rpc('get_roster_children_awaiting_consent', () => []),
    rpc('feature_on', () => false),
    http.post(endpoint('telemetry_events'), () => HttpResponse.json(null, { status: 201 })),
    table('organizations', [{ id: 'academy-972', name: 'Synthetic Academy', admin_user_id: ADMIN }]),
    table('coach_details', [{ user_id: COACH, team: 'U16 test squad' }]),
    table('squad_players', [player('sp-def', 'Defender'), player('sp-mid', 'Midfielder', 'coach_departed'), player('sp-gk', 'Goalkeeper')]),
    table('matches', []),
  )
  await showLanguage(language)
}

beforeEach(() => { vi.stubEnv('DEV', false); Element.prototype.scrollTo = () => {} })
afterEach(async () => { cleanup(); vi.unstubAllEnvs(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

describe('TRAK-972: academy positions in the language showing', () => {
  it('Squads shows each position in Greek, the players without a coach too', async () => {
    await signIn('el')
    server.use(table('coach_assessments', []))
    renderApp('/club/squads')
    expect(await screen.findByText(/^Αμυντικός, U16/, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByText(/^Τερματοφύλακας, U16/)).toBeInTheDocument()
    expect(screen.getByText('Μέσος, U16')).toBeInTheDocument()
    for (const word of ['Defender', 'Midfielder', 'Goalkeeper']) expect(screen.queryAllByText(new RegExp(`\\b${word},`)), word).toHaveLength(0)
  })

  it('Radar shows a flagged player\'s position in Greek', async () => {
    await signIn('el')
    server.use(table('coach_assessments', [assessment('a1', 'sp-gk'), assessment('a2', 'sp-gk')]))
    renderApp('/club/radar')
    expect(await screen.findByText('Τερματοφύλακας, U16 test squad', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByText(/Goalkeeper,/)).not.toBeInTheDocument()
  })

  it('an English page still shows the English words', async () => {
    await signIn('en')
    server.use(table('coach_assessments', []))
    renderApp('/club/squads')
    expect(await screen.findByText(/^Defender, U16/, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.getByText('Midfielder, U16')).toBeInTheDocument()
  })
})
