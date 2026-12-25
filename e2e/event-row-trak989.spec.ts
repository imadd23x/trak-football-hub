import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-989 (Imad, 23 Dec): the same event looks the same in the coach's, the parent's and the player's list: the bar, the
// day, the time in kit lettering, the name and the place, apart from the role's last part. A long name and a long place
// fit on a phone, in English and Greek. Production build, synthetic intercepted backend. Footballers' names.
type Role = 'coach' | 'player' | 'parent'
const ID: Record<Role, string> = { coach: '98900000-0000-4000-8000-000000000001', player: '98900000-0000-4000-8000-000000000002', parent: '98900000-0000-4000-8000-000000000003' }
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const LONG = 'Playing out from the back under pressure with a third-man run', PLACE = 'Harbour Athletic Community Sports Ground, Pitch 4'
const EVENTS = [
  { id: 't-1', event_type: 'training', title: LONG, opponent: null, home_away: null, day: 2, time: '19:00:00', venue: PLACE, status: 'scheduled' },
  { id: 'm-1', event_type: 'match', title: 'vs Palm City Wanderers Under-Sixteens', opponent: 'Palm City Wanderers Under-Sixteens', home_away: 'away', day: 3, time: '11:15:00', venue: 'Palm City Sports Ground', status: 'scheduled' },
  { id: 'o-1', event_type: 'other', title: 'Team photo', opponent: null, home_away: null, day: 4, time: '17:30:00', venue: 'Clubhouse', status: 'scheduled' },
].map(({ day: n, time, ...event }) => ({ ...event, coach_user_id: ID.coach, squad: 'U16', published: true, sequence: 1, updated_at: '2026-10-01T00:00:00Z', family_note: null,
  event_date: day(n), start_time: time, starts_at: new Date(`${day(n)}T${time}`).toISOString(), ends_at: new Date(new Date(`${day(n)}T${time}`).getTime() + 5_400_000).toISOString() }))
const SQUAD = ['Paolo Maldini', 'Andrea Pirlo', 'Xavi Hernandez'].map((player_name, i) => ({ id: `sq-${i}`, coach_user_id: ID.coach, player_name,
  position: 'Midfielder', shirt_number: i + 1, age_group: 'U16', status: 'active' }))

