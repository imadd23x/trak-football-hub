import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1002 (Play It Right, new look 7/15, index TRAK-1011): Development › Play It Right on the new topics, in a real
// browser. This week (the art, the ball bar, the week's topics, Play on the next), all topics by area and station, and
// the safety topics, at 360, 390, 1,024, 1,440 and 2,560 px, in English and Greek: nothing is cut, nothing scrolls
// sideways, everything pressed is 44 px. Then a topic played to its end, a player under 10, a read that fails and an old
// moment's address. Production build, synthetic intercepted backend, footballers.
const PLAYER = '97100000-0000-4000-8000-000000001002'
interface Topic { id: string; name: string; minAge: number; keepersOnly?: boolean; rounds: { id: string; type: string; title?: string; options?: { text: string }[] }[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics
const topic = (id: string) => TOPICS.find(t => t.id === id)!
/** What finishes a topic: every round but the practice. */
const rounds = (id: string) => topic(id).rounds.filter(r => r.type !== 'do').map(r => r.id)
const PLAY_IT_RIGHT = '/player/development/play-it-right'

interface Who { born?: string; position?: string; played?: string[]; language?: 'en' | 'el'; fails?: boolean; best?: Record<string, number> }
async function backend(context: BrowserContext, unexpected: string[], { born = '2009-06-22', position = 'Goalkeeper', played = [], language = 'en', fails, best = {} }: Who = {}) {
  const user = { id: PLAYER, email: 'player@pir1002.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: new Date().toISOString(), aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(({ session, lang }) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    localStorage.setItem('trak.language', lang)
  }, { lang: language, session: { access_token: token, refresh_token: 'synthetic-pir1002-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user } })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Alisson Becker', language }],
    '/rest/v1/squad_players': [{ id: 'sq-1002', coach_user_id: 'coach-1002', age_group: 'U16', status: 'active', position, shirt_number: 1, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: born },
    '/rest/v1/play_it_right_played': played.map(moment_id => ({ moment_id, played_at: new Date().toISOString() })),
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/my_help_contacts': [{ contact_name: 'Eleni Markou', contact_phone: '+30 210 000 0001', helpline_name: 'Children’s Line', helpline_phone: '00001', emergency_phone: '112', ambulance_phone: '112' }],
  }
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_best') return json(Object.entries(best).map(([round_id, b]) => ({ round_id, best: b })))
    if (path === '/rest/v1/rpc/save_play_it_right_best') {
      const { p_round_id: id, p_best } = req.postDataJSON()
      return json(best[id] = Math.max(best[id] ?? 0, p_best))
    }
    if (fails && path === '/rest/v1/player_details') return route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"no"}' })
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const at = (page: Page) => new URL(page.url()).pathname
const week = (page: Page) => page.locator('section[aria-labelledby="pir-week"]')

/** What is wrong with the page as it is now, in words. */
const wrongs = (page: Page) => page.evaluate(() => {
  const wrong: string[] = [], main = document.querySelector('#pir-week')!.closest('.arc')!
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('scrolls sideways')
  // The switch may scroll in itself, on a phone in Greek: the area selected is always in view.
  for (const el of main.querySelectorAll('h2, h3, li a, li a span, li button, [aria-pressed="true"]')) {
    if (el.classList.contains('sr-only')) continue
    const r = el.getBoundingClientRect()
    if (r.left < 0 || r.right > innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') wrong.push(`${el.textContent} is cut`)
    if (el.matches('li a, li button') && r.height < 44) wrong.push(`${el.textContent} is ${r.height} px high`)
  }
  // TRAK-1018: on the pitch, no station's name or count runs into another station's, or off the grass.
  const stations = [...main.querySelectorAll('[aria-controls="pir-station"]')], grass = stations[0].closest('ol')!.parentElement!.getBoundingClientRect()
  const words = stations.flatMap(station => [...station.querySelectorAll(':scope > span:not([aria-hidden])')].map(el => ({ station, text: el.textContent, r: el.getBoundingClientRect() })))
  for (const a of words) {
    if (a.r.left < grass.left || a.r.right > grass.right || a.r.bottom > grass.bottom) wrong.push(`${a.text} is off the pitch`)
    for (const b of words) if (a.station !== b.station && a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) wrong.push(`${a.text} runs into ${b.text}`)
  }
  return wrong
})

for (const [size, width, height] of [['small-phone', 360, 640], ['phone', 390, 844], ['small-laptop', 1024, 768], ['laptop', 1440, 900], ['27in', 2560, 1440]] as const) for (const language of ['en', 'el'] as const) {
  test(`${size}, ${language}: the week, every area and the safety topics, with nothing cut`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = [], wrong: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // A goalkeeper has the most: five topics this week. Two are done.
    await backend(context, unexpected, { language, played: [...rounds('tec13'), ...rounds('tec05')] })
    await page.goto(PLAY_IT_RIGHT)
    await expect(week(page).getByRole('listitem')).toHaveCount(5, { timeout: 15_000 })
    const areas = page.locator('section[aria-labelledby="pir-all"]').getByRole('group').getByRole('button')
    await expect(areas).toHaveCount(4)
    // On a laptop the art is beside the week, on a phone over it.
    const art = (await week(page).getByRole('img').first().boundingBox())!, name = (await page.locator('#pir-week').boundingBox())!
    if (width >= 1024) expect(art.x + art.width).toBeLessThan(name.x)
    else expect(art.y + art.height).toBeLessThanOrEqual(name.y)
    for (let i = 0; i < 4; i++) {
      await areas.nth(i).click()
      await expect(areas.nth(i)).toHaveAttribute('aria-pressed', 'true')
      // It slides into view.
      await page.waitForTimeout(400)
      wrong.push(...(await wrongs(page)).map(w => `${i}: ${w}`))
      await page.screenshot({ path: `test-results/trak1018-${size}-${language}-${i}.png`, fullPage: true })
    }
    expect(wrong).toEqual([])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a new player on a phone: Play is on the first screen, and a topic played to its end moves the week on', async ({ page, context }) => {
  const unexpected: string[] = [], last = rounds('att02').at(-1)!
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { position: 'Midfielder', played: [...rounds('tec05'), ...rounds('tac01'), ...rounds('phy01'), ...rounds('att02')].filter(id => id !== last) })
  await page.goto(PLAY_IT_RIGHT)
  await expect(week(page).getByText('3 of 4').first()).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/trak1002-three-of-four.png', fullPage: true })
  await week(page).getByRole('button', { name: 'Play: Set a target' }).click()
  await page.getByRole('button', { name: topic('att02').rounds.find(r => r.id === last)!.options![0].text }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('heading', { name: 'Full week' })).toBeVisible()
  await expect(page.getByText('4 of 4 this week')).toBeVisible()
  // The ball rolls on to the goal.
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'test-results/trak1002-full-week.png' })
  await page.getByRole('button', { name: 'Done' }).click()
  // Back where they pressed Play.
  await expect.poll(() => at(page)).toBe(PLAY_IT_RIGHT)
  await expect(week(page).getByText('4 of 4').first()).toBeVisible()
  await expect(week(page).getByRole('button')).toHaveCount(0)
  expect(unexpected).toEqual([])
})

