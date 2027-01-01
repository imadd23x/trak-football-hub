import { test, expect, devices, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { chipContrast, listLook, PLAIN_ROW } from './chip-contrast'

// TRAK-283 (Games 1/8): Games home and a game's page with the academy's games switch on, at a phone's and a
// laptop's width: no sideways scroll, and the keyboard reaches every control. TRAK-284: plan step 1, opponent and
// goals, saved as a draft; what was typed survives a look at another tab. Production build, synthetic intercepted
// backend; test people are named after footballers.
test.use({ timezoneId: 'Asia/Dubai' })

const COACH = '97283000-0000-4000-8000-000000000001'
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** A Dubai academy's match (UTC+4 all year): the wall clock typed and its instant. */
function match(id: string, squad: string | null, days: number, hhmm: string, over: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + 4 * 60 * MINUTE + days * DAY).toISOString().slice(0, 10)
  const starts = Date.parse(`${date}T${hhmm}:00+04:00`)
  return {
    id, coach_user_id: COACH, squad, title: 'Match', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + 90 * MINUTE).toISOString(), event_date: date,
    start_time: `${hhmm}:00`, end_time: null, meet_time: null, opponent: 'Synthetic Rovers U16', home_away: 'home',
    venue: 'Rehearsal Park', kit: 'Blue shirts', kit_snapshot: null, family_note: 'Bring water', notes: null, series_id: null,
    training_themes: [], cancel_reason: null, source: 'manual', organization_id: 'org-283', ...over,
  }
}
const MATCHES = [
  match('m-next', 'U16', 3, '11:00', { opponent: 'Parkview Athletic U16' }),
  match('m-draft', 'U14', 6, '17:30', { opponent: 'Synthetic United U14', published: false, home_away: 'away', venue: 'United Ground' }),
  match('m-past', 'U16', -5, '10:00', { opponent: 'Lakeside FC U16' }),
  match('m-old', null, -12, '18:00', { opponent: 'Riverside Academy' }),
]
// TRAK-285: Greece's Euro 2004 squad as the U16 roster; Karagounis is U14. Zagorakis to Basinas are confirmed, and
// Nikopolidis's family said he can't make it.
const players = [['Theodoros Zagorakis', 'U16'], ['Angelos Charisteas', 'U16'], ['Giorgos Karagounis', 'U14'], ['Traianos Dellas', 'U16'],
  ['Giourkas Seitaridis', 'U16'], ['Michalis Kapsis', 'U16'], ['Takis Fyssas', 'U16'], ['Angelos Basinas', 'U16'],
  ['Antonios Nikopolidis', 'U16'], ['Kostas Katsouranis', 'U16'], ['Stelios Giannakopoulos', 'U16'], ['Zisis Vryzas', 'U16'],
  ['Vasilios Tsiartas', 'U16'], ['Demis Nikolaidis', 'U16']].map(([name, squad], i) => ({
  id: `sq-${i + 1}`, coach_user_id: COACH, player_name: name, position: 'Midfielder', age_group: squad, shirt_number: i + 1,
  status: 'active', linked_player_id: null, created_at: '2026-10-01T08:00:00Z',
}))
const CONFIRMED = ['sq-1', 'sq-2', 'sq-4', 'sq-5', 'sq-6', 'sq-7', 'sq-8'].map(squad_player_id => ({ squad_player_id }))
const ABSENT = [{ squad_player_id: 'sq-9' }]

/** game_plans as the database keeps them: one row per match, written by the app's upsert. TRAK-285: the line-up rows
 *  go under `line-up:<match>:<squad row>`. TRAK-286: a share under `share:<match>`, as share_game_plan logs it. */
type Plans = Map<string, Record<string, unknown>>
/** TRAK-852: a coach's own season objective, long enough to be wider than a phone's card on one line. */
const LONG_OBJECTIVE = 'Win it back within five seconds of losing it, in their half'
// TRAK-286: Theodoros Zagorakis (sq-1) signs in as a player to read the shared plan.
const PLAYER = '97283000-0000-4000-8000-000000000002'

