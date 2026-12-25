import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-983 (Imad, 23 Dec): underline tabs switch a page's sections on every role, with one look: 44 px high, words over
// a 1 px line, the chosen one in ink over a 2 px line. They scroll within themselves when a phone is too narrow, and the
// page never moves sideways. English and Greek. Production build, synthetic intercepted backend. Footballers' names.
type Role = 'coach' | 'player' | 'parent'
const ID: Record<Role, string> = { coach: '98300000-0000-4000-8000-000000000001', player: '98300000-0000-4000-8000-000000000002', parent: '98300000-0000-4000-8000-000000000003' }
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const FAMILY_MATCH = { id: 'ev-match', event_type: 'match', title: null, event_date: day(4), start_time: '16:00:00', status: 'scheduled', sequence: 1,
  opponent: 'Palm City', home_away: 'away', meet_time: '15:00:00', venue: 'Palm City Sports Ground' }
const coachEvent = (id: string, kind: string) => ({ id, coach_user_id: ID.coach, squad: 'U16', title: kind === 'match' ? 'Match' : 'Rondos', event_type: kind,
  published: true, status: 'scheduled', starts_at: `${day(3)}T17:00:00Z`, ends_at: `${day(3)}T18:30:00Z`, event_date: day(3), start_time: '17:00:00',
  venue: 'Harbour Ground', family_note: null, ...(kind === 'match' ? { opponent: 'Bay Rovers', home_away: 'home' } : {}) })
const COACH_EVENTS = [coachEvent('m-1', 'match'), coachEvent('t-1', 'training')]
const SQUAD = ['Paolo Maldini', 'Andrea Pirlo', 'Xavi Hernandez'].map((player_name, i) => ({ id: `sq-${i}`, coach_user_id: ID.coach, player_name,
  position: 'Midfielder', shirt_number: i + 1, age_group: 'U16', status: 'active' }))

