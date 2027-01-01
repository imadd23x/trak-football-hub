import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-736 (Player look 13/15, index TRAK-723): with player_frame on, Home in a real browser on a laptop
// (1440×900) and a phone (390×844): the next match leads on the stadium photo (how far off, the day and kick-off in
// kit lettering, "at" the opponent, where you start, Game plan opening the event's pop-up, Can't make it); Tonight's
// training as an event row; the notice board (TRAK-1087): the coach's message whole, To do, the new report; Play It Right
// under it with no picture; Working on with the objective's path; Your season in kit lettering. One column at every size,
// in that order; nothing scrolls sideways.
// TRAK-763: no week picker on Home (it moved to Events). Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97736000-0000-4000-8000-000000000001'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const EVENTS = [
  { id: 'ev-tonight', event_type: 'training', title: 'Transition games', event_date: iso(0), start_time: '23:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2' },
  { id: 'ev-match', event_type: 'match', title: null, event_date: iso(4), start_time: '16:00:00', status: 'scheduled', sequence: 1,
    opponent: 'Palm City', home_away: 'away', meet_time: '15:00:00', venue: 'Palm City Sports Ground' },
]
const PLAN = {
  squad_player_id: 'sq-736', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [{ id: 'ob-1', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null,
    history: [{ due_on: '2026-11-30', status: 'on_track' }, { due_on: '2026-10-26', status: 'some_progress' }] }],
}
const TASK = { task_id: 't-736', title: 'Bring both kits on Sunday', source_type: 'manual', source_id: null, answer_kind: 'got_it',
  coach_name: 'Xabi Alonso', sent_at: new Date(Date.now() - 3600_000).toISOString(), due_at: `${iso(4)}T12:00:00Z`, time_zone: 'Asia/Dubai',
  answered: false, outdated: false, updated: false }
