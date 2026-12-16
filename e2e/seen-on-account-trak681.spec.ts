import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-681 fix 11 (Kostas's 29 Nov review): what a player has already seen comes with their account. In a real
// browser, two devices of one player share one synthetic account: the laptop opens the November report, which is "New"
// until then; the phone, a fresh browser with nothing stored, then shows the same report without "New". Since TRAK-856
// the player look is always on, so both read "New" in Development › Reports. Production build, synthetic intercepted
// backend.
const PLAYER = '97681000-0000-4000-8000-000000000011'
const pad = (n: number) => String(n).padStart(2, '0')
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const ratings = (n: number) => ({ work_rate: n, technical: n, physical: n, coachability: n, attitude: n, tactical: n })
const REPORT = {
  squad_player_id: 'sq-698', player_name: 'Synthetic Player', squad: 'U18', season_starts_on: '2026-08-01',
  period_from: '2026-10-26', report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, matches: [],
  objectives: [], trainings: { attended: 0, total: 0 },
  assessments: [{ id: 'a-oct', day: '2026-10-25', ...ratings(5) }, { id: 'a-nov', day: '2026-11-29', ...ratings(8) }],
}
const PLAN = {
  squad_player_id: 'sq-698', squad: 'U18', coach_name: 'Synthetic Coach', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Midfielder', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-11-01T10:00:00Z',
  objectives: [{ id: 'po-1', slot: 1, title: 'Scans before receiving', status: 'open', current: 'some_progress', supports: null, history: [] }],
}

async function backend(context: BrowserContext, unexpected: string[], account: Map<string, unknown>) {
  const user = { id: PLAYER, email: 'player@seen681.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-seen681-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const events = [
    { id: 'ev-today', event_type: 'training', title: null, event_date: day(0), start_time: '17:00:00', status: 'scheduled', sequence: 1, kit: 'Blue kit and water' },
    { id: 'ev-match', event_type: 'match', title: null, event_date: day(3), start_time: '15:00:00', status: 'scheduled', sequence: 1, opponent: 'Rehearsal FC', home_away: 'away' },
  ]
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Synthetic Player' }],
    '/rest/v1/squad_players': [{ id: 'sq-698', coach_user_id: 'coach-698', age_group: 'U18', status: 'active' }],
    '/rest/v1/report_for_player': [{ evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', report: REPORT, note: 'Great month. Keep scanning.' }],
    '/rest/v1/rpc/child_events': events,
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    '/rest/v1/rpc/child_training_attendance': [{ attended: 5, total: 6 }],
    '/rest/v1/rpc/my_tasks': [{ task_id: 't-1', title: 'Bring your shin pads', source_type: 'manual', source_id: null, answer_kind: 'got_it',
      due_at: `${day(2)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    // TRAK-681 fix 11: the account's seen marks, shared by both browsers.
    if (path === '/rest/v1/user_seen_marks') {
      if (req.method() === 'POST') {
        for (const row of req.postDataJSON() as { mark_key: string; value: unknown }[]) account.set(row.mark_key, row.value)
        return route.fulfill({ status: 201, body: '' })
      }
      return json([...account].map(([mark_key, value]) => ({ mark_key, value })))
    }
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

test('a report opened on the laptop is not New on a new phone', async ({ browser }) => {
  const account = new Map<string, unknown>()
  const unexpected: string[] = [], errors: string[] = []

  const laptop = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await backend(laptop, unexpected, account)
  const first = await laptop.newPage()
  first.on('pageerror', error => errors.push(error.message))
  await first.goto('/player/development/reports')
  const latest = first.getByRole('list', { name: 'Reports' }).getByRole('link', { name: 'November report' })
  await expect(latest).toContainText('New', { timeout: 15_000 })
  await first.goto('/player/report/ev-nov')
  await expect(first.getByText('Great month. Keep scanning.').first()).toBeVisible({ timeout: 15_000 })
  // Saved to the account a moment later.
  await expect.poll(() => [...account.keys()], { timeout: 10_000 }).toContain(`trak:family-news-opened:${PLAYER}`)
  await laptop.close()

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await backend(phone, unexpected, account)
  const second = await phone.newPage()
  second.on('pageerror', error => errors.push(error.message))
  await second.goto('/player/development/reports')
  const again = second.getByRole('list', { name: 'Reports' }).getByRole('link', { name: 'November report' })
  await expect(again).toBeVisible({ timeout: 15_000 })
  await expect(again).not.toContainText('New')
  await phone.close()

  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})
