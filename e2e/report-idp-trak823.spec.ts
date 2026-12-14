import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-823 (IDP 13/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the idp switch on: the report opens on Your progress, a chart of eight report days that fits the
// phone; then the objectives with the coach's word beside the player's, and the next period's objectives with their
// dates. On a laptop, the page and the Full report show the same, with no Then and now. Nothing scrolls sideways.
// Production build, synthetic intercepted backend. Test people are footballers.
const PLAYER = '97823000-0000-4000-8000-000000000001'
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const DAYS = [-130, -102, -74, -46, -18, 10, 38, 66].map(iso)
const four = (day: string, v: number) => ({ id: `a-${day}`, day, technical: v, tactical: v, physical: v - 2, attitude: v + 1,
  work_rate: null, coachability: null, scale: 'bands' })
const REPORT = {
  evaluation_id: 'ev-823', sent_at: `${DAYS[4]}T18:00:00Z`, note: 'Brave on the ball all month.',
  report: {
    squad_player_id: 'sq-823', player_name: 'Pedri González', squad: 'U16', season_starts_on: iso(-150), period_from: iso(-45),
    report_day: DAYS[4], last_report_day: DAYS[3], before_season: null, matches: [], trainings: { attended: 6, total: 8 },
    assessments: DAYS.slice(0, 5).map((d, i) => four(d, 4 + i)),
    objectives: [
      { id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track', source: 'own', player_word: 'some_progress' },
      { id: 'po-2', title: 'Play forward on the half-turn', at_last_report: null, now: 'not_yet', source: 'player', player_word: 'not_yet' },
    ],
    scale: 'bands', report_days: DAYS, next_period: { from: iso(-17), to: DAYS[5] },
    next_objectives: [{ id: 'po-1', title: 'Scan before you receive', source: 'own' }, { id: 'po-3', title: 'Win the first header', source: 'player' }],
  },
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@idp823.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-idp823-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-823', coach_user_id: 'coach-823', age_group: 'U16', status: 'active', shirt_number: 8, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': [REPORT],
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
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json(url.search.includes('coach-823') ? [{ user_id: 'coach-823', full_name: 'Xabi Alonso' }]
      : [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Pedri González' }])
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'player_look', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test.describe('TRAK-823: the report screens with idp', () => {
  test('phone: the story opens on progress, eight report days fit; the objectives, the coach, the next period', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const unexpected: string[] = []
    await backend(context, unexpected)
    const page = await context.newPage()
    await page.goto('/player/development/reports/ev-823')
    const story = page.getByRole('dialog')
    await expect(story.getByRole('heading', { name: 'Your progress' })).toBeVisible()
    const chart = story.getByRole('table', { name: 'Progress on each report day' })
    await expect(chart).toBeVisible()
    await expect(chart.getByRole('columnheader')).toHaveCount(8)
    // No month runs into the next.
    expect(await chart.getByRole('columnheader').evaluateAll(hs => hs.filter(h => h.scrollWidth > h.clientWidth).map(h => h.textContent))).toEqual([])
    const box = await chart.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    // Every dot of the last row inside the screen, none squashed.
    const dots = await chart.locator('tbody tr').last().locator('td > span[aria-hidden]').evaluateAll(spans =>
      spans.map(s => { const r = s.getBoundingClientRect(); return [Math.round(r.right), Math.round(r.width)] }))
    expect(dots).toHaveLength(8)
    for (const [right, width] of dots) { expect(right).toBeLessThanOrEqual(390); expect(width).toBe(14) }
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await page.keyboard.press('ArrowRight')
    await expect(story.getByRole('heading', { name: 'Your objectives' })).toBeVisible()
    await expect(story.getByRole('img', { name: /^Coach Xabi Alonso: Scan before you receive: On track/ })).toBeVisible()
    await expect(story.getByRole('img', { name: /^You: Scan before you receive: Some progress/ })).toBeVisible()
    await expect(story.getByText('Your choice')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await page.keyboard.press('ArrowRight')
    await expect(story.getByText('Brave on the ball all month.')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(story.getByRole('heading', { name: 'Next period’s objectives' })).toBeVisible()
    await expect(story.getByRole('list', { name: 'Next period’s objectives' }).getByRole('listitem')).toHaveText(['Scan before you receive', 'Win the first headerYour choice'])
    await page.screenshot({ path: 'test-results/report-idp-trak823-phone.png' })
    expect(unexpected).toEqual([])
    await context.close()
  })

  test('laptop: the page and the Full report show progress, both words and the next period, and no Then and now', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const unexpected: string[] = []
    await backend(context, unexpected)
    const page = await context.newPage()
    await page.goto('/player/development/reports/ev-823')
    await expect(page.getByRole('heading', { level: 2 })).toContainText(['Your progress', 'Your objectives', 'From your coach', 'Next period’s objectives'])
    await expect(page.getByRole('table', { name: 'Progress on each report day' })).toBeVisible()
    await page.getByRole('button', { name: 'Full report' }).click()
    await expect(page.getByRole('region', { name: 'Progress' }).getByRole('table')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Next period’s objectives' })).toContainText('Win the first header')
    await expect(page.getByText('Then and now')).toHaveCount(0)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: 'test-results/report-idp-trak823-laptop.png', fullPage: true })
    expect(unexpected).toEqual([])
    await context.close()
  })
})