async function backend(context: BrowserContext, unexpected: string[], plans: Plans, me = COACH) {
  const user = { id: me, email: 'coach@games283.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: me, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-games283-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', headers: { 'content-range': '0-0/1' },
      body: JSON.stringify(single && Array.isArray(rows) ? rows[0] ?? null : rows) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const asked = url.searchParams.get('user_id') ?? ''
      // A player reads only their own profile, never their coach's (TRAK-300): the note's name comes with the copy.
      return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Fernando Santos' },
        { user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Theodoros Zagorakis' }]
        .filter(profile => asked.includes(profile.user_id) && (me === COACH || profile.user_id === me)))
    }
    // TRAK-286: what Share wrote for Theodoros, and the share itself.
    if (path === '/rest/v1/rpc/child_events') {
      const id = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(MATCHES.filter(m => m.published && (!id || m.id === id)))
    }
    // TRAK-319: the family's copy holds the role only; the job is in the child's own copy, and a starter gets no note.
    if (path === '/rest/v1/game_for_family') return json(plans.has('share:m-next') ? [{ event_id: 'm-next', squad_player_id: 'sq-1',
      role: 'starter', job: '', has_note: false, changed_at: null, coach_name: 'Fernando Santos' }] : [])
    if (path === '/rest/v1/game_for_player') return json(plans.has('share:m-next') ? [{ event_id: 'm-next', squad_player_id: 'sq-1',
      goals: [{ title: 'Win it back in their half', looks_like: 'Press when their keeper plays short.' }],
      job: 'Stay tight to their winger.', note: '', changed_at: null }] : [])
    // TRAK-441: the line-up the squad's players read: names and places only. sq-1 is the player himself.
    if (path === '/rest/v1/game_lineup_for_players') return json(plans.has('share:m-next') ? [
      ...['Antonios Nikopolidis', 'Takis Fyssas', 'Traianos Dellas', 'Michalis Kapsis', 'Giourkas Seitaridis', 'Stelios Giannakopoulos',
        'Theodoros Zagorakis', 'Kostas Katsouranis', 'Giorgos Karagounis', 'Angelos Charisteas', 'Zisis Vryzas'].map((name, i) => (
        { event_id: 'm-next', squad_player_id: i === 4 ? 'sq-1' : `sq-xi-${i}`, role: 'starter', slot: i + 1, name, formation: '4-4-2' })),
      ...['Angelos Basinas', 'Vassilios Tsiartas', 'Dimitrios Papadopoulos'].map((name, i) => (
        { event_id: 'm-next', squad_player_id: `sq-bench-${i}`, role: 'bench', slot: null, name, formation: '4-4-2' })),
    ] : [])
    // TRAK-288: the evaluation draft as save_game_evaluation keeps it, under `evaluation:<match>`.
    if (path === '/rest/v1/rpc/save_game_evaluation') {
      const body = req.postDataJSON() as Record<string, unknown>
      const saved_at = new Date().toISOString()
      plans.set(`evaluation:${body.p_event_id}`, { ...body, saved_at })
      return json(saved_at)
    }
    // TRAK-289: publishing marks the draft published and writes Theodoros's review (sq-1), as publish_game_evaluation does.
    if (path === '/rest/v1/rpc/publish_game_evaluation') {
      const body = req.postDataJSON() as { p_event_id: string }
      const draft = plans.get(`evaluation:${body.p_event_id}`)!
      plans.set(`evaluation:${body.p_event_id}`, { ...draft, published_at: new Date().toISOString() })
      const played = (draft.p_players as { played: boolean }[]).filter(p => p.played).length
      return json({ reviews: played, logged: 0, skipped: [] })
    }
    if (path === '/rest/v1/game_review_for_family' || path === '/rest/v1/game_review_for_player') {
      const draft = [...plans.entries()].find(([key, value]) => key.startsWith('evaluation:') && value.published_at)?.[1]
      const own = (draft?.p_players as { id: string; played: boolean; did_job?: string; against_expectation?: string; note?: string }[] | undefined)
        ?.find(p => p.id === 'sq-1' && p.played)
      if (!draft || !own) return json([])
      const line = (plans.get(`line-up:${draft.p_event_id}:sq-1`) ?? {}) as { job?: string; context?: string[]; expectation?: string }
      // TRAK-319: the job, did the job and the note are in the child's own row; the family's has neither.
      return json(path.endsWith('for_player') ? [{ event_id: draft.p_event_id, squad_player_id: 'sq-1', note: own.note ?? '',
          job: line.job ?? '', did_job: own.did_job ?? 'yes' }]
        : [{ event_id: draft.p_event_id, session_id: 'session-1', squad_player_id: 'sq-1', our_score: draft.p_our_score, their_score: draft.p_their_score,
          job: '', did_job: null, expectation: line.expectation ?? 'usual', context: line.context ?? [],
          against_expectation: own.against_expectation ?? 'met', has_note: false, coach_name: 'Fernando Santos', published_at: draft.published_at }])
    }
    if (path.startsWith('/rest/v1/game_evaluation')) {
      const drafts = [...plans.entries()].filter(([key]) => key.startsWith('evaluation:')).map(([, draft]) => draft)
      const one = url.searchParams.get('event_id')?.replace(/^eq\./, '')
      const mine = drafts.filter(draft => !one || draft.p_event_id === one)
      const listed = mine.flatMap(draft => draft.p_players as { id: string; played: boolean; did_job?: string; against_expectation?: string; note?: string; line?: string; moved_to?: string[]; started?: boolean }[])
      if (path === '/rest/v1/game_evaluations') return json(mine.map(draft => ({ event_id: draft.p_event_id, our_score: draft.p_our_score,
        their_score: draft.p_their_score, goals: draft.p_goals, how_they_scored: draft.p_how_they_scored, plan_worked: draft.p_plan_worked,
        saved_at: draft.saved_at, published_at: draft.published_at ?? null, size: draft.p_size ?? null })))
      // TRAK-518: as save_game_evaluation keeps it, an answer not given stays empty.
      if (path === '/rest/v1/game_evaluation_players') return json(listed.map(p => ({ squad_player_id: p.id, played: p.played,
        did_job: p.did_job ?? null, against_expectation: p.against_expectation ?? null, line: p.line ?? null, moved_to: p.moved_to ?? [],
        started: p.started ?? false })))
      if (path === '/rest/v1/game_evaluation_notes') return json(listed.filter(p => p.note).map(p => ({ squad_player_id: p.id, note: p.note })))
    }
    if (path === '/rest/v1/game_shares') return json([...plans.entries()].filter(([key]) => key.startsWith('share:')).map(([, share]) => share))
    if (path === '/rest/v1/rpc/share_game_plan') {
      const body = req.postDataJSON() as { p_event_id: string; p_talked: boolean }
      plans.set(`share:${body.p_event_id}`, { event_id: body.p_event_id, shared_at: new Date().toISOString(), talked: body.p_talked })
      return json(1)
    }
    if (path === '/rest/v1/squad_players' && me === PLAYER) return json([{ id: 'sq-1', coach_user_id: COACH }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-283', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-283', name: 'Rehearsal FC', logo_url: null }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    // TRAK-312: the whole roster in one check; the ids still waiting.
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/event_confirmations') return json(CONFIRMED)
    if (path === '/rest/v1/event_absences') return json(ABSENT)
    if (path === '/rest/v1/game_plan_players' && req.method() === 'POST') {
      for (const row of req.postDataJSON() as Record<string, unknown>[]) plans.set(`line-up:${row.event_id}:${row.squad_player_id}`, row)
      return route.fulfill({ status: 201, body: '' })
    }
    if (path === '/rest/v1/game_plan_players') {
      const one = url.searchParams.get('event_id')?.replace(/^eq\./, '')
      return json([...plans.entries()].filter(([key]) => key.startsWith(`line-up:${one}:`)).map(([, row]) => row))
    }
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    // TRAK-441: the family's look (family_look) is off unless a test sets 'look'; on a laptop its frame reads the academy.
    if (path === '/rest/v1/rpc/family_feature_on') return json(plans.has('look') && req.postDataJSON()?.p_feature !== 'player_frame') // TRAK-695: the player frame (player_frame) stays off here.
    if (path === '/rest/v1/rpc/family_academy') return json({ name: 'Rehearsal FC', logo_url: null })
    // TRAK-350: the season plan's switch is on here, so Home asks for the squad's plan; there is none.
    if (path === '/rest/v1/season_plans') return json(plans.has('season') ? [{ id: 'plan-1', squad: 'U16', starts_on: '2026-09-01', ends_on: '2027-06-30',
      shared_at: '2026-09-02T10:00:00Z', positions_known: true, watch_rule: null, last_shared_at: null, unshared_parts: [], unshared_players: [], eval_every: '6w' }] : [])
    if (path === '/rest/v1/season_objectives') return json(plans.has('season') ? [{ id: 'so-1', place: 1, title: LONG_OBJECTIVE, looks_like: '',
      phase: null, status: null, created_at: '2026-09-01T10:00:00Z', retired_at: null }] : [])
    if (path === '/rest/v1/coach_calendar_events') {
      const one = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(one ? MATCHES.filter(m => m.id === one) : MATCHES)
    }
    if (path === '/rest/v1/game_plans' && req.method() === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>
      plans.set(body.event_id as string, { ...body, created_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      return route.fulfill({ status: 201, body: '' })
    }
    if (path === '/rest/v1/game_plans') {
      const one = url.searchParams.get('event_id')?.replace(/^eq\./, '')
      return json([...plans.entries()].filter(([key, plan]) => !key.includes(':') && (!one || plan.event_id === one)).map(([, plan]) => plan))
    }
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // TRAK-860: the line-up asks for the players' pictures (player_pictures is on here); none are stored.
    if (path === '/storage/v1/object/sign/player-pictures') return json([])
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, path: string, width: number, height: number, plans: Plans = new Map(), me = COACH) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, unexpected, plans, me)
  await page.goto(path)
  return { unexpected, errors }
}
/** Match header (Imad, 6 Nov): the match's state beside its title. Once the page scrolls, the compact row repeats it. */
const matchStatus = (page: Page) => page.getByRole('heading', { level: 1 }).locator('..')
/** Save draft is in the match header. On a phone it folds into the header's "…" menu, and a toast says it's saved. */
async function saveDraft(page: Page) {
  if (page.viewportSize()!.width > 560) {
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
    return
  }
  await page.getByRole('button', { name: 'More actions', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved', { exact: true })).toBeVisible()
}
/** TRAK-878 (4a-11): a job in the coach's own words is Custom at the end of the place's jobs, then the words. */
async function ownJob(page: Page, name: string, words: string) {
  await expect(page.getByRole('button', { name: `Only ${name} sees this` }).first()).toBeVisible()
  await page.getByRole('combobox', { name: 'Job', exact: true }).click()
  await page.getByRole('option', { name: 'Custom', exact: true }).click()
  await page.getByRole('textbox', { name: 'Job in your words' }).fill(words)
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

/** Tab from the top of the page; every control in `scope` must take focus at least once. A tab list is one stop
 *  (roving focus): its other tabs are reached with the arrow keys, which the tests check separately. So is a radio
 *  group, when `fields` adds a form's inputs. A closed card's fields are inert (TRAK-288), so they're left out. */
async function everyControlByKeyboard(page: Page, scope: string, fields = false) {
  const kinds = `a[href], button:not([disabled]), [tabindex="0"]${fields ? ', input:not([type="radio"]), textarea' : ''}`
  const controls = await page.locator(`${scope} :is(${kinds}):not([tabindex="-1"], [role="tablist"])`).evaluateAll(els =>
    els.filter(el => (el as HTMLElement).offsetParent !== null && el.getAttribute('aria-hidden') !== 'true' && !el.closest('[inert]'))
      .map((el, i) => { (el as HTMLElement).dataset.kb = String(i); return String(i) }))
  const reached = new Set<string>()
  await page.locator('body').focus()
  for (let i = 0; i < 120 && reached.size < controls.length; i++) {
    await page.keyboard.press('Tab')
    const kb = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.kb)
    if (kb) reached.add(kb)
  }
  const missed = controls.filter(kb => !reached.has(kb))
  const names = await Promise.all(missed.map(kb => page.locator(`[data-kb="${kb}"]`).first().evaluate(el => el.outerHTML.slice(0, 120))))
  return { count: controls.length, missed: names }
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`Games home at ${width} px: the next game, its draft and the squad's matches`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map([['m-next', { event_id: 'm-next', strength: null, their_formation: null, key_players: [], scouting: '',
      goals: [{ title: 'Win it back in their half', looks_like: '' }], created_at: '2026-10-27T17:00:00Z', updated_at: '2026-10-27T17:40:00Z' }]])
    const { unexpected, errors } = await open(page, context, '/coach/matches', width, height, plans)
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible()
    const next = page.getByRole('region', { name: 'Next match' })
    await expect(next.getByText('vs Parkview Athletic U16')).toBeVisible()
    await expect(next.getByText('Draft', { exact: true })).toBeVisible()
    // TRAK-286: with a draft, sharing it is next. TRAK-333: on a split button, with the match's other pages behind it.
    await expect(next.getByRole('button', { name: 'Share plan', exact: true })).toBeVisible()
    await expect(next.getByRole('button', { name: 'Share plan more actions' })).toBeVisible()
    // TRAK-588: no Open drafts box; the draft is on its badge. TRAK-590: no month strip.
    await expect(page.getByRole('heading', { name: 'Open drafts' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Match calendar' })).toHaveCount(0)
    // TRAK-592: only the matches to come; the two played are behind Past matches.
    const upcoming = page.getByRole('region', { name: 'Upcoming matches' })
    await expect(upcoming.getByRole('link')).toHaveCount(2)
    await expect(page.getByRole('button', { name: /^Past matches/ })).toContainText('2')
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`games-home-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '.trak-wide')
    // TRAK-592: split button (2), the 2 matches to come, Past matches: 5.
    expect(keyboard.count).toBeGreaterThanOrEqual(5)
    expect(keyboard.missed).toEqual([])
    // TRAK-852: as Pen draws a list. A sentence-case heading, one panel with its rows inside, each status in plain words
    // a reader can read. They were capitals, a bordered card a row, and outlined chips. In light Pine, the coach's look
    // since TRAK-853.
    const look = await listLook(upcoming)
    expect(look.heading).toBe('none')
    expect(look.panel).toEqual({ edge: '1px', radius: '16px' })
    for (const row of look.rows) expect(row).toMatchObject(PLAIN_ROW)
    for (const status of await upcoming.getByRole('link').locator(':scope > :last-child').all()) expect((await chipContrast(status)).ratio).toBeGreaterThanOrEqual(4.5)
    await expect(next.getByRole('heading', { name: 'Next match' })).toHaveCSS('text-transform', 'none')
    expect((await chipContrast(next.getByText('Draft', { exact: true }))).ratio).toBeGreaterThanOrEqual(4.5)
    await expect(next.getByText('Draft', { exact: true })).toHaveCSS('border-top-width', '0px')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`a game's page at ${width} px: Logistics, then Game plan and Evaluation`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-draft', width, height)
    await expect(page.getByRole('heading', { level: 1, name: 'vs Synthetic United U14' })).toBeVisible()
    await expect(page.getByText('Not shared', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`game-logistics-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '.max-w-\\[960px\\]')
    expect(keyboard.missed).toEqual([])

    // The keyboard moves between the panels (Arc tabs).
    await page.getByRole('tab', { name: 'Logistics' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('heading', { name: 'Instructions' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    // TRAK-288: until full time it says when it opens.
    await expect(page.getByRole('heading', { name: /^Opens at full time, \d\d:\d\d$/ })).toBeVisible()
    expect(page.url()).toContain('?tab=evaluation')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-331 (Imad, 2 Nov): Edit pulls up Schedule's own edit sheet on the match page; the coach never leaves the match.
  // TRAK-689 (Imad, 2 Dec): a match's details are changed on its page, a group at a time; the 4-step form is gone.
  test(`a game's logistics at ${width} px: a pencil on each group opens that group only`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next', width, height)
    for (const name of ['Match', 'When', 'Where', 'Kit', 'Message']) await expect(page.getByRole('button', { name: `Edit ${name}`, exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit event', exact: true })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`logistics-${width}.png`) })
    for (const [name, field] of [['When', /^Date\b/], ['Where', 'Venue']] as const) {
      await page.getByRole('button', { name: `Edit ${name}`, exact: true }).click()
      // A sheet on a phone; in place on a laptop.
      const editor = width < 1024 ? page.getByRole('dialog', { name }) : page.locator('dl dd').filter({ has: page.getByRole('button', { name: 'Cancel' }) })
      // TRAK-718: exact, or Venue also finds the Saved venues group on a phone.
      await expect(typeof field === 'string' ? editor.getByLabel(field, { exact: true }) : editor.getByRole('button', { name: field })).toBeVisible()
      await expect(editor.getByLabel('Opponent')).toHaveCount(0)
      await page.waitForTimeout(500)
      await page.screenshot({ path: testInfo.outputPath(`logistics-${name.toLowerCase()}-${width}.png`) })
      expect(await sideways(page)).toBeLessThanOrEqual(0)
      if (width < 1024) await page.keyboard.press('Escape'); else await editor.getByRole('button', { name: 'Cancel' }).click()
      await expect(editor).toBeHidden()
    }
    expect(new URL(page.url()).pathname).toBe('/coach/matches/m-next')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`a game's plan at ${width} px: tactics and analysis, kept across tabs and saved as a draft`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map()
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', width, height, plans)
    await expect(page.getByRole('heading', { name: 'Instructions' })).toBeVisible()
    await expect(page.getByText('No plan')).toBeVisible()
    // TRAK-328: no empty instruction until one is added.
    await expect(page.getByRole('group', { name: /^Instruction \d$/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Add instruction' }).click()
    const goal = page.getByRole('group', { name: 'Instruction 1' })
    await goal.getByLabel('Instruction', { exact: true }).fill('Win it back in their half')
    await goal.getByLabel('What it looks like').fill('Press when their keeper plays short.')
    // TRAK-852 (Imad, 16 Dec; faults F4 and F6): Remove is a bin at the instruction's top right, and how strong they
    // are is a three-way switch across its card, with no line under each answer.
    const bin = goal.getByRole('button', { name: 'Remove instruction 1' })
    await expect(bin).toHaveText('')
    const binBox = (await bin.boundingBox())!, titleBox = (await goal.getByLabel('Instruction', { exact: true }).boundingBox())!
    expect(binBox.x).toBeGreaterThan(titleBox.x + titleBox.width - 1)
    const strength = page.getByRole('group', { name: /^How strong are/ })
    await expect(strength.getByRole('button')).toHaveText(['Weaker', 'Similar', 'Stronger'])
    await expect(page.getByText(/We expect/)).toHaveCount(0)
    const track = (await strength.boundingBox())!, last = (await strength.getByRole('button', { name: 'Stronger' }).boundingBox())!
    expect(track.x + track.width - (last.x + last.width)).toBeLessThan(12)
    await page.getByText('Stronger', { exact: true }).click()
    await page.getByLabel('What you know about them').fill('Their keeper plays short to the left centre-back.')
    // TRAK-328: the lock says who sees how strong they are. Arc's tooltip also holds a hidden copy it measures, so the
    // check is what a screen reader hears: the lock's description.
    const lock = page.getByRole('button', { name: 'Who sees how strong they are' })
    // TRAK-605: it says so with the bubble closed too.
    await expect(lock).toHaveAccessibleDescription('Only you can see this')
    // A person clicks once the page has stopped moving. At 1440 px (since #776's 44 px controls) Playwright scrolls just
    // before its click, as the lock sits under the top bar; the browser reports that scroll a frame later, just after
    // the bubble opens, and the bubble closes on a scroll, as it should. So the lock goes to the middle of the screen
    // first, and the click waits until that scroll has been reported.
    await lock.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await lock.click()
    await expect(page.getByRole('tooltip')).toBeAttached()
    await expect(lock).toHaveAccessibleDescription('Only you can see this')
    await lock.click()
    await expect(page.getByRole('tooltip')).toHaveCount(0)

    // A look at Logistics, with the panel's exit animation, keeps every field.
    await page.getByRole('tab', { name: 'Logistics' }).click()
    await expect(page.getByText('Shared', { exact: true })).toBeVisible()
    await page.waitForTimeout(600)
    await page.getByRole('tab', { name: 'Game plan' }).click()
    await expect(goal.getByLabel('Instruction', { exact: true })).toHaveValue('Win it back in their half')

    await saveDraft(page)
    await expect(matchStatus(page).getByText('Draft', { exact: true })).toBeVisible()
    expect(plans.get('m-next')).toMatchObject({ strength: 'stronger',
      goals: [{ title: 'Win it back in their half', looks_like: 'Press when their keeper plays short.' }] })
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`game-plan-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    // TRAK-328: their line-up's formation select and Add a key player went with the card.
    expect(keyboard.count).toBeGreaterThanOrEqual(8)
    expect(keyboard.missed).toEqual([])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-285: on a phone the player's sheet is a bottom sheet: it opens, scrolls, and closes with Esc and with a swipe.
// TRAK-852 (Imad, 16 Dec; fault F3): the "needs you" chip was a solid fill. In light Pine that was a muddy amber with
// white words under AA. It takes the shared tint; so does the tab's "!". Light Pine is the coach's look (TRAK-853).
test('the "needs you" chip on a match page: a tint with words that read in light Pine', async ({ page, context }, testInfo) => {
  const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', 390, 844)
  const chip = page.getByText('No plan')
  const mark = page.getByRole('tab', { name: /Game plan/ }).getByText('!')
  await expect(chip).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('needs-you-chip.png') })
  for (const words of [chip, mark]) {
    const { fill, ratio } = await chipContrast(words)
    expect.soft(fill, 'not the solid amber').not.toBe('176 120 0')
    expect.soft(ratio, 'the words against the chip').toBeGreaterThanOrEqual(4.5)
  }
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test("a game's line-up at 390 px: the player's sheet opens, scrolls and closes with Esc and with a swipe", async ({ page, context }, testInfo) => {
  const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', 390, 844)
  await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
  await expect(page.getByRole('heading', { name: 'Line-up', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Slot 1, empty' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await sheet.getByRole('combobox', { name: 'Who plays here?' }).click()
  await page.getByRole('option', { name: /^Theodoros Zagorakis/ }).click()
  await expect(sheet.getByRole('combobox', { name: 'Job', exact: true })).toBeVisible()
  await ownJob(page, 'Theodoros', 'Command the box on crosses.')
  await page.waitForTimeout(400)
  await page.screenshot({ path: testInfo.outputPath('line-up-sheet-390.png') })

  // Expanded with its grabber, it scrolls to the last field.
  await sheet.getByRole('button', { name: 'Expand sheet' }).click()
  await page.waitForTimeout(500)
  const box = (await sheet.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.75)
  await page.mouse.wheel(0, 1200)
  await expect(sheet.getByRole('group', { name: 'Expectation', exact: true })).toBeInViewport()

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('button', { name: 'Theodoros Zagorakis, slot 1' })).toBeVisible()

  // A swipe down on the sheet's header closes it too.
  await page.getByRole('button', { name: 'Theodoros Zagorakis, slot 1' }).click()
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(500)
  const title = (await sheet.getByRole('heading', { name: 'Theodoros Zagorakis' }).boundingBox())!
  await page.mouse.move(title.x + title.width / 2, title.y + title.height / 2)
  await page.mouse.down()
  await page.mouse.move(title.x + title.width / 2, title.y + 520, { steps: 12 })
  await page.mouse.up()
  await expect(sheet).toBeHidden()
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// Imad, 26 Nov: on an iPhone, picking who plays in a slot zoomed the page in and it stayed zoomed. The sheet's boxes
// are Arc's, at 14 px, which TRAK-178's 16 px rule for touch screens missed.
test.describe('on an iPhone', () => {
  const { viewport, deviceScaleFactor, isMobile, hasTouch } = devices['iPhone 15']
  test.use({ viewport, deviceScaleFactor, isMobile, hasTouch })

  test("a game's line-up sheet: no box small enough for iPhone to zoom in on it", async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', viewport.width, viewport.height)
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'a touch screen').toBe(true)
    const px = (box: Locator) => box.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
    await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
    await page.getByRole('button', { name: 'Slot 1, empty' }).click()
    const sheet = page.getByRole('dialog')
    const search = sheet.getByRole('combobox', { name: 'Who plays here?' })
    expect(await px(search), 'Who plays here?').toBeGreaterThanOrEqual(16)
    await search.click()
    await page.getByRole('option', { name: /^Theodoros Zagorakis/ }).click()
    // TRAK-878: the job is a list (a button, which iPhone doesn't zoom in on); Custom's own words are a box.
    await ownJob(page, 'Theodoros', 'Command the box on crosses.')
    expect(await px(sheet.getByRole('textbox', { name: 'Job in your words' })), 'Job in your words').toBeGreaterThanOrEqual(16)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath('line-up-sheet-iphone.png') })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
})

// TRAK-285: on a laptop the sheet is a panel beside the pitch, so the pitch stays in view while the coach edits.
test("a game's line-up at 1440 px: the player's card beside the pitch, edited with the pitch in view", async ({ page, context }, testInfo) => {
  const plans: Plans = new Map()
  const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', 1440, 900, plans)
  await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
  // TRAK-513: one card holds the picker, the pitch and the lists; the pitch itself is what stays in view.
  const pitch = page.getByRole('group', { name: '4-4-2, starting players. Attacking upwards.' })
  await expect(pitch).toBeVisible()
  await page.waitForTimeout(400)
  // TRAK-329: the formations are one dropdown on the pitch, a header per format.
  await page.getByRole('combobox', { name: 'Format and shape' }).click()
  await expect(page.getByRole('group', { name: '9 a side' })).toBeVisible()
  await page.waitForTimeout(400)
  await page.screenshot({ path: testInfo.outputPath('formations-1440.png') })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox', { name: 'Format and shape' })).toBeHidden()
  await page.getByRole('button', { name: 'Slot 2, empty' }).click()
  await page.getByRole('combobox', { name: 'Who plays here?' }).click()
  await page.getByRole('option', { name: /^Traianos Dellas/ }).click()
  await ownJob(page, 'Traianos', 'Stay tight to their number 9. Win the first header.')
  const job = page.getByRole('textbox', { name: 'Job in your words' })
  await expect(pitch).toBeInViewport()
  await expect(job).toBeInViewport()
  // TRAK-358: Everyone's job and its count went; the face says it (a midfielder at the back is out of position).
  await expect(page.getByRole('button', { name: 'Traianos Dellas, slot 2, has a job, context: out of position', exact: true })).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  // TRAK-878: the card starts level with the pitch, the bench and the rest under the card.
  const card = page.getByRole('complementary').filter({ has: job })
  expect(Math.abs((await card.boundingBox())!.y - (await page.getByRole('region', { name: 'Line-up' }).boundingBox())!.y)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
  expect(plans.get('line-up:m-next:sq-4')).toMatchObject({ role: 'starter', slot: 2, job: 'Stay tight to their number 9. Win the first header.' })
  await page.waitForTimeout(500)
  await page.screenshot({ path: testInfo.outputPath('line-up-1440.png'), fullPage: true })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
  expect(keyboard.missed).toEqual([])
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-286, TRAK-332: Review & share. One card reads every part of the plan; its Share plan is ready at once for a
// published match (TRAK-943 took the face-to-face tick out), and the keyboard shares it.
const DRAFT = (): Plans => new Map([
  ['m-next', { event_id: 'm-next', strength: 'stronger', their_formation: null, key_players: [], scouting: 'Their 9 is quick.', format: 11,
    formation: '4-4-2', goals: [{ title: 'Win it back in their half', looks_like: 'Press when their keeper plays short.' }],
    created_at: '2026-10-27T17:00:00Z', updated_at: '2026-10-27T17:40:00Z' }],
  ['line-up:m-next:sq-1', { event_id: 'm-next', squad_player_id: 'sq-1', role: 'starter', slot: 4, job: 'Stay tight to their winger.',
    note: 'Second game at right-back. Proud of you.', context: ['out_of_position'], expectation: 'stretch' }],
])
/** A Trak colour token as the browser resolves it, and an Arc badge's tone and shape (TRAK-370). */
const trak = (page: Page, token: string) => page.evaluate(name => `rgb(${getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).join(', ')})`, token)

// TRAK-317: a starter expected to stretch stands out on the pitch, with a key under it. TRAK-358 (Season plan 10/18;
// Tarek, 6 Nov): on Formations' pitch every face has its markers: a yellow ring for Stretch, a green one for Lead, a ✓
// for a job and an i for context, each said in the face's name too. TRAK-370's orange and blue stay on the badges,
// which left the line-up with Everyone's job (the evaluation test checks them).
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`stretch and lead starters at ${width} px: yellow and green rings on the pitch, a ✓ and an i, and the key`, async ({ page, context }, testInfo) => {
    const plans = DRAFT()
    plans.set('line-up:m-next:sq-2', { event_id: 'm-next', squad_player_id: 'sq-2', role: 'starter', slot: 2, job: 'Organise the back four.',
      note: '', context: [], expectation: 'lead' })
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', width, height, plans)
    await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
    const stretch = page.getByRole('button', { name: 'Theodoros Zagorakis, slot 4, stretch, has a job, context: out of position', exact: true })
    const lead = page.getByRole('button', { name: 'Angelos Charisteas, slot 2, lead, has a job', exact: true })
    await expect(stretch).toBeVisible()
    await expect(lead).toBeVisible()
    const ring = (face: ReturnType<Page['getByRole']>) => face.locator('[class*="shadow-"]').first().evaluate(el => getComputedStyle(el).boxShadow)
    const yellow = await trak(page, '--t-attention'), green = await trak(page, '--t-lead')
    expect(yellow).toBe('rgb(234, 179, 8)') // needs you, #EAB308 in light Pine since TRAK-872
    expect(await ring(stretch)).toContain(yellow)
    expect(await ring(lead)).toContain(green)
    // TRAK-1058 (Imad, 29 Dec): Lead's ring stands out on the pitch (3:1 or more; success's dark green was 1.8:1).
    const light = (rgb: string) => { const [r, g, b] = rgb.match(/\d+/g)!.map(v => +v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    expect((light(green) + 0.05) / (light(await trak(page, '--t-pitch')) + 0.05)).toBeGreaterThanOrEqual(3)
    await expect(stretch.locator('[data-mark="done"]')).toBeVisible()
    await expect(stretch.locator('[data-mark="context"]')).toBeVisible()
    await expect(lead.locator('[data-mark="context"]')).toHaveCount(0)
    const key = page.getByRole('list', { name: 'Key' })
    await expect(key.getByText('Stretch', { exact: true })).toBeVisible()
    await expect(key.getByText('Lead', { exact: true })).toBeVisible()
    // TRAK-1058 (Imad, 29 Dec): the key is centred under the pitch.
    const [pitchBox, first, last] = await Promise.all([page.getByRole('group', { name: /starting players/ }), key.getByRole('listitem').first(), key.getByRole('listitem').last()].map(async el => (await el.boundingBox())!))
    expect(Math.abs((first.x + last.x + last.width) / 2 - (pitchBox.x + pitchBox.width / 2))).toBeLessThanOrEqual(2)
    await page.waitForTimeout(400)
    await page.getByRole('region', { name: 'Line-up' }).screenshot({ path: testInfo.outputPath(`rings-pitch-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`a game's Review & share at ${width} px: every part at a glance, then share by keyboard`, async ({ page, context }, testInfo) => {
    const plans = DRAFT()
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan&step=share', width, height, plans)
    const card = page.getByRole('region', { name: 'Game plan review' })
    await expect(card).toBeVisible()
    await expect(card.getByRole('list', { name: 'The plan' }).getByRole('listitem')).toHaveCount(5)
    // TRAK-347 (Imad, 3 Nov): a laptop's top bar is the trail, with no trail on the page; a phone keeps the page's own.
    if (width >= 1024) {
      await expect(page.getByRole('navigation', { name: 'Breadcrumb', exact: true })).toHaveText(/^Matches\s*\/?\s*vs Parkview Athletic U16$/)
      await expect(page.getByRole('navigation', { name: 'Breadcrumb', exact: true }).getByRole('link', { name: 'Matches' })).toHaveAttribute('href', '/coach/matches')
      await expect(page.getByRole('navigation', { name: 'Breadcrumb trail' })).toHaveCount(0)
    } else {
      // TRAK-982: on a phone the chevron with the page's name; on a tablet held upright the trail.
      if (width < 768) await expect(page.getByRole('link', { name: 'Matches', exact: true })).toBeVisible()
      else await expect(page.getByRole('navigation', { name: 'Breadcrumb trail' })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Breadcrumb', exact: true })).toHaveCount(0)
    }
    // TRAK-369 (Imad, 4 Nov): two equal halves, the gauge with what's left under it and the countdown, nothing between
    // them; on a phone the countdown goes under the gauge.
    const box = async (locator: ReturnType<typeof page.getByRole>) => (await locator.boundingBox())!
    const [whole, gauge, left, label, clock] = await Promise.all([box(card), box(card.getByRole('img', { name: /parts ready/ })),
      // What's left is its icon and its words, centred together.
      box(card.getByText('1 incomplete', { exact: true }).locator('..')), box(card.getByText('Kick-off in', { exact: true })),
      box(card.getByRole('timer', { name: 'Kick-off in' }))])
    const middleY = (top: number, bottom: number) => (top + bottom) / 2
    const centreX = (b: { x: number; width: number }) => b.x + b.width / 2
    expect(left.y).toBeGreaterThanOrEqual(gauge.y + gauge.height)
    expect(Math.abs(centreX(left) - centreX(gauge))).toBeLessThanOrEqual(2)
    if (width >= 1024) {
      expect(Math.abs(middleY(gauge.y, left.y + left.height) - middleY(label.y, clock.y + clock.height))).toBeLessThanOrEqual(2)
      expect(Math.abs((centreX(gauge) + centreX(clock)) / 2 - centreX(whole))).toBeLessThanOrEqual(2)
      expect(centreX(gauge)).toBeLessThan(centreX(whole))
    } else {
      expect(label.y).toBeGreaterThan(left.y + left.height)
    }
    // Arc's countdown digits are the gauge count's size.
    expect(await card.getByRole('timer').evaluate(el => getComputedStyle(el.querySelector('[class*="units"]')!).fontSize)).toBe('28px')
    const share = card.getByRole('button', { name: 'Share plan', exact: true })
    await expect(share).toBeEnabled()
    // TRAK-369: no line for who gets it and none for the tick before sharing.
    await expect(card.getByText(/and their families|^Tick /)).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Preview' })).toHaveCount(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`review-share-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await expect(card.getByRole('checkbox')).toHaveCount(0)
    // Every control, Share plan included, takes focus from the keyboard.
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.count).toBeGreaterThan(5)
    expect(keyboard.missed).toEqual([])
    await share.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('region', { name: /^Shared at / })).toBeVisible()
    expect(plans.get('share:m-next')).toMatchObject({ talked: true })
    expect(plans.get('m-next')).toMatchObject({ goals: [{ title: 'Win it back in their half' }] })
    await expect(matchStatus(page).getByText('Plan shared')).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`shared-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-290: Schedule (Share at… until TRAK-345) sits behind Share plan's chevron and opens by keyboard; its day and
// time pickers fit the step, side by side under the button (TRAK-345), and Share plan is the app's green. A
// scheduled plan waits with "Shares …", Change time opens the pickers on the time it has, and every control takes focus
// from the keyboard. What's sent is the unit tests' (game-share-at-trak290).
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`Schedule at ${width} px: the chevron by keyboard, then a scheduled plan waits`, async ({ page, context }, testInfo) => {
    const plans = DRAFT()
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan&step=share', width, height, plans)
    await expect(page.getByRole('region', { name: 'Game plan review' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Share plan more actions' })).toBeEnabled()
    await page.getByRole('button', { name: 'Share plan more actions' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menuitem', { name: 'Schedule' })).toBeFocused()
    await page.keyboard.press('Enter')
    const day = page.getByRole('button', { name: /^Day\b/ }), time = page.getByRole('button', { name: /^Time\b/ })
    await expect(day).toBeVisible()
    await expect(time).toBeVisible()
    // Under Share plan, side by side.
    const [shareBox, dayBox, timeBox] = await Promise.all([page.getByRole('button', { name: 'Share plan', exact: true }).boundingBox(), day.boundingBox(), time.boundingBox()])
    expect(dayBox!.y).toBeGreaterThan(shareBox!.y + shareBox!.height)
    expect(Math.abs(dayBox!.y - timeBox!.y)).toBeLessThanOrEqual(1)
    expect(timeBox!.x).toBeGreaterThan(dayBox!.x + dayBox!.width)
    // TRAK-862 (Pen): Share plan is the step's main button, the coach's orange with pine words.
    await expect(page.getByRole('button', { name: 'Share plan', exact: true })).toHaveCSS('background-color', 'rgb(255, 107, 53)')
    await expect(page.getByRole('button', { name: 'Share plan', exact: true })).toHaveCSS('color', 'rgb(15, 46, 36)')
    await expect(page.locator('[role="tabpanel"]:not([hidden])').getByRole('button', { name: 'Schedule', exact: true })).toBeDisabled()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`share-at-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Scheduled for 19:30 the day before kick-off, Dubai time.
    const matchDay = MATCHES.find(m => m.id === 'm-next')!.event_date.slice(0, 10)
    const at = new Date(Date.parse(`${matchDay}T19:30:00+04:00`) - 24 * 60 * MINUTE).toISOString()
    plans.set('share:m-next', { event_id: 'm-next', shared_at: at, talked: true })
    await page.reload()
    const scheduled = page.getByRole('region', { name: 'Scheduled' })
    await expect(scheduled.getByText(/^Shares \w{3} 19:30$/)).toBeVisible()
    // TRAK-448: beside the title it reads "Plan scheduled"; the time is in this card only.
    await expect(page.getByText(/^Shares \w{3} 19:30$/)).toHaveCount(1)
    await expect(matchStatus(page).getByText('Plan scheduled', { exact: true })).toBeVisible()
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.missed).toEqual([])
    await scheduled.getByRole('button', { name: 'Change time' }).focus()
    await page.keyboard.press('Enter')
    await expect(scheduled.getByRole('button', { name: /^Move to \w{3} 19:30$/ })).toBeEnabled()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`scheduled-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-286: what Theodoros reads on his phone once it's shared: the goals, his job and the note just for him.
test("the player's event page at 390 px: the shared game plan", async ({ page, context }, testInfo) => {
  const plans = DRAFT()
  plans.set('share:m-next', { event_id: 'm-next', shared_at: new Date().toISOString() })
  const { unexpected, errors } = await open(page, context, '/player/event/m-next', 390, 844, plans, PLAYER)
  const section = page.getByRole('region', { name: 'Game plan' })
  await expect(section).toBeVisible()
  await expect(section.getByText('1. Win it back in their half')).toBeVisible()
  await expect(section.getByText('Your job')).toBeVisible()
  await expect(section.getByText('Stay tight to their winger.')).toBeVisible()
  // TRAK-441: the whole line-up on the coach's pitch, his own place marked, and the bench.
  const lineUp = page.getByRole('region', { name: 'Line-up' })
  const pitch = lineUp.getByRole('group', { name: 'The starting line-up, 4-4-2' })
  await expect(pitch.getByText('You', { exact: true })).toBeVisible()
  await expect(pitch.getByText('Antonios', { exact: true })).toBeVisible()
  await expect(lineUp.getByRole('list', { name: 'Bench' }).getByRole('listitem')).toHaveText(['Angelos', 'Dimitrios', 'Vassilios'])
  await page.waitForTimeout(500)
  await page.screenshot({ path: testInfo.outputPath('player-game-plan-390.png'), fullPage: true })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(pitch.getByText('You', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('player-game-plan-1440.png'), fullPage: true })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-441 slice 3.3: with the academy's family_look on, the same match is the coach's match header with tabs.
test("the player's match page in the coach's look: header, tabs, game plan and logistics at 390 and 1440 px", async ({ page, context }, testInfo) => {
  const plans = DRAFT()
  plans.set('share:m-next', { event_id: 'm-next', shared_at: new Date().toISOString() })
  plans.set('look', {})
  const { unexpected, errors } = await open(page, context, '/player/event/m-next', 390, 844, plans, PLAYER)
  await expect(page.getByRole('heading', { level: 1, name: /^vs / })).toBeVisible()
  const tabs = page.getByRole('tablist', { name: /^vs / })
  await expect(tabs.getByRole('tab')).toHaveText([/Logistics/, /Game plan/, /Evaluation/])
  await expect(tabs.getByRole('tab', { name: /Game plan/ })).toHaveAttribute('aria-selected', 'true')
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await tabs.getByRole('tab', { name: /Game plan/ }).click()
    await expect(page.getByRole('heading', { name: 'Your job' })).toBeVisible()
    await expect(page.getByText('Stay tight to their winger.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Team instructions' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Line-up' }).getByText('You', { exact: true })).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`family-match-plan-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await tabs.getByRole('tab', { name: 'Logistics' }).click()
    await expect(page.getByRole('tabpanel')).toBeVisible()
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`family-match-logistics-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  }
  // On a laptop the top bar is the trail, as the coach's.
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Matches')
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-373 (Imad, 5 Nov): while the match is on, Review & share's top right is the minute over a green bar, "HT" at
// half-time (15 minutes in the middle of the 90-minute slot), then "Locked" with the lock. The page's clock is set to
// 14 minutes after Lakeside's kick-off, then moved on.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`the match clock at ${width} px: the minute (as on TV) over a green bar, HT, then Locked`, async ({ page, context }, testInfo) => {
    const lakeside = MATCHES.find(m => m.id === 'm-past')!
    await page.clock.install({ time: new Date(Date.parse(lakeside.starts_at) + 14 * MINUTE + 10_000) })
    const plans: Plans = new Map([['m-past', { event_id: 'm-past', strength: 'similar', their_formation: null, key_players: [], scouting: '',
      format: 11, formation: '4-4-2', goals: [], created_at: '2026-10-20T17:00:00Z', updated_at: '2026-10-20T17:40:00Z' }]])
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-past?tab=plan&step=share', width, height, plans)
    const card = page.getByRole('region', { name: 'Game plan review' })
    const clock = card.getByRole('progressbar', { name: 'Match clock' })
    // Counted as on TV: 14 minutes played is 15'.
    await expect(clock).toHaveAttribute('aria-valuetext', 'Minute 15')
    await expect(card.getByText('15\'', { exact: true })).toBeVisible()
    await expect(card.getByRole('timer')).toHaveCount(0)
    // Trak's green, a fifth of the way along (14 of 75 minutes of play).
    const fill = clock.locator('span')
    expect(await fill.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(await page.evaluate(() =>
      `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim().split(/\s+/).join(', ')})`))
    await page.waitForTimeout(600)
    const share = await fill.evaluate(el => el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width)
    expect(share).toBeCloseTo(14 / 75, 1)
    await card.screenshot({ path: testInfo.outputPath(`match-clock-${width}.png`) })
    await page.clock.fastForward('24:00')
    await expect(card.getByText('HT', { exact: true })).toBeVisible()
    await expect(clock).toHaveAttribute('aria-valuetext', 'Half-time')
    await page.clock.fastForward('01:00:00')
    await expect(card.getByText('Locked', { exact: true })).toBeVisible()
    await expect(clock).toHaveCount(0)
    await card.screenshot({ path: testInfo.outputPath(`match-locked-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-287: a match that has kicked off shows its plan locked, with no Save or Share. TRAK-372 (Imad, 5 Nov): no lock
// alert, and what was written reads as written, with no boxes.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`a locked plan at ${width} px: written, not boxes, with no lock alert`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map([
      ['m-past', { event_id: 'm-past', strength: 'similar', their_formation: '4-3-3', key_players: [], scouting: 'Their 9 is quick.', format: 11,
        formation: '4-4-2', goals: [{ title: 'Win it back in their half', looks_like: 'Press when their keeper plays short.' }],
        created_at: '2026-10-20T17:00:00Z', updated_at: '2026-10-20T17:40:00Z' }],
      ['line-up:m-past:sq-1', { event_id: 'm-past', squad_player_id: 'sq-1', role: 'starter', slot: 4, job: 'Stay tight to their winger.',
        note: '', context: [], expectation: 'usual' }],
    ])
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-past?tab=plan', width, height, plans)
    await expect(page.getByText('Win it back in their half', { exact: true })).toBeVisible()
    await expect(page.getByText('Press when their keeper plays short.', { exact: true })).toBeVisible()
    await expect(page.getByText('Their 9 is quick.', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Locked at kick-off, \d\d:\d\d$/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0)
    await expect(page.locator('[role="tabpanel"]:not([hidden])').getByRole('textbox')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Add instruction/ })).toHaveCount(0)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`locked-plan-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.count).toBeGreaterThan(3)
    expect(keyboard.missed).toEqual([])
    await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
    await expect(page.getByText('Tap a player to see their job.')).toHaveCount(0) // TRAK-513: no helper line
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`locked-line-up-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-288: after full time, the evaluation as one draft, read against the plan as it locked, saved and reloaded. Every
// field is reachable by keyboard, and nothing scrolls sideways. TRAK-374 (Imad, 5 Nov): Result (with "Did the plan
// work?") and Player evaluation, each player's job shown, "Did the job?", and a Draft badge in place of the alert.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`an evaluation at ${width} px: every step by keyboard, saved as a draft and reloaded`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map([
      ['m-past', { event_id: 'm-past', strength: 'similar', their_formation: '4-3-3', key_players: [], scouting: '', format: 11, formation: '4-4-2',
        goals: [{ title: 'Win it back in their half', looks_like: 'Press when their keeper plays short.' }, { title: 'Switch play early', looks_like: '' }],
        created_at: '2026-10-20T17:00:00Z', updated_at: '2026-10-20T17:40:00Z' }],
      ['line-up:m-past:sq-1', { event_id: 'm-past', squad_player_id: 'sq-1', role: 'starter', slot: 4, job: 'Stay tight to their winger.',
        note: '', context: ['out_of_position'], expectation: 'stretch' }],
      ['line-up:m-past:sq-4', { event_id: 'm-past', squad_player_id: 'sq-4', role: 'starter', slot: 2, job: 'Win the first header.',
        note: '', context: [], expectation: 'lead' }],
    ])
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-past?tab=evaluation', width, height, plans)
    // Result: 2–1, Zagorakis scored the first, Charisteas came on.
    await page.getByRole('button', { name: 'Increase Our score' }).click()
    await page.getByRole('button', { name: 'Increase Our score' }).click()
    await page.getByRole('button', { name: 'Increase Their score' }).click()
    await page.getByRole('combobox', { name: 'Scored by' }).first().click()
    await page.getByRole('option', { name: 'Theodoros Zagorakis' }).click()
    await page.getByRole('checkbox', { name: 'Angelos Charisteas' }).click()
    await page.getByRole('textbox', { name: 'How their goals came' }).fill('A corner at the back post.')
    await page.getByRole('group', { name: 'Win it back in their half' }).getByText('Worked').click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`evaluation-result-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    let keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.count).toBeGreaterThan(10)
    expect(keyboard.missed).toEqual([])

    // Player evaluation: every answer starts empty (TRAK-518); Zagorakis did part of his job, above what was expected.
    // TRAK-926: he's opened from the line-up's pitch; his job and expected level are plain text, with no badges.
    await page.getByRole('button', { name: 'Next: Player evaluation' }).click()
    const pitch = page.getByRole('group', { name: '4-4-2, the line-up at kick-off' })
    await pitch.getByRole('button', { name: 'Theodoros Zagorakis', exact: true }).click()
    const panel = page.getByRole('heading', { level: 3, name: /Theodoros Zagorakis/ }).locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]')
    await expect(panel.getByText('Stay tight to their winger.', { exact: true })).toBeVisible()
    await expect(panel.getByText('Expected level: Stretch', { exact: true })).toBeVisible()
    for (const radio of await panel.getByRole('radio').all()) await expect(radio).not.toBeChecked()
    await panel.getByRole('group', { name: 'Did the job?' }).getByText('Partly').click()
    await panel.getByRole('group', { name: 'Against expectation' }).getByText('Above').click()
    await panel.getByRole('textbox', { name: 'Note', exact: true }).fill('Brave all game.')
    await expect(pitch.getByRole('button', { name: 'Theodoros Zagorakis, done' })).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`evaluation-players-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.missed).toEqual([])

    await expect(page.getByText('Draft', { exact: true })).toHaveCount(0)  // TRAK-448: no badge at the bottom
    await saveDraft(page)
    await expect(page.getByText(/^Draft saved /)).toHaveCount(0)
    await expect(matchStatus(page).getByText('Evaluation draft')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`evaluation-saved-${width}.png`) })

    // A reload shows the draft.
    await page.reload()
    await expect(page.getByRole('spinbutton', { name: 'Our score' })).toHaveAttribute('aria-valuenow', '2')
    await expect(page.getByRole('checkbox', { name: 'Angelos Charisteas' })).toBeChecked()
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-289: publishing closes the loop. The coach publishes a complete draft from the Publish step, sees the closed
// loop with its History, and the player reads After the match on their event page. By keyboard, with no sideways scroll.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`publishing at ${width} px: the Publish step, the closed loop, and the player's After the match`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map([
      ['m-past', { event_id: 'm-past', strength: 'similar', their_formation: '4-3-3', key_players: [], scouting: '', format: 11, formation: '4-4-2',
        goals: [{ title: 'Win it back in their half', looks_like: '' }, { title: 'Switch play early', looks_like: '' }],
        created_at: '2026-10-20T17:00:00Z', updated_at: '2026-10-20T17:40:00Z' }],
      ['line-up:m-past:sq-1', { event_id: 'm-past', squad_player_id: 'sq-1', role: 'starter', slot: 4, job: 'Stay tight to their winger.',
        note: '', context: ['out_of_position'], expectation: 'stretch' }],
      ['line-up:m-past:sq-4', { event_id: 'm-past', squad_player_id: 'sq-4', role: 'starter', slot: 2, job: 'Win the first header.',
        note: '', context: [], expectation: 'usual' }],
      ['evaluation:m-past', { p_event_id: 'm-past', p_our_score: 2, p_their_score: 1, p_goals: [{ scorer: 'sq-1', assist: null }, { scorer: null, assist: null }],
        p_how_they_scored: 'A corner.', p_plan_worked: ['worked', 'partly'], saved_at: '2026-10-24T17:40:00Z',
        p_players: [{ id: 'sq-1', played: true, did_job: 'partly', against_expectation: 'above', note: 'Brave all game.' },
          { id: 'sq-4', played: true, did_job: 'yes', against_expectation: 'met' }] }],
    ])
    const coach = await open(page, context, '/coach/matches/m-past?tab=evaluation', width, height, plans)
    await page.getByRole('button', { name: 'Next: Player evaluation' }).click()
    await page.getByRole('button', { name: 'Next: Publish' }).last().click() // TRAK-926: the bottom bar's (the panel has one too once everyone is done)
    // TRAK-375 (Imad, 5 Nov): one Evaluation review card, with no preview or "Who sees what".
    const review = page.getByRole('region', { name: 'Evaluation review' })
    // TRAK-829: idp is on here, so who came on and who moved are listed too; nobody, in this match.
    await expect(review.getByRole('list', { name: 'The plan' }).getByRole('listitem')).toHaveCount(6)
    await expect(review.getByRole('listitem').filter({ hasText: /^Came on/ })).toHaveText('Came onNobody')
    await expect(review.getByRole('listitem').filter({ hasText: /^Moved/ })).toHaveText('MovedNobody')
    await expect(review.getByText('Won 2–1, 1 goal without a scorer', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Preview' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Who sees what' })).toHaveCount(0)
    // This match was made before New event asked the competition (Imad, 29 Oct): the Publish step asks it.
    await expect(page.getByText('Select the competition first.')).toBeVisible()
    await page.getByRole('group', { name: 'Competition' }).getByText('League').click()
    await expect(review.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`publish-step-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])')
    expect(keyboard.missed).toEqual([])

    await review.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(page.getByText('Published to 2 players and their families. The loop is closed.')).toBeVisible()
    await expect(page.getByRole('region', { name: 'History' }).getByText('Evaluation published. The loop is closed.')).toBeVisible()
    await expect(matchStatus(page).getByText('Published')).toBeVisible()
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`published-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(coach.unexpected).toEqual([])
    expect(coach.errors).toEqual([])

    // Theodoros reads After the match on his event page.
    const player = await page.context().browser()!.newContext({ timezoneId: 'Asia/Dubai' })
    const phone = await player.newPage()
    const kid = await open(phone, player, '/player/event/m-past', width, height, plans, PLAYER)
    const after = phone.getByRole('region', { name: 'After the match' })
    await expect(after.getByText('You did part of your job')).toBeVisible()
    await expect(after.getByText('From Coach Fernando Santos, just for you')).toBeVisible()
    await phone.waitForTimeout(500)
    await phone.screenshot({ path: testInfo.outputPath(`player-after-the-game-${width}.png`), fullPage: true })
    expect(await sideways(phone)).toBeLessThanOrEqual(0)
    expect(kid.unexpected).toEqual([])
    expect(kid.errors).toEqual([])
    await player.close()
  })
}

