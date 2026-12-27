import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-894 (B1, index TRAK-888): in a real browser on a phone (390 × 844) and a laptop (1440 × 900), with the player
// look on: a squad's and a one-player Play It Right homework wait on Home with Open and Done. Open shows the part and its
// five moments; they play one after another, the last ends on Done back at the homework, and the task is still open
// until the player presses Done (then Undo). Only that a moment was played is saved, never the call. Nothing scrolls
// sideways. Production build, synthetic intercepted backend. Test people are footballers.
const PLAYER = '97894000-0000-4000-8000-000000000001'
type Moment = { id: string; sec: string; wk: number; type: string; title: string; opts: string[] }
const MOMENTS = (JSON.parse(readFileSync('src/lib/library/play-it-right.json', 'utf8')) as { moments: Moment[] }).moments
const five = (part: string, from: number) =>
  MOMENTS.filter(m => m.sec === part && m.type === 'mcq').sort((a, b) => a.wk - b.wk).slice(from, from + 5)
const MATCH = five('match', 5)
const COMMIT = five('commit', 0)
const due = new Date(Date.now() + 3 * 86_400_000).toISOString()
const task = (id: string, title: string) => ({ task_id: id, title, source_type: 'play_it_right', source_id: `hw-${id}`, answer_kind: 'done',
  due_at: due, time_zone: 'UTC', answered: false, outdated: false, updated: false, coach_name: 'Otto Rehhagel', sent_at: '2026-12-18T09:00:00Z' })

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@pir894.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir894-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const tasks = [task('t-squad', 'Play It Right: Match day'), task('t-mine', 'Play It Right: Commitment')]
  const sent = { played: [] as unknown[], answers: [] as string[], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Rodri Hernández' }],
    '/rest/v1/squad_players': [{ id: 'sq-894', coach_user_id: 'coach-894', age_group: 'U16', status: 'active', shirt_number: 16, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (req.method() === 'POST') sent.bodies.push(req.postData() ?? '')
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/my_tasks') return json(tasks)
    if (path === '/rest/v1/rpc/respond_to_task' || path === '/rest/v1/rpc/undo_task_response') {
      const id = req.postDataJSON()?.p_task_id
      sent.answers.push(`${path.endsWith('respond_to_task') ? 'done' : 'undo'} ${id}`)
      tasks.forEach(row => { if (row.task_id === id) row.answered = path.endsWith('respond_to_task') })
      return json(null)
    }
    if (path === '/rest/v1/rpc/my_play_it_right_homework') {
      const id = req.postDataJSON()?.p_task_id
      return json(id === 't-squad' ? [{ part: 'match', moment_ids: MATCH.map(m => m.id) }] : [{ part: 'commit', moment_ids: COMMIT.map(m => m.id) }])
    }
    if (path === '/rest/v1/play_it_right_played') {
      if (req.method() === 'GET') return json([])
      sent.played.push(req.postDataJSON())
      return route.fulfill({ status: 201, body: '' })
    }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return sent
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${name}: Play It Right homework on Home, its five moments, Done the player's to press`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const sent = await backend(context, unexpected)
    await page.goto('/player/home')
    for (const title of ['Play It Right: Match day', 'Play It Right: Commitment']) {
      const card = page.locator('article').filter({ has: page.getByRole('link', { name: title }) })
      await expect(card).toContainText('Otto Rehhagel', { timeout: 15_000 })
      await expect(card).toContainText('homework')
      await expect(card.getByRole('button', { name: 'Open' })).toBeVisible()
      await expect(card.getByRole('button', { name: `Done: ${title}` })).toBeVisible()
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.locator('#home-from-coach').scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/trak894-home-${name}.png` })

    await page.locator('article').filter({ has: page.getByRole('link', { name: 'Play It Right: Match day' }) }).getByRole('button', { name: 'Open' }).click()
    await expect(page).toHaveURL(/\/player\/development\/play-it-right\/homework\/t-squad$/)
    await expect(page.getByRole('heading', { name: 'Match day', exact: true })).toBeVisible()
    const region = page.getByRole('region', { name: 'The five moments' })
    await expect(region.getByRole('link')).toHaveCount(5)
    for (const moment of MATCH) await expect(region.getByRole('link', { name: moment.title })).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak894-homework-${name}.png`, fullPage: true })

    await region.getByRole('link', { name: MATCH[0].title }).click()
    for (const [i, moment] of MATCH.entries()) {
      await expect(page.getByRole('heading', { name: moment.title })).toBeVisible()
      await page.getByRole('button', { name: moment.opts[1] }).click()
      await expect(page.getByText('What the coach saw')).toBeVisible()
      if (i === 0) {
        expect(await sideways(page)).toBeLessThanOrEqual(0)
        // What shows, not the full page (TRAK-1010): for a full-page picture of a page taller than the window, the browser
        // makes the window 1 × 1 for a moment. On a laptop the frame takes that for a phone and builds the page again,
        // and the call just made is gone: no Next moment, about 1 run in 4.
        await page.screenshot({ path: `test-results/trak894-moment-${name}.png` })
      }
      if (i < 4) await page.getByRole('button', { name: 'Next moment' }).click()
    }
    await expect(page.getByRole('button', { name: 'Next moment' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(page).toHaveURL(/\/homework\/t-squad$/)
    // Playing all five answered nothing: the task waits for the player's Done.
    expect(sent.answers).toEqual([])
    await expect(region.locator('.sr-only', { hasText: 'played' })).toHaveCount(5)
    await page.getByRole('button', { name: 'Done: Play It Right: Match day' }).click()
    await expect(page.getByRole('button', { name: 'Undo Done: Play It Right: Match day' })).toBeVisible()
    await page.screenshot({ path: `test-results/trak894-done-${name}.png`, fullPage: true })
    expect(sent.answers).toEqual(['done t-squad'])

    // Only that each moment was played: its id, never the call.
    expect(sent.played).toEqual(MATCH.map(m => ({ moment_id: m.id })))
    for (const moment of MATCH) for (const call of moment.opts) expect(sent.bodies.join('\n')).not.toContain(call)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
