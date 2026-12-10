import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-670 (coach–player; Tarek's mockup, 1 Dec; Kostas, 2 Dec): the coach sees who answered, in a real browser at
// 390 (phone) and 1280 (laptop). Tasks (TRAK-793: was Sent tasks) and Announcements are rows in the coach's menu: behind the initials on a
// phone, on the left on a laptop. Each list opens to names, newest first, with the day, and no count; Announcements from
// the menu opens at what was posted. Nothing scrolls sideways. Production build, synthetic intercepted backend.
const ids = { coach: '97670000-0000-4000-8000-000000000001', player: '97670000-0000-4000-8000-000000000002', parent: '97670000-0000-4000-8000-000000000003' }
const children: { user_id: string; full_name: string }[] = []
type Role = keyof typeof ids
const players = ['Paolo Maldini', 'Alexander Isak', 'Andrea Pirlo'].map((name, i) => ({
  id: `sq-${i + 1}`, coach_user_id: ids.coach, player_name: name, position: 'Defender', age_group: 'U18', shirt_number: i + 1,
  status: 'active', linked_player_id: `sq-${i + 1}-user`, created_at: '2026-10-01T08:00:00Z',
}))
const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()
const sent = [
  { task_id: 'task-1', squad: 'U18', squad_player_id: null, player_name: null, answer_kind: 'got_it', title: 'Bring your boots for the team photo', due_at: at(3), sent_at: at(-1), time_zone: 'Asia/Dubai' },
  { task_id: 'task-2', squad: 'U18', squad_player_id: 'sq-1', player_name: 'Paolo Maldini', answer_kind: 'ready_for_review', title: "Watch the clip of Saturday's press", due_at: at(5), sent_at: at(-2), time_zone: 'Asia/Dubai' },
]
const posted = [
  { id: 'note-1', squad: 'U18', body: "Thursday's training moves to the main pitch. Bring both kits.", link: null, got_it_by: at(2).slice(0, 10), published_at: at(-1), withdrawn_at: null },
  { id: 'note-2', squad: 'U18', body: 'Well played on Saturday. Monday\u2019s recovery session is optional.', link: null, got_it_by: null, published_at: at(-4), withdrawn_at: null },
]
const answers: Record<string, unknown[]> = {
  'task-1': [{ squad_player_id: 'sq-2', player_name: 'Alexander Isak', answer_kind: 'got_it', answered_at: at(-0.1), time_zone: 'Asia/Dubai' },
    { squad_player_id: 'sq-1', player_name: 'Paolo Maldini', answer_kind: 'got_it', answered_at: at(-1), time_zone: 'Asia/Dubai' }],
  'note-1': [{ squad_player_id: 'sq-3', player_name: 'Andrea Pirlo', answer_kind: 'got_it', answered_at: at(-0.5), time_zone: 'Asia/Dubai' }],
}

async function backend(context: BrowserContext, role: Role, unexpected: string[], features: string[] = ['events']) {
  const id = ids[role]
  const user = { id, email: `${role}@wide199.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-wide199-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles' && role === 'parent' && !url.searchParams.get('user_id')?.includes(id)) return json(children)
    if (path === '/rest/v1/player_parent_links' && role === 'parent') return json(children.map(child => ({ player_user_id: child.user_id })))
    if (path === '/rest/v1/profiles') return json([{ user_id: id, id, role, full_name: role === 'coach' ? 'Alex Ferguson' : role === 'parent' ? 'Eleni Seitaridi' : 'Synthetic Player' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: ids.coach, organization_id: 'org-199', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/squad_players' && role === 'coach') {
      const one = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(one ? players.filter(p => p.id === one) : players)
    }
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    // Events on; Games (TRAK-283) and Training (TRAK-294) off, as for every academy until they are switched on, unless a
    // test switches them on.
    if (path === '/rest/v1/rpc/feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    // TRAK-441: a player's or parent's switch (family_look) is read through family_feature_on.
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path.startsWith('/rest/v1/rpc/coach_squad_player_consent_required')) return json(false)
    // TRAK-312: the whole roster in one check; the ids still waiting.
    if (path.startsWith('/rest/v1/rpc/coach_squad_players_consent_pending')) return json([])
    // TRAK-250: the Squad tabs' reads. Two latest bands for three children, so Snapshot has columns to show.
    if (path === '/rest/v1/coach_assessments') return json(role === 'coach' ? [
      { squad_player_id: 'sq-1', coach_rating: 9, created_at: '2026-10-10T10:00:00Z', work_rate: 4, technical: 4, physical: 4, coachability: 4, attitude: 4, tactical: 4 },
      { squad_player_id: 'sq-2', coach_rating: 7, created_at: '2026-10-10T10:00:00Z', work_rate: 3, technical: 3, physical: 3, coachability: 3, attitude: 3, tactical: 3 },
      { squad_player_id: 'sq-3', coach_rating: 5, created_at: '2026-10-10T10:00:00Z', work_rate: 2, technical: 3, physical: 2, coachability: 3, attitude: 2, tactical: 3 },
    ] : [])
    if (['/rest/v1/coach_sessions', '/rest/v1/session_attendance', '/rest/v1/rpc/coach_squad_season', '/rest/v1/coach_calendar_events',
      '/rest/v1/event_confirmations', '/rest/v1/event_absences'].includes(path)) return json([])
    // TRAK-441: a family's week has today's match, so the picker's footer shows Details (and a parent's red Can't make it).
    if (path === '/rest/v1/rpc/child_events') return json([{ id: 'ev-199', event_type: 'match', title: 'League', opponent: 'Rivals FC',
      event_date: new Date().toLocaleDateString('en-CA'), start_time: '23:30:00', status: 'scheduled', sequence: 0, updated_at: '2026-11-01T00:00:00Z' }])
    // TRAK-670: what the coach sent and posted, and who answered.
    if (path === '/rest/v1/rpc/coach_tasks') return json(sent)
    if (path === '/rest/v1/rpc/coach_announcements') return json(posted)
    if (path === '/rest/v1/rpc/task_answers') return json(answers[req.postDataJSON()?.p_about] ?? [])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const ON = ['events', 'games', 'training', 'tasks', 'announcements']

async function open(page: Page, context: BrowserContext, width: number, height: number) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, 'coach', unexpected, ON)
  await page.goto('/coach/home')
  return { unexpected, errors }
}

/** The menu row: on a phone, behind the coach's initials; on a laptop, on the left. */
async function fromMenu(page: Page, wide: boolean, name: string) {
  if (!wide) await page.getByRole('button', { name: 'Open menu' }).first().click()
  const scope = wide ? page.locator('nav').first() : page.getByRole('dialog')
  await scope.getByRole('button', { name, exact: true }).click()
}

for (const [width, height, label] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  const wide = width >= 1024
  test(`Tasks from the menu has the New task form and lists who answered, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height)
    await fromMenu(page, wide, 'Tasks')
    await expect(page).toHaveURL(/\/coach\/tasks$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible()
    // TRAK-793: the New task form on top, what was sent under Sent.
    await expect(page.getByRole('region', { name: 'New task' }).getByRole('button', { name: 'Send' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Sent' })).toBeVisible()
    const card = page.getByRole('article').filter({ hasText: 'Bring your boots for the team photo' })
    await expect(card.locator('p').first()).toHaveText(/^Whole squad · Got it · due /)
    await expect(page.getByRole('article').nth(1).locator('p').first()).toHaveText(/^Paolo Maldini · Ready for review · due /)
    const fold = card.getByRole('button', { name: /^Who answered: Bring your boots/ })
    await expect(fold).toHaveAttribute('aria-expanded', 'false')
    await fold.click()
    await expect(fold).toHaveAttribute('aria-expanded', 'true')
    await expect(card.getByRole('listitem')).toHaveText([/Alexander Isak\s*Got it · /, /Paolo Maldini\s*Got it · /])
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`Announcements from the menu opens at what was posted, with who answered, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height)
    await fromMenu(page, wide, 'Announcements')
    await expect(page).toHaveURL(/\/coach\/announcements$/)
    await expect(page.getByRole('heading', { name: 'Posted' })).toBeInViewport()
    const card = page.getByRole('article').filter({ hasText: "Thursday's training moves to the main pitch" })
    await card.getByRole('button', { name: /^Who answered/ }).click()
    await expect(card.getByRole('listitem')).toHaveText([/Andrea Pirlo\s*Got it · /])
    // The announcement that asked for nothing has no list.
    await expect(page.getByRole('article').filter({ hasText: 'Well played on Saturday' }).getByRole('button', { name: /^Who answered/ })).toHaveCount(0)
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
