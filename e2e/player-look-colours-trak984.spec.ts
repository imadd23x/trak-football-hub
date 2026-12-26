import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-984 (Imad, 23 Dec): a player's look changes colours only. Each player page is opened in the four looks, Light and
// Dark, on a phone (390 × 844): every element keeps the size, the corners and the font it has in Trak Light, and the main
// button is a pill in the look's colour. Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97984000-0000-4000-8000-000000000001'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const EVENTS = [
  { id: 'ev-tonight', event_type: 'training', title: 'Transition games', event_date: iso(0), start_time: '23:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2' },
  { id: 'ev-match', event_type: 'match', title: null, event_date: iso(4), start_time: '16:00:00', status: 'scheduled', sequence: 1,
    opponent: 'Palm City', home_away: 'away', meet_time: '15:00:00', venue: 'Palm City Sports Ground' },
]
const PLAN = {
  squad_player_id: 'sq-984', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [{ id: 'ob-1', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null,
    history: [{ due_on: '2026-11-30', status: 'on_track' }, { due_on: '2026-10-26', status: 'some_progress' }] }],
}
const TASK = { task_id: 't-984', title: 'Bring both kits on Sunday', source_type: 'manual', source_id: null, answer_kind: 'got_it',
  coach_name: 'Xabi Alonso', sent_at: new Date(Date.now() - 3600_000).toISOString(), due_at: `${iso(4)}T12:00:00Z`, time_zone: 'Asia/Dubai',
  answered: false, outdated: false, updated: false }
const HOMEWORK = { ...TASK, task_id: 't-homework', title: 'Match day', source_type: 'play_it_right', answer_kind: 'done', sent_at: new Date(Date.now() - 7200_000).toISOString() }
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-30T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-984', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-30', last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }
const played = (id: string, goals: number, assists: number) => ({ event_id: id, event_date: '2026-11-01', starts_at: '2026-11-01T12:00:00Z',
  title: 'Match', opponent: 'Lakeside', home_away: 'home', published_at: '2026-11-01T18:00:00Z', our_score: 3, their_score: 1, played: true,
  started: true, goals, assists, job: null, did_job: null, against_expectation: null, note: null, coach_name: null })

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@looks984.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-looks984-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-984', coach_user_id: 'coach-984', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/game_for_family': [{ squad_player_id: 'sq-984', event_id: 'ev-match', role: 'starter', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/report_for_player': [REPORT],
    '/rest/v1/rpc/child_events': EVENTS,
    '/rest/v1/rpc/my_tasks': [TASK, HOMEWORK],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'games', 'training', 'play_it_right'].includes(req.postDataJSON()?.p_feature))
    // One match's plan copy is read with .maybeSingle().
    if (path === '/rest/v1/game_for_family' && url.searchParams.get('event_id')) return json(rows[path] && (rows[path] as unknown[])[0])
    // An opened event is asked for by id; a single row comes back as an object.
    if (path === '/rest/v1/rpc/child_events' && url.searchParams.get('id')) return json(EVENTS.find(e => `eq.${e.id}` === url.searchParams.get('id')) ?? null)
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}


/** Each look, and its main button's colour in Light and in Dark. */
const LOOKS = [
  ['trak', { light: 'rgb(255, 107, 53)', dark: 'rgb(255, 107, 53)' }],
  ['nextgen', { light: 'rgb(8, 112, 94)', dark: 'rgb(60, 227, 194)' }],
  ['hellenic', { light: 'rgb(122, 92, 0)', dark: 'rgb(232, 190, 75)' }],
  ['gold', { light: 'rgb(128, 94, 8)', dark: 'rgb(229, 184, 75)' }],
] as const
const EIGHT = LOOKS.flatMap(([look, colour]) => (['light', 'dark'] as const).map(mode => ({ look, mode, colour: colour[mode] })))

/** What each element on the page measures: its size, corners and font, never its colours. Settings names the look in
 *  words, and a longer name is wider: every look is read under the same words. */
