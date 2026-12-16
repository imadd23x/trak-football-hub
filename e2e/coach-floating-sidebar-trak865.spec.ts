import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-865 (Coach look extras 4/4, Pen): a coach's laptop sidebar floats, a white panel 16 px in from the window's
// edges and 8 px from the mist-green page, so the page starts at 216 px (92 px folded). The top bar keeps its 64 px
// and centres its row level with the club's name. A small laptop or a tablet on its side (1,024), a laptop (1,440) and
// a 2,560 px monitor, in English and Greek. Production build, synthetic intercepted backend.
const COACH = '98650000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e865.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e865')) { sessionStorage.setItem('e865', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e865-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Xabi Alonso' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-865', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    // Every switch on: the longest menu (Matches, Training, Announcements, Tasks).
    if (path === '/rest/v1/rpc/feature_on') return json(true)
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** The panel, the page's start, the club's and the top bar's row, the colours, and any word cut in the sidebar or top bar. */
const frame = (page: Page) => page.evaluate(() => {
  const sidebar = document.querySelector<HTMLElement>('[id$="-sidebar"]')!
  const bar = document.querySelector('[aria-controls$="-sidebar"]')!.closest('header')!
  const middle = (el: Element) => { const r = el.getBoundingClientRect(); return Math.round(r.top + r.height / 2) }
  const r = sidebar.getBoundingClientRect()
  const cut: string[] = []
  for (const root of [sidebar, bar]) for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) continue
    if (getComputedStyle(el).display === 'inline' || el.clientWidth <= 1) continue
    if (el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent!.trim())
  }
  return {
    panel: [r.x, r.y, r.width, r.height].map(Math.round),
    radius: getComputedStyle(sidebar).borderRadius,
    railW: getComputedStyle(document.documentElement).getPropertyValue('--rail-w').trim(),
    club: middle(sidebar.firstElementChild!), trail: middle(bar.querySelector('nav')!),
    barHeight: Math.round(bar.getBoundingClientRect().height), barLine: getComputedStyle(bar).borderBottomWidth,
    panelColour: getComputedStyle(sidebar).backgroundColor, pageColour: getComputedStyle(document.body).backgroundColor,
    cut, sideways: document.documentElement.scrollWidth - window.innerWidth,
  }
})

for (const language of ['en', 'el'] as const) {
  for (const [width, height] of [[1024, 768], [1440, 900], [2560, 1440]] as const) {
    test(`${language === 'el' ? 'Greek' : 'English'} at ${width} px: the sidebar floats beside the page, nothing cut`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await page.setViewportSize({ width, height })
      await backend(context, unexpected)
      await page.goto('/coach/home')
      const rows = page.locator('[id$="-sidebar"] nav').getByRole('button')
      await expect(rows).toHaveCount(8) // Home, Events, Squad, Matches, Training, Announcements, Tasks; Settings
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500) // let the sidebar's spring settle

      const open = await frame(page)
      expect(open.panel).toEqual([16, 16, 192, height - 32])
      expect(open.radius).toBe('16px')
      expect(open.railW).toBe('216px')
      expect(open.panelColour).toBe('rgb(255, 255, 255)')
      expect(open.pageColour).toBe('rgb(238, 242, 236)')
      expect([open.barHeight, open.barLine]).toEqual([64, '0px'])
      expect(Math.abs(open.club - open.trail)).toBeLessThanOrEqual(1)
      expect(open.cut).toEqual([])
      expect(open.sideways).toBeLessThanOrEqual(0)
      if (width === 1440) await page.screenshot({ path: info.outputPath(`coach-home-${language}-1440.png`) })

      // Folded to the icon rail, it still floats: 68 px, and the page starts 24 px further right.
      await page.locator('[aria-controls$="-sidebar"]').click()
      await expect.poll(async () => (await frame(page)).panel).toEqual([16, 16, 68, height - 32])
      const folded = await frame(page)
      expect(folded.railW).toBe('92px')
      expect(folded.sideways).toBeLessThanOrEqual(0)

      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}