const WORDS = `Great win on Sunday. ${'Rest on Monday, and we go again on Tuesday. '.repeat(8)}Bring both kits.`
const MESSAGE = { ...TASK, task_id: 't-message', title: WORDS.slice(0, 80), source_type: 'announcement', source_id: 'an-736', due_at: null }
const HOMEWORK = { ...TASK, task_id: 't-topic', title: 'Play It Right: First touch', source_type: 'play_it_right', source_id: 'hw-736', answer_kind: 'done' }
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-30T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-736', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-30', last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }
const played = (id: string, goals: number, assists: number) => ({ event_id: id, event_date: '2026-11-01', starts_at: '2026-11-01T12:00:00Z',
  title: 'Match', opponent: 'Lakeside', home_away: 'home', published_at: '2026-11-01T18:00:00Z', our_score: 3, their_score: 1, played: true,
  started: true, goals, assists, job: null, did_job: null, against_expectation: null, note: null, coach_name: null })

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@home736.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-home736-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  let tasks = [MESSAGE, HOMEWORK, TASK]
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-736', coach_user_id: 'coach-736', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/game_for_family': [{ squad_player_id: 'sq-736', event_id: 'ev-match', role: 'starter', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/report_for_player': [REPORT],
    '/rest/v1/rpc/child_events': EVENTS,
    '/rest/v1/rpc/my_announcements': [{ id: 'an-736', body: WORDS }],
    '/rest/v1/rpc/my_play_it_right_homework': [{ part: 'tec05', moment_ids: [], why_line: 'Open your body before it comes.' }],
    '/rest/v1/rpc/matches_for_player': [played('m-1', 1, 2), played('m-2', 3, 1), played('m-3', 0, 3)],
    '/rest/v1/rpc/child_training_attendance': [{ attended: 24, total: 26 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 15, threshold: 18, own_choice: true },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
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
    // One match's plan copy is read with .maybeSingle().
    if (path === '/rest/v1/game_for_family' && url.searchParams.get('event_id')) return json(rows[path] && (rows[path] as unknown[])[0])
    if (path === '/rest/v1/rpc/my_tasks') return json(tasks)
    if (path === '/rest/v1/rpc/respond_to_task' || path === '/rest/v1/rpc/undo_task_response') {
      tasks = tasks.map(task => task.task_id === req.postDataJSON().p_task_id ? { ...task, answered: path.endsWith('respond_to_task') } : task)
      return json(null)
    }
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[1440, 900, 'laptop'], [820, 1180, 'tablet'], [390, 844, 'phone']] as const) {
  test(`Home in the player look, on a ${label}: the next match leads, then Tonight, From Coach's notice board, Working on and Your season`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/home')

    const lead = page.getByRole('region', { name: 'Next match' })
    await expect(lead).toBeVisible({ timeout: 15_000 })
    await expect(lead.locator('img')).toHaveAttribute('src', '/events/stadium.jpg')
    await expect(lead.getByText('In 4 days')).toBeVisible()
    await expect(lead.getByText(/^\S+ 16:00$/)).toHaveCSS('font-family', /Big Shoulders/)
    await expect(lead.getByText('at Palm City')).toBeVisible()
    await expect(lead.getByText("You're starting")).toBeVisible()
    await expect(lead.getByRole('button', { name: "Can't make it" })).toBeVisible()
    const gamePlan = lead.getByRole('link', { name: 'Game plan' })
    await expect(gamePlan).toHaveAttribute('href', '/player/events/ev-match')

    const tonight = page.getByRole('region', { name: 'Tonight' })
    await expect(tonight.getByRole('article', { name: 'Transition games' })).toBeVisible()
    await expect(tonight.getByRole('button', { name: "Can't make it" })).toBeVisible()

    const from = page.getByRole('region', { name: 'From Coach Xabi Alonso' })
    await expect(from.getByText(WORDS)).toBeVisible()
    const todo = page.getByRole('region', { name: 'To do' })
    await expect(todo.getByRole('listitem')).toHaveCount(2)
    await expect(todo.getByRole('listitem').nth(0)).toContainText('Bring both kits on Sunday')
    await expect(todo.getByRole('listitem').nth(1)).toContainText('First touch')
    await expect(todo.getByRole('listitem').nth(1).locator('q')).toHaveText('Open your body before it comes.')
    const report = page.getByRole('link', { name: '30 Nov Your new report' })
    await expect(report).toHaveAttribute('href', '/player/development/reports/ev-nov')
    // The homework has its own picture; the card under it has none.
    const play = page.getByRole('region', { name: 'Play It Right' })
    await expect(play.getByRole('button', { name: /^Play: / })).toBeVisible()
    await expect(play.getByRole('img')).toHaveCount(0)

    const top = async (row: number) => (await todo.getByRole('listitem').nth(row).boundingBox())!.y
    const before = await top(1) - await top(0)
    await from.getByRole('button', { name: /^Got it/ }).click()
    await expect(from.getByRole('button', { name: /^Got it/ })).toHaveAttribute('aria-pressed', 'true')
    await todo.getByRole('button', { name: 'Got it: Bring both kits on Sunday' }).click()
    await expect(todo).toContainText('1 of 2 done')
    await expect(todo.getByRole('listitem').nth(0).getByRole('button', { name: 'Undo Got it: Bring both kits on Sunday' })).toBeFocused()
    expect(await top(1) - await top(0)).toBe(before)

    const working = page.getByRole('region', { name: 'Working on' })
    await expect(working.getByRole('link', { name: 'Development' })).toHaveAttribute('href', '/player/development/objectives')
    await expect(working.getByRole('img', { name: /Scan before you receive: On track/ })).toBeVisible()
    const season = page.getByRole('region', { name: 'Your season' })
    await expect(season.getByRole('link', { name: 'Stats' })).toHaveAttribute('href', '/player/stats')
    await expect(season.locator('dd')).toHaveText(['3', '4', '6', '24'])
    await expect(season.locator('dd').first()).toHaveCSS('font-family', /Big Shoulders/)
    // TRAK-758's corner rule: one card of even tiles, each 5 px inside it, so 16 − 1 − 5 = 10 px corners.
    const tiles = season.locator('dl > div')
    await expect(tiles.first()).toHaveCSS('border-radius', '10px')
    expect(new Set(await tiles.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().width)))).size).toBe(1)

    // One column, in this order. Polled: each part grows into place as it loads.
    await expect.poll(async () => {
      const boxes = await Promise.all([lead, tonight, from, todo, report, play, working, season].map(part => part.boundingBox()))
      return boxes.every((box, i) => i === 0 || box!.y >= boxes[i - 1]!.y + boxes[i - 1]!.height)
    }).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await expect(page.getByRole('heading', { name: 'This week' })).toHaveCount(0)

    await gamePlan.click()
    await expect(page).toHaveURL(/\/player\/events\/ev-match$/)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