async function backend(context: BrowserContext, role: Role, unexpected: string[]) {
  const id = ID[role]
  const user = { id, email: `${role}@tabs989.test`, email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-tabs989-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: id, organization_id: 'org-989', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: ID.player }])
    if (path === '/rest/v1/squad_players') return json(role === 'coach' ? SQUAD : [{ ...SQUAD[0], linked_player_id: ID.player }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/guardian_consent_applies') return json(false)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 })
    if (path === '/rest/v1/rpc/feature_on') return json(true)
    if (path === '/rest/v1/rpc/family_feature_on') return json(['player_frame', 'events', 'family_look', 'games', 'training', 'play_it_right'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Crescent Park', logo_url: null }])
    if (path === '/rest/v1/rpc/child_events') return json(url.searchParams.get('id') ? EVENTS.find(e => `eq.${e.id}` === url.searchParams.get('id')) ?? null : EVENTS)
    if (path === '/rest/v1/coach_calendar_events') {
      const kind = url.searchParams.get('event_type')?.replace(/^eq\./, ''), wanted = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(EVENTS.filter(e => (!kind || e.event_type === kind) && (!wanted || e.id === wanted)))
    }
    if (path === '/rest/v1/matches' && role !== 'coach') return json([[3, 1], [1, 1], [0, 2]].map(([team_score, opponent_score], i) => ({ id: `old-${i}`, session_id: null, opponent: 'Bay Rovers', competition: 'League', venue: null, match_date: day(-7 * (i + 1)), created_at: `${day(-7 * (i + 1))}T12:00:00Z`, team_score, opponent_score, computed_rating: null })))
    if (path === '/rest/v1/rpc/child_training_attendance') return json([{ attended: 21, total: 24 }])
    if (path === '/rest/v1/rpc/family_training_history') return json([])
    if (path.startsWith('/storage/v1/object/sign/')) return json([])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const LIST: Record<Role, string> = { coach: '/coach/schedule', parent: '/parent/matches', player: '/player/events' }
/** A row without its last part: what it says, its colours and letters, where each piece starts, and whether anything is cut. */
const measure = (page: Page, name: string) => page.getByRole('article', { name }).first().evaluate(row => {
  const box = row.getBoundingClientRect(), bar = row.querySelector<HTMLElement>('[data-kind]')!
  const time = row.querySelector<HTMLElement>('.font-kit')!, dayWord = time.previousElementSibling as HTMLElement
  const title = document.getElementById(row.getAttribute('aria-labelledby')!)!, place = row.querySelector<HTMLElement>('[id$="-where"]')!
  const look = (el: HTMLElement) => { const c = getComputedStyle(el); return [c.fontFamily.split(',')[0], c.fontSize, c.fontWeight, c.color].join(' ') }
  return {
    shared: { words: [dayWord, time, title, place].map(el => el.textContent), looks: [dayWord, time, title, place].map(look),
      bar: `${getComputedStyle(bar).backgroundColor} ${bar.offsetWidth}`,
      starts: [bar, dayWord, time, title].map(el => Math.round(el.getBoundingClientRect().left - box.left)) },
    cut: [dayWord, time, title, place].filter(el => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline').map(el => el.textContent),
    outside: [...row.querySelectorAll<HTMLElement>('*')].filter(el => el.offsetWidth && el.getBoundingClientRect().right > box.right + 1 && getComputedStyle(el).position !== 'absolute').length,
    sideways: document.documentElement.scrollWidth - window.innerWidth,
  }
})

for (const language of ['en', 'el'] as const) for (const [width, height] of [[360, 1500], [1440, 1400]] as const) {
  test(`${language}, ${width} px: the same event is the same row for a coach, a parent and a player`, async ({ browser }, info) => {
    const got: Partial<Record<Role, Record<string, unknown>[]>> = {}, unexpected: string[] = [], errors: string[] = []
    const names = [LONG, language === 'en' ? 'vs Palm City Wanderers Under-Sixteens' : /Palm City Wanderers/ as unknown as string, 'Team photo']
    for (const role of ['coach', 'parent', 'player'] as const) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', baseURL: 'http://127.0.0.1:4189' })
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await backend(context, role, unexpected)
      const page = await context.newPage()
      page.on('pageerror', error => errors.push(error.message))
      await page.goto(LIST[role])
      await expect(page.getByRole('article', { name: LONG }).first(), role).toBeVisible({ timeout: 15_000 })
      if (role !== 'coach') await expect(page.locator('[data-cant-make-it]').first(), role).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500)
      const rows = []
      for (const name of names) {
        const { shared, ...rest } = await measure(page, name)
        expect.soft(rest, `${role} ${name}`).toEqual({ cut: [], outside: 0, sideways: 0 })
        rows.push(shared)
      }
      got[role] = rows
      await page.screenshot({ path: info.outputPath(`${role}-events-${language}-${width}.png`) })
      // The coach's picked day draws the same row, with the coach's steps under it.
      if (role === 'coach') {
        if (!await page.locator(`[data-date="${day(2)}"]`).count()) await page.locator('button:has(svg.lucide-chevron-right)').first().click()
        await page.locator(`[data-date="${day(2)}"]`).click()
        await page.waitForTimeout(700)
        const { shared, ...rest } = await measure(page, LONG)
        expect.soft(rest, 'the picked day').toEqual({ cut: [], outside: 0, sideways: 0 })
        expect.soft({ ...shared, words: null }).toEqual({ ...(rows[0] as object), words: null })
        await page.screenshot({ path: info.outputPath(`coach-day-${language}-${width}.png`) })
      }
      if (role !== 'player') {
        await page.goto(`/${role}/home`)
        await expect(role === 'coach' ? page.getByRole('article', { name: LONG }).first() : page.locator('[data-figure]').first()).toBeVisible({ timeout: 15_000 })
        await page.waitForTimeout(500)
        expect.soft(await page.locator('[data-figure]').evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth + 1).length)).toBe(0)
        await page.screenshot({ path: info.outputPath(`${role}-home-${language}-${width}.png`) })
      }
      await context.close()
    }
    expect.soft(got.parent).toEqual(got.player)
    expect.soft(got.coach).toEqual(got.player)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a tap anywhere on a row opens the event; its own button does its own job', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, 'parent', [])
  await page.goto('/parent/matches')
  const row = page.getByRole('article', { name: LONG })
  await row.locator('[data-cant-make-it]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveURL(/\/parent\/matches$/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await row.click({ position: { x: 40, y: 20 } }) // the bar and the time, not the name
  await expect(page).toHaveURL(/\/parent\/event\/t-1$/)
})