// TRAK-829 (IDP 19/27, v7 "Where they played"): with idp on, Who played says where each player played. Zagorakis started
// at the back (slot 4 of a 4-4-2), locked; Charisteas came on from the bench as a midfielder (his profile), the coach
// makes it attacker, then he moved back to midfield. Saved, reloaded, and listed on the Publish step.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`where they played at ${width} px: a locked starter, the bench player's line and moves, saved and listed`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map([
      ['m-past', { event_id: 'm-past', strength: 'similar', their_formation: '4-3-3', key_players: [], scouting: '', format: 11, formation: '4-4-2',
        goals: [{ title: 'Win it back in their half', looks_like: '' }], created_at: '2026-10-20T17:00:00Z', updated_at: '2026-10-20T17:40:00Z' }],
      ['line-up:m-past:sq-1', { event_id: 'm-past', squad_player_id: 'sq-1', role: 'starter', slot: 4, job: 'Stay tight to their winger.',
        note: '', context: [], expectation: 'usual' }],
    ])
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-past?tab=evaluation', width, height, plans)
    const played = page.getByRole('region', { name: 'Who played' })
    const starter = played.getByRole('button', { name: 'Where Theodoros played' })
    await expect(starter).toHaveText('DEF')
    await starter.click()
    const locked = page.getByRole('dialog', { name: 'Where Theodoros played' })
    await expect(locked.getByText('Line-up', { exact: true })).toBeVisible()
    await expect(locked.getByRole('group', { name: 'Came on as' })).toHaveCount(0)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`where-starter-${width}.png`) })
    await page.keyboard.press('Escape')
    await expect(locked).toHaveCount(0)

    await played.getByRole('checkbox', { name: 'Angelos Charisteas' }).click()
    const bench = played.getByRole('button', { name: 'Where Angelos played' })
    await expect(bench).toHaveText('MID')
    await bench.click()
    const sheet = page.getByRole('dialog', { name: 'Where Angelos played' })
    await sheet.getByRole('group', { name: 'Came on as' }).getByText('Attacker').click()
    await sheet.getByRole('group', { name: 'Then moved to' }).getByRole('button', { name: 'Midfielder' }).click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`where-bench-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await sheet.getByRole('button', { name: 'Done' }).click()
    await expect(bench).toHaveText('ATT → MID')
    await page.getByRole('group', { name: 'Win it back in their half' }).getByText('Worked').click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`where-who-played-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.missed).toEqual([])

    await saveDraft(page)
    const draft = plans.get('evaluation:m-past') as { p_players: { id: string }[] }
    expect(draft.p_players.find(p => p.id === 'sq-2')).toMatchObject({ played: true, line: 'Attacker', moved_to: ['Midfielder'] })
    await page.reload()
    await expect(page.getByRole('region', { name: 'Who played' }).getByRole('button', { name: 'Where Angelos played' })).toHaveText('ATT → MID')

    await page.getByRole('button', { name: 'Next: Player evaluation' }).click()
    await page.getByRole('button', { name: 'Next: Publish' }).last().click()
    const review = page.getByRole('region', { name: 'Evaluation review' })
    await expect(review.getByRole('listitem').filter({ hasText: /^Came on/ })).toHaveText('Came onCharisteas (ATT)')
    await expect(review.getByRole('listitem').filter({ hasText: /^Moved/ })).toHaveText('MovedCharisteas (ATT → MID)')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`where-publish-${width}.png`), fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-844 (coach fixes 5/6): a match with no game plan has no line-up, so Who played asks who started. The coach picks