const shape = (page: Page) => page.evaluate(() => {
  for (const el of document.querySelectorAll('span')) if (/^(Trak|Next-gen|Hellenic Olympic|Gold), (Light|Dark)$/.test(el.textContent ?? '')) el.textContent = 'Look'
  return [...document.querySelectorAll('body *')].filter(el => el.getClientRects().length).map(el => {
    const css = getComputedStyle(el), box = el.getBoundingClientRect()
    return [el.tagName, (el.textContent ?? '').trim().slice(0, 24), css.fontFamily, css.fontSize, css.fontWeight, css.borderTopLeftRadius,
      `${Math.round(box.width)}x${Math.round(box.height)}`].join(' | ')
  })
})

const PAGES: { name: string; path: string; ready: RegExp; main?: string | RegExp }[] = [
  { name: 'home', path: '/player/home', ready: /Transition games/, main: 'Got it: Bring both kits on Sunday' },
  { name: 'events', path: '/player/events', ready: /Transition games/ },
  { name: 'event', path: '/player/events/ev-match', ready: /Palm City/ },
  { name: 'cant-make-it', path: '/player/events/ev-tonight', ready: /Transition games/ },
  { name: 'development', path: '/player/development', ready: /Scan before you receive/ },
  { name: 'reports', path: '/player/development/reports', ready: /Nov/ },
  { name: 'report', path: '/player/development/reports/ev-nov', ready: /November report/ },
  { name: 'full-report', path: '/player/development/reports/ev-nov/full', ready: /Nov/ },
  { name: 'play-it-right', path: '/player/development/play-it-right', ready: /This week/i, main: /^Play: / },
  { name: 'objectives', path: '/player/development/objectives', ready: /Scan before you receive/ },
  { name: 'stats', path: '/player/stats', ready: /Matches played/ },
  { name: 'card', path: '/player/card', ready: /Yamal/i },
  { name: 'matches', path: '/player/matches', ready: /Lakeside/ },
  { name: 'profile', path: '/player/profile', ready: /Appearance/ },
  { name: 'topic', path: '/player/development/play-it-right/topic/tec05', ready: /Play It Right/ },
]

for (const { name, path, ready, main } of PAGES) {
  test(`${name}: the same sizes, corners and fonts in all eight looks`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 390, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await backend(context, unexpected)
    await page.goto(path)
    // A first visit takes the "new" mark off what it opens (a report): the looks are read after it.
    await expect(page.getByText(ready).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 })
    let trak: string[] | undefined
    for (const { look, mode, colour } of EIGHT) {
      await page.evaluate(([l, m]) => { localStorage.setItem('trak.player-palette', l); localStorage.setItem('trak.player-theme', m) }, [look, mode])
      await page.goto(path)
      await expect(page.getByText(ready).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 })
      await page.evaluate(() => document.fonts.ready)
      // Parts load on their own: wait until two readings agree.
      let now: string[] = []
      await expect.poll(async () => { const before = now; now = await shape(page); return now.length > 0 && now.join() === before.join() }, { intervals: [300] }).toBe(true)
      if (main) await page.getByRole('button', { name: main, exact: true }).evaluate(el => el.scrollIntoView({ block: 'center' }))
      await page.screenshot({ path: info.outputPath(`984-${name}-${look}-${mode}.png`) })
      trak ??= now
      expect.soft(now.filter((line, i) => line !== trak![i]).slice(0, 8), `${look} ${mode}`).toEqual([])
      if (main) {
        const button = page.getByRole('button', { name: main, exact: true })
        await expect.soft(button, `${look} ${mode}`).toHaveCSS('background-color', colour)
        expect.soft(await button.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius) >= el.getBoundingClientRect().height / 2), 'a pill').toBe(true)
        // Trak's orange is on one button only; the rows under it are pine.
        if (look === 'trak') expect.soft(await page.locator('button:visible').evaluateAll((all, orange) =>
          all.filter(el => getComputedStyle(el).backgroundColor === orange).length, colour)).toBe(1)
      }
    }
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
