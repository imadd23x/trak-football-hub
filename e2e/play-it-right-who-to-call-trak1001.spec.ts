import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-1001 (Play It Right, new content 6/12, index TRAK-995; DB19): who to call, in a real browser. On a 360 px phone,
// a laptop and a 27" screen the academy's contact, the helpline and the emergency number each call, none under the
// phone's menu or a lesson's buttons and none wider than the screen, even with a long name; and opening Ask for help sends nothing that says
// so. Production build, synthetic intercepted backend, a footballer.
const PLAYER = '97100000-0000-4000-8000-000000001001'
const ON_FILE = { contact_name: 'Alexandra Papadimitriou-Konstantinou', contact_phone: '+30 210 000 0001', helpline_name: 'Children’s Line', helpline_phone: '00001', emergency_phone: '112', ambulance_phone: '112' }

async function backend(context: BrowserContext, unexpected: string[], contacts: unknown[]) {
  const user = { id: PLAYER, email: 'player@pir1001.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir1001-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent = { asked: [] as string[], played: [] as string[], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Rodri Hernández' }],
    '/rest/v1/squad_players': [{ id: 'sq-1001', coach_user_id: 'coach-1001', age_group: 'U16', status: 'active', shirt_number: 16, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: '2009-06-22' },
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/my_help_contacts': contacts,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    sent.asked.push(`${req.method()} ${path}`)
    if (req.method() === 'POST') sent.bodies.push(req.postData() ?? '')
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_played') {
      if (req.method() === 'GET') return json(sent.played.map(moment_id => ({ moment_id })))
      sent.played.push(req.postDataJSON().moment_id)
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

for (const [width, height, name] of [[360, 640, 'phone'], [1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: who to call on Ask for help, and on Head knocks`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    const unexpected: string[] = [], sent = await backend(context, unexpected, [ON_FILE])
    await page.goto('/player/development/play-it-right/topic/att17')
    const box = page.getByRole('region', { name: 'Who to call' }), calls = box.getByRole('link')
    await expect(calls).toHaveCount(3, { timeout: 15_000 })
    const check = async (shot: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), shot).toBeLessThanOrEqual(0)
      // Scrolled to them, each takes a tap in its middle and is at least 44 px high.
      await page.evaluate(() => { const lesson = document.querySelector('[data-lesson-body]'); if (lesson) lesson.scrollTop = lesson.scrollHeight; else document.querySelector('section[aria-labelledby] a[href^="tel:"]')!.closest('section')!.scrollIntoView({ block: 'center' }) })
      await page.waitForTimeout(500)
      expect(await calls.evaluateAll(links => links.flatMap(a => {
        const b = a.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        return a.contains(hit) && b.height >= 44 ? [] : [a.textContent]
      })), shot).toEqual([])
      await page.screenshot({ path: `test-results/trak1001-${name}-${shot}.png` })
    }
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1001-${name}-help-top.png` })
    await check('help')
    expect(await calls.evaluateAll(links => links.map(a => a.getAttribute('href')))).toEqual(['tel:+302100000001', 'tel:00001', 'tel:112'])
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.locator('#round-title')).toHaveText('Low for weeks')
    await page.waitForTimeout(400)
    await check('help-round')
    await page.getByRole('button', { name: 'I know this' }).click()
    await expect(page.locator('#round-title')).toHaveText('A secret')
    // Nothing asked or sent names the topic, or what was played.
    expect(sent.asked.filter(a => a.includes('play_it_right'))).toEqual([])
    expect(sent.bodies.filter(b => b.includes('att17'))).toEqual([])

    await page.goto('/player/development/play-it-right/topic/phy14')
    await expect(calls).toHaveCount(1, { timeout: 15_000 })
    await page.waitForTimeout(400)
    await check('head')
    expect(unexpected).toEqual([])
  })
}
