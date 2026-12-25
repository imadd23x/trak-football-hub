import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-848 (index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), in English and Greek,
// My card has the whole year of monthly challenges. January was earned and stays lit though its count fell back;
// February is on, can be earned two ways, and its sheet shows how far along each is; March hasn't started and isn't in
// Next up. Production build, synthetic intercepted backend. The test person is a footballer.
const PLAYER = '98480000-0000-4000-8000-000000000020'
const COUNTS = { ...Object.fromEntries(['about', 'task1', 'apps', 'starts', 'goals', 'assists', 'hat', 'above', 'homeaway', 'tr', 'fullmonth',
  'ever', 'met', 'hw', 'hwweek', 'hwall', 'looks', 'early', 'picks', 'always', 'bday', 'opener', 'moved', 'pos', 'moct', 'mnov', 'mdec']
  .map(k => [k, 0])), apps: 3, tr: 9, moct: 3, met_objectives: [] }
const RULES = { mjan: [['trainings', 5, 6]], mfeb: [['matches', 1, 2], ['trainings', 3, 4]], mmar: [['trainings', 0, 6]],
  mapr: [['matches', 0, 2], ['trainings', 0, 4]], mmay: [['matches', 0, 3], ['trainings', 0, 6]], mjun: [['trainings', 0, 4], ['weeks', 0, 2]],
  mjul: [['trainings', 0, 2], ['weeks', 0, 2]], maug: [['trainings', 0, 3], ['weeks', 0, 2]], msep: [['trainings', 0, 6]] }
const MONTHS = Object.fromEntries(Object.entries(RULES).map(([id, routes], i) => [id, { month: `2027-0${i + 1}-01`, open: id === 'mfeb',
  earned_on: id === 'mjan' ? '2027-01-28' : null, routes: routes.map(([by, n, of]) => ({ by, n, of })) }]))

async function backend(context: BrowserContext, unexpected: string[], language: 'en' | 'el') {
  const user = { id: PLAYER, email: 'player@months848.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: { language } }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    localStorage.setItem('trak.language', lang as string)
  }, [{ access_token: token, refresh_token: 'synthetic-months848', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Angelos Charisteas' }],
    '/rest/v1/squad_players': [{ id: 'sq-848', coach_user_id: 'coach-848', age_group: 'U16', status: 'active', shirt_number: 9,
      player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/my_badge_counts': COUNTS,
    '/rest/v1/rpc/my_month_challenges': MONTHS,
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'idp', 'badges'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks' && req.method() !== 'GET') return route.fulfill({ status: 201, body: '' })
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const words = {
  en: { badges: 'Badges', next: 'Next up', months: 'Monthly challenges', total: '4 of 61', jan: 'January, Earned', feb: /^February\s*3 of 4/, name: /^February/,
    how: 'Play 2 matches or come to 4 trainings in February.', steps: ['3 of 4 trainings', '1 of 2 matches'], june: /^June/,
    juneHow: 'Come to 4 trainings in June, or do your homework in 2 different weeks.' },
  el: { badges: 'Διακριτικά', next: 'Επόμενα', months: 'Μηνιαίες προκλήσεις', total: '4 από 61', jan: /^Ιανουάριος, /, feb: /^Φεβρουάριος\s*3 από 4/, name: /^Φεβρουάριος/,
    how: 'Παίξε σε 2 αγώνες ή έλα σε 4 προπονήσεις τον Φεβρουάριο.', steps: ['3 από 4 προπονήσεις', '1 από 2 αγώνες'], june: /^Ιούνιος/,
    juneHow: 'Έλα σε 4 προπονήσεις τον Ιούνιο ή κάνε ασκήσεις για το σπίτι σε 2 διαφορετικές εβδομάδες.' },
} as const

for (const language of ['en', 'el'] as const) for (const [width, height, device] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${device}, ${language}: the year of monthly challenges on My card`, async ({ page, context }) => {
    const w = words[language], unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, language)
    await page.goto('/player/card')
    const card = page.getByRole('region', { name: w.badges })
    await expect(card).toContainText(w.total, { timeout: 15_000 })
    // February by its closest way; January is earned and March isn't on.
    const next = card.getByRole('heading', { name: w.next }).locator('..')
    await expect(next.getByRole('button', { name: w.feb })).toBeVisible()
    await expect(next.getByRole('button')).toHaveCount(3)
    const months = card.getByRole('heading', { name: w.months }).locator('..')
    await expect(months.getByRole('button')).toHaveCount(12)
    await expect(months.getByRole('button', { name: w.jan })).toBeVisible()
    await expect.poll(() => months.locator('img').evaluateAll((all: HTMLImageElement[]) => Promise.all(all.map(async img => {
      const copy = new Image(); copy.src = img.src; await copy.decode(); return copy.naturalWidth > 0
    })).then(done => done.every(Boolean)))).toBe(true)
    await expect.poll(() => card.locator('[data-pin="drawing"]').count(), { timeout: 10_000 }).toBe(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await months.scrollIntoViewIfNeeded()
    await months.screenshot({ path: `test-results/trak848-months-${device}-${language}.png` })

    await months.getByRole('button', { name: w.name }).click()
    const sheet = page.getByRole('dialog', { name: w.months })
    await expect(sheet).toContainText(w.how)
    for (const step of w.steps) await expect(sheet.getByText(step, { exact: true })).toBeVisible()
    await page.waitForTimeout(700)
    await page.screenshot({ path: `test-results/trak848-february-${device}-${language}.png` })
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await months.getByRole('button', { name: w.june }).click()
    await expect(sheet).toContainText(w.juneHow)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