// 5 a side, marks five starters in their sheets, and Started is then off for the sixth, saying why. Saved, reloaded,
// and listed on the Publish step apart from who came on.
for (const [width, height] of [[390, 844], [1440, 900], [2560, 1440]] as const) {
  test(`who started with no line-up at ${width} px: the size, the count and Started off at the limit`, async ({ page, context }, testInfo) => {
    const plans: Plans = new Map()
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-past?tab=evaluation', width, height, plans)
    const played = page.getByRole('region', { name: 'Who played' })
    const size = played.getByRole('combobox', { name: 'Match size' })
    await expect(size).toContainText('11 a side')
    await expect(played.getByText('Started 0 of 11')).toBeVisible()
    await size.click()
    await page.getByRole('option', { name: '5 a side' }).click()
    await expect(played.getByText('Started 0 of 5')).toBeVisible()

    const five = [['Theodoros Zagorakis', 'Theodoros'], ['Angelos Charisteas', 'Angelos'], ['Traianos Dellas', 'Traianos'],
      ['Giourkas Seitaridis', 'Giourkas'], ['Michalis Kapsis', 'Michalis']]
    for (const [name, first] of five) {
      await played.getByRole('checkbox', { name }).click()
      await played.getByRole('button', { name: `Where ${first} played` }).click()
      const sheet = page.getByRole('dialog', { name: `Where ${first} played` })
      await sheet.getByRole('group', { name: 'Started or came on' }).getByText('Started', { exact: true }).click()
      await expect(sheet.getByRole('group', { name: 'Started as' })).toBeVisible()
      if (first === 'Theodoros') {
        await page.waitForTimeout(500)
        await page.screenshot({ path: testInfo.outputPath(`started-sheet-${width}.png`) })
      }
      await sheet.getByRole('button', { name: 'Done' }).click()
      await expect(sheet).toHaveCount(0)
    }
    await expect(played.getByText('Started 5 of 5: the side is full')).toBeVisible()
    await expect(played.getByRole('group', { name: 'Started' }).getByRole('checkbox')).toHaveCount(5)

    await played.getByRole('checkbox', { name: 'Takis Fyssas' }).click()
    await played.getByRole('button', { name: 'Where Takis played' }).click()
    const full = page.getByRole('dialog', { name: 'Where Takis played' })
    await expect(full.getByRole('radio', { name: /^Started/ })).toBeDisabled()
    await expect(full.getByText('Started 5 of 5: the side is full')).toBeVisible()
    await expect(full.getByRole('group', { name: 'Came on as' })).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`started-full-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.keyboard.press('Escape')
    await expect(full).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`started-who-played-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '[role="tabpanel"]:not([hidden])', true)
    expect(keyboard.missed).toEqual([])

    await saveDraft(page)
    const draft = plans.get('evaluation:m-past') as { p_size: number; p_players: { id: string; started?: boolean }[] }
    expect(draft.p_size).toBe(5)
    expect(draft.p_players.filter(p => p.started).map(p => p.id)).toEqual(['sq-1', 'sq-2', 'sq-4', 'sq-5', 'sq-6'])
    expect(draft.p_players.find(p => p.id === 'sq-7')).toMatchObject({ played: true, line: 'Midfielder' })
    await page.reload()
    const again = page.getByRole('region', { name: 'Who played' })
    await expect(again.getByText('Started 5 of 5: the side is full')).toBeVisible()
    await expect(again.getByRole('combobox', { name: 'Match size' })).toContainText('5 a side')

    await page.getByRole('button', { name: 'Next: Player evaluation' }).click()
    await page.getByRole('button', { name: 'Next: Publish' }).last().click()
    const review = page.getByRole('region', { name: 'Evaluation review' })
    await expect(review.getByRole('listitem').filter({ hasText: /^Started/ }))
      .toHaveText('StartedZagorakis (MID), Charisteas (MID), Dellas (MID), Seitaridis (MID), Kapsis (MID)')
    await expect(review.getByRole('listitem').filter({ hasText: /^Came on/ })).toHaveText('Came onFyssas (MID)')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`started-publish-${width}.png`), fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// Match header (Imad, 6 Nov, Concept A): Arc's Page header over the three tabs, with each match's own details. Two
// matches, one before kick-off (Evaluation after the match) and one after full time (Evaluation open). The tabs switch
// by pointer and keyboard; scrolled, the title and details go under a pinned compact row and the tabs, in the window's
// one scroll, and the compact title goes back to the top.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`the match header at ${width} px: two matches, the tabs, scrolling to compact and back`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next', width, height)
    const header = page.getByRole('region', { name: 'vs Parkview Athletic U16' })
    await expect(header.getByRole('heading', { level: 1, name: 'vs Parkview Athletic U16' })).toBeVisible()
    // Imad, 6 Nov: the kick-off apart from the day, and the age group with no count.
    // TRAK-975: on a laptop the title is in the top row and the details under it, so they are found by what they say.
    const details = header.locator('xpath=.//div[*[starts-with(normalize-space(.), "Kick-off")]]').locator(':scope > *')
    await expect(details).toHaveText([/^\w{3} \d{1,2} \w{3}$/, /^Kick-off 11:00/, 'Rehearsal Park, Home', 'U16'])
    const tabs = page.getByRole('tablist', { name: 'This match' })
    await expect(tabs.getByRole('tab', { name: 'Evaluation', exact: true })).toBeVisible()
    await expect(tabs.getByRole('tab', { name: /^Game plan \d to do$/ })).toBeVisible()
    // TRAK-852: the tabs' pill fills the page's column, edge to edge. It sat at the left, as wide as its words.
    const [pill, column] = [(await tabs.boundingBox())!, (await header.boundingBox())!]
    expect(Math.abs(pill.x - column.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(pill.width - column.width)).toBeLessThanOrEqual(1)
    await expect(page.getByRole('button', { name: 'Review game plan' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'More actions', exact: true })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`header-logistics-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '.trak-wide')
    expect(keyboard.missed).toEqual([])

    // The keyboard moves along the tabs; Evaluation says when it opens.
    await tabs.getByRole('tab', { name: /^Logistics/ }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(tabs.getByRole('tab', { name: /^Game plan/ })).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('heading', { name: /^Opens at full time, \d\d:\d\d$/ })).toBeVisible()

    // Review game plan opens Review & share; scrolled, the header is compact and the tabs stay usable.
    await expect(page.getByRole('button', { name: 'Review game plan' })).toHaveCSS('background-color', 'rgb(255, 107, 53)')
    await page.getByRole('button', { name: 'Review game plan' }).click()
    await expect(page.getByRole('region', { name: 'Game plan review' })).toBeVisible()
    // TRAK-862 (Pen): on Review & share the step's own Share plan is the main button; the header has no second one.
    await expect(page.getByRole('button', { name: 'Share plan', exact: true })).toBeVisible()
    // The "…" menu: Schedule share, and on a phone Save draft, folded in from the top row.
    // Folded, the top row's Save draft is inert: out of reach of the pointer, the keyboard and screen readers.
    expect(await page.getByRole('button', { name: 'Save draft' }).evaluate(el => !!el.closest('[inert]'))).toBe(width < 560)
    await page.getByRole('button', { name: 'More actions', exact: true }).click()
    const menu = page.getByRole('menu')
    await expect(menu.getByRole('menuitem', { name: 'Schedule share' })).toBeVisible()
    await expect(menu.getByRole('menuitem', { name: 'Save draft' })).toHaveCount(width < 560 ? 1 : 0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`header-menu-${width}.png`) })
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    const more = page.getByRole('button', { name: 'More actions', exact: true })
    const moreAtTop = (await more.boundingBox())!
    await page.mouse.wheel(0, 700)
    const compact = page.getByRole('button', { name: 'vs Parkview Athletic U16, back to top' })
    // TRAK-975: as Arc's Page header on every screen: the top row pins with the compact title in it, the buttons don't
    // move, and the tabs pin under the row at the column's width.
    await expect(compact).toBeVisible()
    await expect(tabs).toBeInViewport()
    await page.waitForTimeout(500)
    const moreScrolled = (await more.boundingBox())!
    expect(Math.abs(moreScrolled.x - moreAtTop.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(moreScrolled.y - moreAtTop.y)).toBeLessThanOrEqual(1)
    expect(Math.abs((await tabs.boundingBox())!.width - column.width)).toBeLessThanOrEqual(1)
    // The page title is gone: scrolled away on a phone; on a laptop it stays in the pinned row, faded out.
    if (width >= 1024) await expect(header.getByRole('heading', { level: 1 }).locator('xpath=..')).toHaveCSS('opacity', '0')
    else await expect(header.getByRole('heading', { level: 1 })).not.toBeInViewport()
    // One scroll, the window's: nothing in the page scrolls on its own.
    const scrollers = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter(el => {
      const overflow = getComputedStyle(el).overflowY
      return (overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight + 1 && el.offsetParent !== null
    }).map(el => el.className))
    expect(scrollers).toEqual([])
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`header-compact-${width}.png`) })

    // A tab while compact keeps the compact row and shows the top of the new tab.
    await tabs.getByRole('tab', { name: /^Logistics/ }).click()
    await expect(compact).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit Match', exact: true })).toBeInViewport()
    const pinnedTabs = (await tabs.boundingBox())!
    expect((await page.getByRole('button', { name: 'Edit Match', exact: true }).boundingBox())!.y).toBeGreaterThan(pinnedTabs.y + pinnedTabs.height)
    // The compact title goes back to the top.
    await compact.click()
    await expect(header.getByRole('heading', { level: 1 })).toBeInViewport()
    await expect(header.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(compact).toHaveCount(0)

    // Another match: its own header, and after full time its Evaluation is open.
    await page.goto('/coach/matches/m-past')
    const past = page.getByRole('region', { name: 'vs Lakeside FC U16' })
    await expect(past.getByRole('heading', { level: 1, name: 'vs Lakeside FC U16' })).toBeVisible()
    await expect(matchStatus(page).getByText('Full time')).toBeVisible()
    await expect(tabs.getByRole('tab', { name: 'Evaluation', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Review evaluation' }).click()
    await expect(page.getByRole('region', { name: 'Evaluation review' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Review & publish' })).toHaveCount(0)
    await tabs.getByRole('tab', { name: /^Evaluation/ }).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(tabs.getByRole('tab', { name: /^Game plan/ })).toHaveAttribute('aria-selected', 'true')
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`header-past-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-852: Greek words run longer. On a phone each answer of the three-way switch keeps its word inside its own box.
test("a game's plan in Greek on a phone: every answer of the switch fits its box", async ({ page, context }) => {
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await open(page, context, '/coach/matches/m-next?tab=plan', 390, 844)
  const answers = page.getByRole('group', { name: /^Πόσο/ }).getByRole('button')
  await expect(answers).toHaveCount(3)
  const spare = await answers.evaluateAll(buttons => buttons.map(button => {
    const words = document.createRange()
    words.selectNodeContents(button)
    const w = words.getBoundingClientRect(), box = button.getBoundingClientRect()
    return Math.min(w.left - box.left, box.right - w.right)
  }))
  for (const px of spare) expect(px).toBeGreaterThanOrEqual(6)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})

// TRAK-852 (fault F8): a long season objective's chip was wider than its card on a phone, and the page scrolled
// sideways. The chip wraps.
test("a game's plan on a phone: a long season objective's chip stays inside its card", async ({ page, context }) => {
  await open(page, context, '/coach/matches/m-next?tab=plan', 390, 844, new Map([['season', {}]]))
  const chip = page.getByRole('button', { name: LONG_OBJECTIVE })
  await expect(chip).toBeVisible()
  const box = (await chip.boundingBox())!, card = (await page.getByRole('region', { name: 'Instructions' }).boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width - 16)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})

// TRAK-878 (Coach mockup 7/13, Imad 17 Dec): the match page. On a laptop Save draft and Review & share sit at the end of
// the title row (the pinned top row since TRAK-975); on a phone (4a-13) Review & share is Arc's Split button with Save draft under it, and no "…". Tactics
// and Logistics are one column (N1). The line-up is the pitch beside the picked player's card, which starts on the
// goalkeeper (4c); a job is picked from ready-made jobs for the place, or Custom, the coach's own words; Expectation
// is one switch (4b).
for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-878: the match page at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const phone = width < 560, shot = (name: string) => testInfo.outputPath(`878-${name}-${width}-${language}.png`)
    const w = language === 'el'
      ? { save: 'Αποθήκευση πρόχειρου', review: 'Έλεγχος & αποστολή', more: 'Περισσότερες ενέργειες', next: 'Επόμενο: Ενδεκάδα & ρόλοι',
          lineUp: 'Ενδεκάδα', shape: 'Μορφή και διάταξη', instructions: 'Οδηγίες', scouting: 'Σκάουτινγκ', keeper: 'Τερματοφύλακας, θέση 1',
          who: 'Ποιος παίζει εδώ;', job: 'Ρόλος', custom: 'Άλλο', own: 'Ρόλος με δικά σας λόγια',
          ready: 'Βγες μπροστά μόλις χάσουμε την μπάλα', expectation: 'Προσδοκία', lead: 'Ηγέτης' }
      : { save: 'Save draft', review: 'Review & share', more: 'More actions', next: 'Next: Line-up & jobs',
          lineUp: 'Line-up', shape: 'Format and shape', instructions: 'Instructions', scouting: 'Scouting', keeper: 'Goalkeeper, slot 1',
          who: 'Who plays here?', job: 'Job', custom: 'Custom', own: 'Job in your words',
          ready: 'Step in the moment we lose it', expectation: 'Expectation', lead: 'Lead' }
    const plans = DRAFT()
    const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', width, height, plans)
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toBeVisible()
    const review = page.getByRole('button', { name: w.review, exact: true })
    await expect(review).toBeVisible()
    if (phone) {
      await page.getByRole('button', { name: w.more, exact: true }).click()
      await expect(page.getByRole('menuitem', { name: w.save })).toBeVisible()
      await page.waitForTimeout(300)
      await page.screenshot({ path: shot('split') })
      await page.keyboard.press('Escape')
      // The Split button's own menu is the only one: no "…" beside it.
      await expect(page.getByRole('button', { name: w.more, exact: true })).toHaveCount(1)
    } else {
      // In the title row: the buttons' middle within the title's height.
      const [save, heading] = [(await page.getByRole('button', { name: w.save }).boundingBox())!, (await title.boundingBox())!]
      expect(Math.abs(save.y + save.height / 2 - (heading.y + heading.height / 2))).toBeLessThan(heading.height / 2)
    }

    // Tactics & analysis, one column: the instructions, then the other cards under them, as wide.
    const [instructions, scouting] = [(await page.getByRole('region', { name: w.instructions }).boundingBox())!, (await page.getByRole('region', { name: w.scouting }).boundingBox())!]
    expect(Math.abs(instructions.x - scouting.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(instructions.width - scouting.width)).toBeLessThanOrEqual(1)
    expect(scouting.y).toBeGreaterThan(instructions.y + instructions.height)
    await page.waitForTimeout(400)
    await page.screenshot({ path: shot('tactics'), fullPage: true })

    // Line-up & jobs.
    await page.getByRole('button', { name: w.next }).click()
    const lineUp = page.getByRole('region', { name: w.lineUp })
    await expect(lineUp.getByRole('combobox', { name: w.shape })).toBeVisible()
    if (!phone) {
      const card = page.getByRole('complementary', { name: w.keeper })
      await expect(card.getByRole('combobox', { name: w.who })).toBeVisible()
      const [pitch, beside] = [(await lineUp.boundingBox())!, (await card.boundingBox())!]
      expect(beside.x).toBeGreaterThan(pitch.x + pitch.width)
      expect(Math.abs(beside.y - pitch.y)).toBeLessThanOrEqual(1)
      await page.waitForTimeout(400)
      await page.screenshot({ path: shot('line-up-keeper'), fullPage: true })
    }
    // Theodoros, slot 4 (a defender's place): his saved job is his coach's own words, so it reads Custom.
    await page.getByRole('button', { name: new RegExp(`^Theodoros Zagorakis, ${language === 'el' ? 'θέση' : 'slot'} 4`) }).click()
    if (phone) await page.getByRole('button', { name: language === 'el' ? 'Ανάπτυξη παραθύρου' : 'Expand sheet' }).click()
    const job = page.getByRole('combobox', { name: w.job, exact: true })
    await expect(job).toContainText(w.custom)
    await expect(page.getByRole('textbox', { name: w.own })).toHaveValue('Stay tight to their winger.')
    await job.click()
    await page.getByRole('option', { name: w.ready, exact: true }).click()
    await expect(job).toContainText(w.ready)
    await expect(page.getByRole('textbox', { name: w.own })).toHaveCount(0)
    await job.click()
    await page.getByRole('option', { name: w.custom, exact: true }).click()
    await expect(page.getByRole('textbox', { name: w.own })).toHaveValue('')
    await page.getByRole('textbox', { name: w.own }).fill('Mark their 7 and talk to Dellas.')
    const lead = page.getByRole('group', { name: w.expectation, exact: true }).getByRole('button', { name: w.lead })
    await lead.click()
    await expect(lead).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(400)
    await page.screenshot({ path: shot('line-up-job'), fullPage: !phone })
    if (phone) {
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: w.more, exact: true }).click()
      await page.getByRole('menuitem', { name: w.save }).click()
    } else await page.getByRole('button', { name: w.save }).click()
    await expect.poll(() => plans.get('line-up:m-next:sq-1')).toMatchObject({ slot: 4, job: 'Mark their 7 and talk to Dellas.', expectation: 'lead' })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Logistics: the match, then kit and message under it.
    await page.getByRole('tab').first().click()
    const cards = page.locator('[role="tabpanel"]:not([hidden]) dl')
    if (!phone) {
      await expect(cards).toHaveCount(2)
      const [first, second] = [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!]
      expect(Math.abs(first.x - second.x)).toBeLessThanOrEqual(1)
      expect(second.y).toBeGreaterThan(first.y + first.height)
    }
    await page.waitForTimeout(400)
    await page.screenshot({ path: shot('logistics'), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-975 (Imad, 22 Dec, Arc's Page header): on a laptop the title row is the pinned top row, so Save draft and Review &
// share never move and a coach far down the line-up can still save. Scrolled, the title gives way to the compact title,
// and the tabs keep the column's width under the row. One of each button at any time.
test('TRAK-975: on a laptop the header buttons stay put in the pinned title row as the page scrolls', async ({ page, context }, testInfo) => {
  const plans = DRAFT()
  const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan', 1440, 900, plans)
  const title = page.getByRole('heading', { level: 1 })
  const tabs = page.getByRole('tablist', { name: 'This match' })
  const save = page.getByRole('button', { name: 'Save draft' })
  const review = page.getByRole('button', { name: 'Review & share', exact: true })
  const more = page.getByRole('button', { name: 'More actions', exact: true })
  const compact = page.getByRole('button', { name: 'vs Parkview Athletic U16, back to top' })
  const middle = (box: { y: number; height: number }) => box.y + box.height / 2
  const boxes = () => Promise.all([save, review, more].map(async el => (await el.boundingBox())!))
  await expect(review).toBeVisible()
  await page.waitForTimeout(500)
  const header = (await page.getByRole('region', { name: 'vs Parkview Athletic U16' }).boundingBox())!
  const atTop = await boxes()
  expect(Math.abs(middle(atTop[0]) - middle((await title.boundingBox())!))).toBeLessThan(20)
  // The "…" (Schedule share) last, at the column's edge.
  expect(Math.abs(atTop[2].x + atTop[2].width - (header.x + header.width))).toBeLessThanOrEqual(1)

  await page.getByRole('button', { name: 'Next: Line-up & jobs' }).click()
  await page.getByRole('button', { name: /^Theodoros Zagorakis, slot 4/ }).click()
  await page.getByRole('textbox', { name: 'Job in your words' }).fill('Mark their 7.')
  await page.mouse.wheel(0, 900)
  // The title stays in the pinned row, faded out, and the compact title takes its place.
  await expect(compact).toBeVisible()
  await expect(title.locator('xpath=..')).toHaveCSS('opacity', '0')
  await page.waitForTimeout(500)
  // Where they were at the top; the compact title beside them, the tabs under them at the column's width.
  const scrolled = await boxes()
  scrolled.forEach((box, i) => {
    expect(Math.abs(box.x - atTop[i].x)).toBeLessThanOrEqual(1)
    expect(Math.abs(box.y - atTop[i].y)).toBeLessThanOrEqual(1)
  })
  expect(Math.abs(middle((await compact.boundingBox())!) - middle(scrolled[0]))).toBeLessThan(20)
  const pill = (await tabs.boundingBox())!
  expect(pill.y).toBeGreaterThanOrEqual(scrolled[0].y + scrolled[0].height)
  expect(Math.abs(pill.width - header.width)).toBeLessThanOrEqual(1)
  await page.screenshot({ path: testInfo.outputPath('975-scrolled-1440.png') })
  expect(await sideways(page)).toBeLessThanOrEqual(0)

  // Scrolled, the job saves from there.
  await save.click()
  await expect.poll(() => plans.get('line-up:m-next:sq-1')).toMatchObject({ slot: 4, job: 'Mark their 7.' })
  await expect(page.getByRole('button', { name: 'Saved' })).toBeInViewport()

  // Back at the top: the title again, one of each button, still in the same place.
  await compact.click()
  await expect(title.locator('xpath=..')).toHaveCSS('opacity', '1')
  await expect(title).toBeFocused()
  await expect(page.getByRole('button', { name: 'Saved' })).toHaveCount(1)
  await expect(review).toHaveCount(1)
  await expect(more).toHaveCount(1)
  await page.waitForTimeout(500)
  const [reviewBack, moreBack] = await Promise.all([review, more].map(async el => (await el.boundingBox())!))
  expect(Math.abs(reviewBack.y - atTop[1].y)).toBeLessThanOrEqual(1)
  expect(Math.abs(moreBack.x - atTop[2].x)).toBeLessThanOrEqual(1)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-878 (live, 18 Dec): the header folds when its buttons change, not only when the screen does. A shared plan opened
// on Review & share has only Save draft; back on Tactics, Review & share comes back, and on a phone it is the Split
// button with Save draft under it. It was both buttons side by side, with the trail squeezed to "Matc".
test('TRAK-878: a shared plan on a phone, from Review & share back to Tactics: the Split button, and the way back keeps Matches', async ({ page, context }, testInfo) => {
  const plans = DRAFT()
  plans.set('share:m-next', { event_id: 'm-next', shared_at: '2026-10-27T18:00:00Z', talked: true })
  const { unexpected, errors } = await open(page, context, '/coach/matches/m-next?tab=plan&step=share', 390, 844, plans)
  await expect(page.getByRole('region', { name: 'Game plan review' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save draft' })).toBeVisible()
  const more = page.getByRole('button', { name: 'More actions', exact: true })
  await expect(more).toHaveCount(0)
  await page.getByRole('button', { name: /^Tactics & analysis/ }).click()
  await expect(page.getByRole('button', { name: 'Review & share', exact: true })).toBeVisible()
  await expect(more).toBeVisible()
  expect(await page.getByRole('button', { name: 'Save draft' }).evaluate(el => !!el.closest('[inert]'))).toBe(true)
  await more.click()
  await expect(page.getByRole('menuitem', { name: 'Save draft' })).toBeVisible()
  await page.keyboard.press('Escape')
  // TRAK-982: the chevron with the page's name, whole beside the Split button.
  await expect(page.getByRole('link', { name: 'Matches', exact: true })).toBeVisible()
  await page.waitForTimeout(400)
  await page.screenshot({ path: testInfo.outputPath('shared-tactics-390.png') })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})
