import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1026: a tablet turned (1180 × 820 to 820 × 1180) crosses the side menu's width. The frame changes around the page,
// and the page stays: a call made in Play It Right, a lesson part-way through, and text typed and not saved are still
// there, for a player and a parent, whichever way the tablet starts. Production build, synthetic intercepted backend.
// TRAK-1027: nor does an open pop-up lose the reason picked in it.
// Test people are footballers.
const PLAYER = '97102600-0000-4000-8000-000000000001', PARENT = '97102600-0000-4000-8000-000000000002', CHILD = '97102600-0000-4000-8000-000000000003'
type Moment = { id: string; sec: string; wk: number; type: string; title: string; opts: string[] }
const MOMENTS = (JSON.parse(readFileSync('src/lib/library/play-it-right.json', 'utf8')) as { moments: Moment[] }).moments
  .filter(m => m.sec === 'match' && m.type === 'mcq').sort((a, b) => a.wk - b.wk).slice(5, 10)
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const REPORT_DAY = iso(5)
const TRAINING = { id: 'ev-1027', event_type: 'training', title: 'Rondos', event_date: iso(2), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2' }
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-1026', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: iso(-60), ends_on: REPORT_DAY, shared_at: `${iso(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
  last_evaluation_on: iso(-23), time_zone: 'UTC', season_objectives: [],
  objectives: [{ id: 'o1', slot: 1, title: 'Scans before receiving', status: 'open', current: null, supports: null, history: [] }],
}

async function backend(context: BrowserContext, role: 'player' | 'parent') {
  const id = role === 'player' ? PLAYER : PARENT, name = role === 'player' ? 'Pedri González' : 'Paolo Maldini'
  const user = { id, email: `${role}@turn1026.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-turn1026-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const unexpected: string[] = []
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-1026', coach_user_id: 'coach-1026', age_group: 'U16', status: 'active', shirt_number: null, position: 'Midfielder',
      created_at: '2026-10-01T08:00:00Z', player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/player_parent_links': role === 'parent' ? [{ player_user_id: CHILD }] : [],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/my_play_it_right_homework': [{ part: 'match', moment_ids: MOMENTS.map(m => m.id) }],
    '/rest/v1/rpc/my_tasks': [{ task_id: 't-1026', title: 'Play It Right: Match day', source_type: 'play_it_right', source_id: 'hw-1026', answer_kind: 'done',
      due_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), time_zone: 'UTC', answered: false, outdated: false, updated: false,
      coach_name: 'Xabi Alonso', sent_at: '2026-12-18T09:00:00Z' }],
  }
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const own = role === 'player' || url.searchParams.get('user_id') === `eq.${id}`
      const people = own ? [{ user_id: id, id, role, full_name: name }] : [{ user_id: CHILD, full_name: 'Daniel Maldini' }]
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? people[0] : people)
    }
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'idp', ...(role === 'player' ? ['player_frame'] : [])].includes(req.postDataJSON()?.p_feature))
    // One event asked for by id comes back as an object.
    if (path === '/rest/v1/rpc/child_events') return json(url.searchParams.get('id') ? TRAINING : [TRAINING])
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return unexpected
}

const SIDEWAYS = { width: 1180, height: 820 }, UPRIGHT = { width: 820, height: 1180 }

for (const [start, first, other] of [['held sideways', SIDEWAYS, UPRIGHT], ['held upright', UPRIGHT, SIDEWAYS]] as const) {
  /** Opens a page, then turns the tablet and back, checking after each turn that the frame did change and `kept` holds. */
  const run = async (page: Page, context: BrowserContext, role: 'player' | 'parent', path: string, open: () => Promise<void>, kept: () => Promise<void>, menu = true) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize(first)
    const unexpected = await backend(context, role)
    await page.goto(path)
    await open()
    await kept()
    for (const size of [other, first]) {
      await page.setViewportSize(size)
      if (menu) await expect(page.getByRole('button', { name: /^(Expand|Collapse) sidebar$/ })).toHaveCount(size === SIDEWAYS ? 1 : 0)
      else await page.waitForTimeout(200)
      await kept()
    }
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  }

  test(`a player's tablet ${start}, turned both ways: a call made in Play It Right stays`, async ({ page, context }) => {
    await run(page, context, 'player', `/player/development/play-it-right/homework/t-1026/${MOMENTS[0].id}`,
      () => page.getByRole('button', { name: MOMENTS[0].opts[1] }).click(),
      async () => {
        await expect(page.getByText('What the coach saw')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Next moment' })).toBeVisible()
      })
  })

  test(`a player's tablet ${start}, turned both ways: a lesson stays at its round`, async ({ page, context }) => {
    // The lesson covers the frame, so there is no menu to see change.
    await run(page, context, 'player', '/player/development/play-it-right/topic/phy14/play',
      async () => {
        await page.getByRole('button', { name: 'I know this', exact: true }).click()
        await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
        await page.evaluate(() => { document.querySelector('[data-lesson]')!.setAttribute('data-same', '') })
      },
      async () => {
        await expect(page.locator('[data-lesson][data-same]')).toBeVisible()
        await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
      }, false)
  })

  test(`a player's tablet ${start}, turned both ways: the self-reflection keeps its question and what was typed`, async ({ page, context }) => {
    const next = () => page.getByRole('button', { name: 'Next' }).click()
    await run(page, context, 'player', '/player/home/self-reflection',
      async () => {
        await page.getByRole('radio', { name: /On track/ }).click(); await next()
        await page.getByRole('button', { name: 'Long passing' }).click(); await next()
        await page.getByRole('button', { name: 'Going up for headers' }).click()
        await page.getByLabel('Why?').fill('Taller players')
      },
      () => expect(page.getByLabel('Why?')).toHaveValue('Taller players'))
  })

  test(`a player's tablet ${start}, turned both ways: a shirt number not yet saved stays`, async ({ page, context }) => {
    await run(page, context, 'player', '/player/profile/details',
      async () => { await page.getByRole('button', { name: 'Edit: Shirt number' }).click(); await page.getByRole('textbox', { name: 'Shirt number' }).fill('26') },
      () => expect(page.getByRole('textbox', { name: 'Shirt number' })).toHaveValue('26'))
  })

  test(`a parent's tablet ${start}, turned both ways: a name not yet saved stays`, async ({ page, context }) => {
    await run(page, context, 'parent', '/parent/profile/details',
      () => page.getByLabel('Full name').fill('Paolo Cesare Maldini'),
      () => expect(page.getByLabel('Full name')).toHaveValue('Paolo Cesare Maldini'))
  })

  for (const [role, path] of [['player', '/player/events'], ['parent', '/parent/matches']] as const) {
    test(`a ${role}'s tablet ${start}, turned both ways: the reason picked in Can't make it stays`, async ({ page, context }) => {
      const pop = page.getByRole('dialog', { name: "Can't make it" })
      await run(page, context, role, path,
        async () => { await page.getByRole('button', { name: "Can't make it" }).first().click(); await pop.getByText('Family', { exact: true }).click() },
        async () => {
          await expect(pop.getByRole('radio', { name: 'Family' })).toBeChecked()
          // All of it is on the screen, whichever shape it opened in.
          await expect(pop.getByRole('button', { name: 'Cancel' })).toBeInViewport({ ratio: 1 })
          await expect(pop.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 })
        }, false)
    })
  }
}