test('a new player\'s first visit, on a phone and a laptop', async ({ page, context }) => {
  const unexpected: string[] = []
  await backend(context, unexpected, { position: 'Midfielder' })
  for (const [name, width, height] of [['phone', 390, 844], ['laptop', 1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto(PLAY_IT_RIGHT)
    const play = week(page).getByRole('button', { name: 'Play: First touch' })
    await expect(play).toBeVisible({ timeout: 15_000 })
    const box = (await play.boundingBox())!
    if (name === 'phone') expect(box.y + box.height).toBeLessThan((await page.locator('[data-floating-bar]').boundingBox())!.y)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1002-new-${name}.png` })
  }
  expect(unexpected).toEqual([])
})

test('a station tapped on a phone brings its topics into view, clear of the tab bar; on a laptop nothing moves (TRAK-1018)', async ({ page, context }) => {
  const unexpected: string[] = []
  await backend(context, unexpected, { position: 'Midfielder' })
  for (const [width, height] of [[360, 640], [1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto(PLAY_IT_RIGHT)
    const pitch = page.getByRole('list', { name: 'Technical stations' }), last = page.locator('#pir-station li').last()
    await expect(pitch).toBeVisible({ timeout: 15_000 })
    const shooting = pitch.getByRole('button', { name: /^Shooting,/ })
    await shooting.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const before = await page.evaluate(() => scrollY)
    await shooting.click()
    await expect(page.locator('#pir-station-name')).toHaveText('Shooting')
    if (width < 1024) await expect.poll(async () => (await last.boundingBox())!.y + (await last.boundingBox())!.height).toBeLessThan((await page.locator('[data-floating-bar]').boundingBox())!.y)
    else { await page.waitForTimeout(500); expect(await page.evaluate(() => scrollY)).toBe(before) }
  }
  expect(unexpected).toEqual([])
})

test('a player of 9 sees only what they may, and no station with nothing in it', async ({ page, context }) => {
  const unexpected: string[] = []
  await backend(context, unexpected, { born: `${new Date().getUTCFullYear() - 9}-01-01`, position: 'Defender' })
  await page.goto(PLAY_IT_RIGHT)
  await expect(week(page).getByRole('listitem')).toHaveCount(4, { timeout: 15_000 })
  const all = page.locator('section[aria-labelledby="pir-all"]'), seen: string[] = []
  for (const area of ['Technical', 'Tactical', 'Physical', 'Attitude']) {
    await all.getByRole('button', { name: area }).click()
    await expect(all.getByRole('button', { name: area })).toHaveAttribute('aria-pressed', 'true')
    for (const station of await all.locator('[aria-controls="pir-station"]').all()) {
      await station.click()
      await expect(station).toHaveAttribute('aria-pressed', 'true')
      seen.push(...await all.locator('#pir-station li .text-body').allTextContents())
    }
    expect(await all.locator('section:not(:has(li))').count()).toBe(0)
  }
  expect(seen.sort()).toEqual(TOPICS.filter(t => t.minAge <= 9 && !t.keepersOnly).map(t => t.name).sort())
  expect(unexpected).toEqual([])
})

test('their age can\'t be read: it says so, and the safety topics still open', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { fails: true })
  await page.goto(PLAY_IT_RIGHT)
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: 'test-results/trak1002-failed.png' })
  await page.getByRole('region', { name: 'When you need it' }).getByRole('link', { name: 'Ask for help' }).click()
  await expect(page.getByRole('article', { name: 'Ask for help' })).toBeVisible()
  expect(unexpected).toEqual([])
})

test('an old moment\'s address opens this page', async ({ page, context }) => {
  const unexpected: string[] = []
  await backend(context, unexpected)
  await page.goto(`${PLAY_IT_RIGHT}/c4`)
  await expect(week(page)).toBeVisible({ timeout: 15_000 })
  expect(at(page)).toBe(PLAY_IT_RIGHT)
  expect(unexpected).toEqual([])
})

test('Beat your best: a tile plays only its practice and comes back with the new number (TRAK-1019)', async ({ page, context }) => {
  test.setTimeout(120_000)
  const unexpected: string[] = [], best: Record<string, number> = { tec049: 41 }
  await backend(context, unexpected, { best })
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(PLAY_IT_RIGHT)
  const bests = page.getByRole('region', { name: 'Beat your best' }), tiles = bests.getByRole('link')
  await expect(tiles).toHaveCount(9)
  await expect(tiles.first()).toHaveAccessibleName('Passing: your best is 41 clean passes')
  await tiles.first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('beat-your-best-360.png') })
  await page.getByRole('link', { name: 'First touch: no number yet' }).click()
  // The practice alone: a minute that can be stopped, the number, then straight back.
  await expect(page.locator('#round-title')).toHaveText('Now try it')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '1')
  await page.getByRole('button', { name: 'Start one minute' }).click()
  await expect(page.getByRole('timer')).toHaveText(/^(60|5\d)$/)
  // Loaded again half way, it is still the practice alone, and still counting.
  await page.reload()
  await expect(page.getByRole('timer')).toHaveText(/^(60|5\d)$/)
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('spinbutton', { name: 'Your number' }).fill('18')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect.poll(() => at(page)).toBe(PLAY_IT_RIGHT)
  await expect(page.getByRole('link', { name: 'First touch: your best is 18 clean gates' })).toBeVisible()
  expect(best).toEqual({ tec049: 41, tec059: 18 })
  expect(unexpected).toEqual([])
})

for (const language of ['en', 'el'] as const)
  test(`${language}: a topic's best is a number, its words and its button on one row, nothing cut at any size (TRAK-1019)`, async ({ page, context }) => {
    test.setTimeout(120_000)
    const unexpected: string[] = []
    await backend(context, unexpected, { language, best: { tec059: 118 } })
    for (const width of [360, 390, 1024, 1440, 2560]) for (const id of ['tec05', 'tec13']) {
      await page.setViewportSize({ width, height: width < 1024 ? 780 : 900 })
      await page.goto(`${PLAY_IT_RIGHT}/topic/${id}`)
      const card = page.locator('section[aria-labelledby="pir-best"]')
      await expect(card.getByRole('button')).toBeVisible()
      await card.scrollIntoViewIfNeeded()
      expect(await card.evaluate(el => {
        const wrong: string[] = [], room = el.lastElementChild!.getBoundingClientRect(), button = el.querySelector('button')!
        for (const part of el.querySelectorAll('h2, button, span')) {
          const r = part.getBoundingClientRect()
          if (r.left < room.left || r.right > room.right + 0.5 || part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') wrong.push(`${part.textContent} is cut`)
        }
        if (button.getBoundingClientRect().height < (innerWidth < 1024 ? 44 : 36)) wrong.push('the button is small')
        if (document.documentElement.scrollWidth > innerWidth) wrong.push('scrolls sideways')
        return wrong
      }), `${id} ${language} ${width}`).toEqual([])
      if (id === 'tec05' && [360, 1440].includes(width)) await page.screenshot({ path: test.info().outputPath(`card-${language}-${width}.png`) })
    }
    expect(unexpected).toEqual([])
  })
