/**
 * TRAK-911 (TRAK-910's siblings, found 19 Dec): an address whose id isn't a real one (a typo, a link cut short in
 * WhatsApp) made these pages blame the connection and offer Retry. The database refuses such an id as malformed
 * (Postgres 22P02); it is simply not there, so each page says what it says for a missing one. Footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../tests/support/render-app'
import { signInAs } from '../../tests/support/session'
import { server } from '../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../tests/msw/supabase'

const BAD = '42ca1c9d'
// What production answers for a uuid compared with BAD, checked on trakfootball.com 19 Dec.
const MALFORMED = { code: '22P02', details: null, hint: null, message: `invalid input syntax for type uuid: "${BAD}"` }
/** The database: any read filtered by BAD, or any call given BAD, is refused. Everything else goes on to the fixtures. */
const refusesBadId = http.all(`${SUPABASE_URL}/rest/v1/*`, async ({ request }) => {
  const inQuery = [...new URL(request.url).searchParams.values()].includes(`eq.${BAD}`)
  const body = request.method === 'POST' ? await request.clone().json().catch(() => null) : null
  if (inQuery || (body && Object.values(body).includes(BAD))) return HttpResponse.json(MALFORMED, { status: 400 })
})

async function saysNotThere(text: RegExp | string) {
  expect(await screen.findByText(text, undefined, { timeout: 8_000 })).toBeInTheDocument()
  // Every page's way of blaming the connection: "Couldn't connect", "Couldn't load feedback.", "Check your connection".
  expect(screen.queryByText(/Couldn.t (connect|load|open)|Check your connection/)).toBeNull()
  expect(screen.queryByRole('button', { name: /^(Retry|Try again)$/ })).toBeNull()
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-911: a coach event address that is not an event', { timeout: 20_000 }, () => {
  beforeEach(() => {
    const coach = { id: 'coach-911' }
    signInAs(coach)
    server.use(
      table('profiles', [{ id: 'p', user_id: coach.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
      table('coach_details', [{ user_id: coach.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
      table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
      table('squad_players', []), rpc('feature_on', () => true),
    )
    server.use(refusesBadId)
  })

  it('/coach/events/<bad> says the event isn\'t in your events', async () => {
    renderApp(`/coach/events/${BAD}`)
    await saysNotThere('This event isn’t in your events.')
  })
})

describe('TRAK-911: player addresses that are not there', { timeout: 20_000 }, () => {
  let n = 0
  beforeEach(() => {
    const me = { id: `player-911-${++n}` }
    signInAs(me)
    server.use(
      table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Rodri Hernández' }]),
      table('player_details', [{ current_club: null, age_group: 'U16' }]),
      table('squad_players', [{ id: 'sq-911', coach_user_id: 'coach-911', age_group: 'U16', status: 'active' }]),
      table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
      table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
      rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
      rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
      rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
      rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
      rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
      rpc('season_plan_for_player', () => []),
      rpcRows('matches_for_player', []), rpcRows('my_locked_reports', []), rpcRows('game_lineup_for_players', []),
    )
    server.use(refusesBadId)
  })

  it('an event, /player/events/<bad>, isn\'t available', async () => {
    renderApp(`/player/events/${BAD}`)
    await saysNotThere('This event isn’t available. Your coach may have removed it.')
  })

  it('the shared event link, /event/<bad>, opens the event, which isn\'t available', async () => {
    renderApp(`/event/${BAD}`)
    await saysNotThere('This event isn’t available. Your coach may have removed it.')
  })

  it('a match, /player/match/<bad>, is unavailable', async () => {
    renderApp(`/player/match/${BAD}`)
    await saysNotThere('This match is unavailable.')
  })

  it('Play It Right homework, /player/development/play-it-right/homework/<bad>, isn\'t here', async () => {
    renderApp(`/player/development/play-it-right/homework/${BAD}`)
    await saysNotThere('This moment isn’t here.')
  })
})

describe('TRAK-911: parent addresses that are not there', { timeout: 20_000 }, () => {
  const CHILD = 'child-911'
  let n = 0
  beforeEach(() => {
    const parent = { id: `parent-911-${++n}` }
    signInAs(parent)
    server.use(
      http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
        const asked = new URL(request.url).searchParams.get('user_id') ?? ''
        if (asked.includes(parent.id)) return HttpResponse.json({ id: 'p', user_id: parent.id, role: 'parent', full_name: 'Eleni Seitaridi', nationality: null })
        return HttpResponse.json([{ user_id: CHILD, full_name: 'Giourkas Seitaridis' }])
      }),
      table('player_parent_links', [{ player_user_id: CHILD }]),
      // The child is on a squad, so the assessment pages ask the database.
      table('squad_players', [{ id: 'sq-911', coach_user_id: 'coach-911' }]),
      table('game_for_family', []), table('game_review_for_family', []), table('matches', []), table('event_absences', []),
      table('coach_assessments', []), table('recognition_awards', []), table('player_details', []), table('parental_consents', []),
      rpcRows('child_events', []), rpcRows('family_training_history', []),
      rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]), rpcRows('get_children_awaiting_consent', []),
      rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look'),
    )
    server.use(refusesBadId)
  })

  it('an event, /parent/event/<bad>, isn\'t available for the child', async () => {
    renderApp(`/parent/event/${BAD}`)
    await saysNotThere('This event isn\'t available for Giourkas Seitaridis.')
  })

  it('the shared event link, /event/<bad>, opens the event, which isn\'t available for the child', async () => {
    renderApp(`/event/${BAD}`)
    await saysNotThere('This event isn\'t available for Giourkas Seitaridis.')
  })

  it('an assessment, /parent/assessment/<bad>, isn\'t available for the child', async () => {
    renderApp(`/parent/assessment/${BAD}`)
    await saysNotThere(/This assessment isn.t available for Giourkas Seitaridis\./)
  })

  it('a session\'s assessment, /parent/session/<bad>/assessment: the child hasn\'t been assessed for it', async () => {
    renderApp(`/parent/session/${BAD}/assessment`)
    await saysNotThere(/Giourkas Seitaridis hasn.t been assessed for this session yet\./)
  })
})