async function backend(context: BrowserContext, role: Role, unexpected: string[], academy = { playerFrame: true }) {
  const id = ID[role]
  const user = { id, email: `${role}@tabs983.test`, email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-tabs983-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const one = req.headers().accept?.includes('vnd.pgrst.object')
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const child = role === 'parent' && url.searchParams.get('user_id') !== `eq.${id}`
      const row = child ? { user_id: ID.player, full_name: 'Paolo Maldini' } : { id, user_id: id, role, full_name: 'Carlo Ancelotti' }
      return json(one ? row : [row])
    }
    if (path === '/rest/v1/coach_details') return json([{ user_id: id, organization_id: 'org-983', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: ID.player }])
    if (path === '/rest/v1/squad_players') return json(role === 'coach' ? SQUAD : [{ ...SQUAD[0], linked_player_id: ID.player }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/guardian_consent_applies') return json(false)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/feature_on') return json(true)
    if (path === '/rest/v1/rpc/family_feature_on') return json([...(academy.playerFrame ? ['player_frame'] : []), 'events', 'family_look', 'games', 'training', 'play_it_right'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Crescent Park', logo_url: null }])
    if (path === '/rest/v1/rpc/child_events') return json(url.searchParams.get('id') ? FAMILY_MATCH : [FAMILY_MATCH])
    if (path === '/rest/v1/coach_calendar_events') {
      const kind = url.searchParams.get('event_type')?.replace(/^eq\./, ''), wanted = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(COACH_EVENTS.filter(e => (!kind || e.event_type === kind) && (!wanted || e.id === wanted)))
    }
    if (path.startsWith('/storage/v1/object/sign/')) return json([])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** Every page with section tabs, by role. The last two player pages are for an academy without the player frame. */
const PAGES: [Role, string, 'no player frame'?][] = [
  ['coach', '/coach/squad'], ['coach', '/coach/training'], ['coach', '/coach/matches/m-1'], ['coach', '/coach/training/t-1'],
  ['player', '/player/development/objectives'], ['player', '/player/event/ev-match', 'no player frame'], ['player', '/player/trainings?page=sessions', 'no player frame'],
  ['parent', '/parent/event/ev-match'],
]

/** The page's own tab row (never the bottom bar's): its look, whether every tab can be reached, and the page's width. */
const measure = (page: Page) => page.evaluate(() => {
  const lists = [...document.querySelectorAll<HTMLElement>('[role="tablist"]')].filter(l => l.offsetWidth && l.querySelector('[role="tab"][data-state]'))
  const list = lists[0], tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')]
  const chosen = tabs.find(t => t.getAttribute('aria-selected') === 'true')!
  const line = [...chosen.querySelectorAll('span')].find(s => s.getBoundingClientRect().height === 2)!
  // The box is whichever of the row and its holders draws the thin line.
  let row: HTMLElement | null = list
  while (row && getComputedStyle(row).borderBottomWidth !== '1px') row = row.parentElement
  const box = getComputedStyle(row!), ink = getComputedStyle(chosen)
  return {
    lists: lists.length,
    look: { rowBackground: box.backgroundColor, rowCorners: box.borderRadius, rowTop: box.borderTopWidth, shadow: box.boxShadow,
      corners: ink.borderRadius, weight: ink.fontWeight, size: ink.fontSize, lineIsInk: getComputedStyle(line).backgroundColor === ink.color,
      under: Math.round(chosen.getBoundingClientRect().bottom - line.getBoundingClientRect().bottom), lineWidth: Math.round(line.getBoundingClientRect().width - chosen.getBoundingClientRect().width) },
    height: Math.round(Math.min(...tabs.map(t => t.getBoundingClientRect().height))),
    cut: tabs.filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.textContent),
    sideways: document.documentElement.scrollWidth - window.innerWidth,
  }
})
/** The words are 16 px on a laptop and 14 px on a phone, as everything of Arc's. */
const look = (width: number) => ({ rowBackground: 'rgba(0, 0, 0, 0)', rowCorners: '0px', rowTop: '0px', shadow: 'none', corners: '0px', weight: '600', size: width >= 1024 ? '16px' : '14px', lineIsInk: true, under: 0, lineWidth: 0 })

for (const language of ['en', 'el'] as const) for (const [width, height] of [[360, 740], [1440, 900]] as const) for (const role of ['coach', 'player', 'parent'] as const) {
  test(`${role}, ${language}, ${width} px: every page's section tabs have the one underlined look`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const academy = { playerFrame: true }
    await backend(context, role, unexpected, academy)
    for (const [, path, without] of PAGES.filter(([owner]) => owner === role)) {
      academy.playerFrame = !without
      await page.goto(path)
      const tabs = page.locator('[role="tablist"] [role="tab"][data-state]')
      await expect(tabs.first(), path).toBeVisible({ timeout: 15_000 })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(400) // the line's spring
      const got = await measure(page)
      expect.soft(got.look, path).toEqual(look(width))
      expect.soft(got.lists, path).toBe(1)
      expect.soft(got.height, path).toBeGreaterThanOrEqual(43)
      expect.soft(got.cut, path).toEqual([])
      expect.soft(got.sideways, path).toBeLessThanOrEqual(0)
      await page.screenshot({ path: info.outputPath(`${role}-${path.split('/').slice(2).join('-').replace(/\W+/g, '-')}-${language}-${width}.png`) })
      // The last tab can be reached: choosing it brings the whole of it into view.
      await tabs.last().click()
      await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
      await expect(tabs.last()).toBeInViewport({ ratio: 0.99 })
    }
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('too narrow for its tabs, the row scrolls within itself and the page does not', async ({ page, context }) => {
  await page.setViewportSize({ width: 240, height: 640 })
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await backend(context, 'player', [])
  await page.goto('/player/development/objectives')
  const tabs = page.locator('[role="tablist"] [role="tab"][data-state]')
  await expect(tabs).toHaveCount(3, { timeout: 15_000 })
  const room = () => tabs.first().evaluate(tab => { let el = tab.parentElement!; while (getComputedStyle(el).overflowX !== 'auto') el = el.parentElement!; return el.scrollWidth - el.clientWidth })
  expect(await room()).toBeGreaterThan(0)
  await tabs.last().focus()
  await expect(tabs.last()).toBeInViewport({ ratio: 0.99 })
})
