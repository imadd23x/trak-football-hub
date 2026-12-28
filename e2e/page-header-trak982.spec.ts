import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { reportCards } from './parent-reports'

// TRAK-982: one page header and one way back on every role. The same opened page's header for a coach, a parent and a
// player: on a phone the chevron with the name of the page it returns to, the title under it, both on the page's left
// edge; on a laptop the trail in the top bar and no back arrow, and the title row stays under the top bar as the page
// scrolls. The way back opens the page it names. Production build, synthetic intercepted backend. Footballers' names.
const ME = '97982000-0000-4000-8000-000000000001', CHILD = '97982000-0000-4000-8000-000000000002', COACH = '97982000-0000-4000-8000-000000000003'
const HOST = 'xbykbqolvqyqmipikuae.supabase.co'
type Role = 'coach' | 'parent' | 'player'
const NAMES: Record<Role, string> = { coach: 'Xabi Alonso', parent: 'Paolo Maldini', player: 'Lamine Yamal' }
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const REPORT = {
  evaluation_id: 'ev-982', sent_at: '2026-11-30T09:00:00Z', note: 'Keep scanning before the ball comes.',
  report: {
    squad_player_id: 'sq-982', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-25',
    report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, assessments: [rated('2026-10-25', 5), rated('2026-11-29', 8)],
    matches: [{ event_id: 'm1', day: '2026-11-08', opponent: 'Palm City', home_away: 'away', our_score: 0, their_score: 1, job: 'Hold the left', played: true, did_job: 'yes', against_expectation: 'met' }],
    objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
    trainings: { attended: 11, total: 12 },
  },
}

/** Each role's opened page, its title, and the page its way back names. */
const PAGES: { role: Role; path: string; title: string; back: string; to: RegExp }[] = [
  { role: 'coach', path: '/coach/manual', title: 'How Trak works', back: 'Settings', to: /\/settings$/ },
  { role: 'parent', path: '/parent/report/ev-982', title: 'November report', back: 'Home', to: /\/parent\/home$/ },
  { role: 'player', path: '/player/development/reports/ev-982/full', title: 'November report', back: 'Reports', to: /\/player\/development\/reports$/ },
]

async function open(page: Page, context: BrowserContext, role: Role, path: string) {
  const user = { id: ME, email: `${role}@header982.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: ME, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-header982-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'games', ...(role === 'player' ? ['player_frame'] : [])]
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-982', coach_user_id: COACH, age_group: 'U16', status: 'active', shirt_number: 10, player_name: 'Lamine Yamal' }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/player_parent_links': role === 'parent' ? [{ player_user_id: CHILD }] : [],
    '/rest/v1/report_for_player': [REPORT],
    '/rest/v1/report_for_family': reportCards([REPORT]),
    '/rest/v1/rpc/open_family_report': [REPORT],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.hostname !== HOST) { errors.push(`unexpected ${req.url()}`); return route.abort() }
    const one = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json',
      body: JSON.stringify(one && Array.isArray(body) ? body[0] ?? null : body), headers: { 'content-range': '0-0/1' } })
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/profiles') return json(url.search.includes(COACH) ? [{ user_id: COACH, full_name: NAMES.coach }]
      : url.search.includes(CHILD) ? [{ user_id: CHILD, full_name: 'Daniel Maldini' }] : [{ user_id: ME, id: ME, role, full_name: NAMES[role] }])
    if (path in rows) return json(rows[path])
    return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(path)
  return errors
}

const box = async (page: Page, name: string) => (await page.getByRole('heading', { level: 1, name }).boundingBox())!

for (const { role, path, title, back, to } of PAGES) {
  test(`${role}, phone: the way back names its page, the title is under it, and it opens that page`, async ({ page, context }, info) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const errors = await open(page, context, role, path)
    const heading = page.getByRole('heading', { level: 1 })
    await expect(heading).toHaveText(title)
    await expect(heading).toHaveCount(1)
    const link = page.getByRole('link', { name: back, exact: true }).first()
    await expect(link).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`${role}-390.png`) })
    const chevron = (await link.locator('svg').boundingBox())!, name = await box(page, title)
    // The chevron starts the page's left edge, and so does the title, under it.
    expect(name.x).toBeLessThanOrEqual(24)
    expect(Math.abs(chevron.x - name.x)).toBeLessThanOrEqual(8)
    expect(name.y).toBeGreaterThan(chevron.y + chevron.height)
    // At the same height on every role.
    expect(Math.abs(name.y + name.height / 2 - 80)).toBeLessThanOrEqual(1)
    expect(await heading.evaluate(el => getComputedStyle(el).fontSize)).toBe('28px')
    // No "Home > …" trail on a phone.
    await expect(page.getByRole('navigation', { name: 'Breadcrumb trail' })).toHaveCount(0)
    await link.click()
    await expect(page).toHaveURL(to)
    expect(errors).toEqual([])
  })

  test(`${role}, laptop: the trail is in the top bar, and the title row stays as the page scrolls`, async ({ page, context }, info) => {
    await page.setViewportSize({ width: 1440, height: 560 })
    const errors = await open(page, context, role, path)
    const heading = page.getByRole('heading', { level: 1, name: title })
    await expect(heading).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Back', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(0)
    const crumb = page.getByRole('link', { name: back, exact: true }).and(page.locator('nav[aria-label] a, header a')).last()
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`${role}-1440.png`) })
    expect((await box(page, title)).y).toBeLessThan(100)
    await page.mouse.move(900, 400)
    await page.mouse.wheel(0, 300)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(150)
    await page.screenshot({ path: info.outputPath(`${role}-1440-scrolled.png`) })
    // Right under the 64 px top bar the page's name still shows (a report's and a match's in a smaller size), with
    // nothing of the page over it.
    expect(await page.evaluate(() => {
      const main = document.querySelector('h1')!.getBoundingClientRect()
      return document.elementFromPoint(main.left + 12, 92)?.textContent
    })).toContain(title)
    await crumb.click()
    await expect(page).toHaveURL(to)
    expect(errors).toEqual([])
  })
}
