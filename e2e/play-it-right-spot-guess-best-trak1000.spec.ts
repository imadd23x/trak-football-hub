import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1000 (Play It Right, new content 5/12, index TRAK-995): find the spot, take a guess and beat your best, in a real
// browser. On a 360 px phone every place of all 16 pitches takes a tap at its middle and is at least 44 px, and no number
// covers anyone; on a laptop and a 27" screen; with the keyboard and reduced motion. The minute goes on when the page is
// loaded again. The best follows the player to another phone. Production build, synthetic intercepted backend, a footballer.
const PLAYER = '97100000-0000-4000-8000-000000001000'
interface Round { id: string; type: string; title?: string; ask?: string; options?: { text: string; why: string }[]; count?: string }
interface Topic { id: string; name: string; rounds: Round[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics

async function backend(context: BrowserContext, unexpected: string[], played: string[] = [], best: Record<string, number> = {}) {
  const user = { id: PLAYER, email: 'player@pir1000.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir1000-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent = { played: [...played], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Rodri Hernández' }],
    '/rest/v1/squad_players': [{ id: 'sq-1000', coach_user_id: 'coach-1000', age_group: 'U16', status: 'active', position: 'Goalkeeper', shirt_number: 16, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: '2009-06-22' },
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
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
    if (req.method() === 'POST') sent.bodies.push(req.postData() ?? '')
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_played') {
      if (req.method() === 'GET') return json(sent.played.map(moment_id => ({ moment_id })))
      sent.played.push(req.postDataJSON().moment_id)
      return route.fulfill({ status: 201, body: '' })
    }
    if (path === '/rest/v1/play_it_right_best') return json(Object.entries(best).map(([round_id, b]) => ({ round_id, best: b })))
    if (path === '/rest/v1/rpc/save_play_it_right_best') {
      const { p_round_id: id, p_best } = req.postDataJSON()
      return json(best[id] = Math.max(best[id] ?? 0, p_best))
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

type Kind = 'pitch' | 'guess' | 'do'
/** Opens a topic on its round of this kind, the ones before it played. With only its practice left a topic is done and
 *  opens from the start again (TRAK-1017), so the round before a practice is answered here, on the way to it. */
async function openAt(page: Page, id: string, type: Kind, sent: { played: string[] }) {
  const topic = TOPICS.find(t => t.id === id)!, at = topic.rounds.findIndex(r => r.type === type)
  sent.played.splice(0, Infinity, ...topic.rounds.slice(0, type === 'do' ? at - 1 : at).map(r => r.id))
  await page.goto(`/player/development/play-it-right/topic/${id}/play`)
  const round = topic.rounds[at], name = page.locator('#round-title')
  if (type === 'do') {
    const before = topic.rounds[at - 1]
    await expect(name).toHaveText(before.title!, { timeout: 15_000 })
    await page.getByRole('button', { name: before.options![0].text }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await expect(name).toHaveText(type === 'do' ? 'Now try it' : round.title!, { timeout: 15_000 })
  await page.waitForTimeout(350)
  return round
}
/** Never the full page: on a laptop that makes the screen taller than wide, and the frame turns into an upright tablet's. */
const shot = async (page: Page, name: string) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `test-results/trak1000-${name}.png` })
}
const places = (page: Page) => page.getByRole('button', { name: /^[123]\. / })

test('a 360 px phone: every place on all 16 pitches takes a tap, in its middle', async ({ page, context }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 360, height: 640 })
  const unexpected: string[] = [], sent = await backend(context, unexpected)
  const topics = TOPICS.filter(t => t.rounds.some(r => r.type === 'pitch'))
  expect(topics).toHaveLength(16)
  for (const { id } of topics) {
    await openAt(page, id, 'pitch', sent)
    await expect(places(page)).toHaveCount(3)
    // The middle of each place belongs to that place, not to a neighbour.
    const wrong = await places(page).evaluateAll(buttons => buttons.flatMap(b => {
      b.scrollIntoView({ block: 'center' })
      const box = b.getBoundingClientRect(), hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      return [...(hit === b ? [] : [`${b.ariaLabel} is under something`]), ...(Math.min(box.width, box.height) >= 44 ? [] : [`${b.ariaLabel} is ${box.width}`])]
    }))
    expect(wrong, id).toEqual([])
    await page.getByRole('img', { name: /^The pitch/ }).screenshot({ path: `test-results/trak1000-pitch-${id}.png` })
  }
  expect(unexpected).toEqual([])
})

for (const [width, height, name] of [[390, 664, 'phone'], [1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: the spot, the guess and the best`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    const unexpected: string[] = [], errors: string[] = [], best: Record<string, number> = { tec059: 24 }
    page.on('pageerror', error => errors.push(error.message))
    const sent = await backend(context, unexpected, [], best)
    const button = (label: string) => page.getByRole('button', { name: label, exact: true })

    const spot = await openAt(page, 'tac05', 'pitch', sent)
    await shot(page, `${name}-spot`)
    await page.getByRole('button', { name: new RegExp(spot.options![1].text) }).click()
    await expect(page.getByRole('list', { name: spot.ask })).toBeFocused()
    await expect(page.getByRole('list', { name: spot.ask })).toContainText(spot.options![0].why)
    await expect(button('Next')).toBeInViewport()
    await page.waitForTimeout(600)
    await shot(page, `${name}-spot-after`)

    await openAt(page, 'phy08', 'guess', sent)
    const slider = page.getByRole('slider', { name: 'Your guess' })
    const track = (await slider.boundingBox())!
    await page.mouse.move(track.x + track.width / 2, track.y + track.height / 2)
    await page.mouse.down()
    await page.mouse.move(track.x + 90, track.y + track.height / 2, { steps: 8 })
    await page.mouse.up()
    const guess = Number(await slider.getAttribute('aria-valuenow'))
    expect(guess).toBeGreaterThan(4)
    await page.waitForTimeout(400)
    await shot(page, `${name}-guess`)
    await button('Lock it in').click()
    await expect(page.getByText(`Your guess: ${guess}`)).toBeVisible()
    await expect(page.getByText('The answer: 8 to 10')).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, `${name}-guess-after`)

    // Their best is there from the account; a lower number is never a loss.
    await openAt(page, 'tec05', 'do', sent)
    await expect(page.getByText('Your best: 24')).toBeVisible()
    await shot(page, `${name}-best`)
    await button('Start one minute').click()
    await expect(page.locator('#round-title')).toBeFocused()
    await shot(page, `${name}-best-minute`)
    await button('Stop').click()
    await expect(page.locator('#round-title')).toHaveText('How many clean gates?')
    for (let i = 0; i < 5; i++) await button('One less').click()
    await page.waitForTimeout(400)
    await shot(page, `${name}-best-count`)
    await button('Save').click()
    await expect(page.locator('#round-title')).toHaveText('Your best is still 24')
    await expect(page.getByText('19', { exact: true })).toBeVisible()
    await shot(page, `${name}-best-after`)
    await button('Go again').click()
    await button('I counted already').click()
    for (let i = 0; i < 2; i++) await button('One more').click()
    await button('Save').click()
    await expect(page.locator('#round-title')).toHaveText('New best')
    // Shown at once, saved a moment later.
    await expect.poll(() => best).toEqual({ tec059: 26 })
    // Another phone: nothing kept on this one.
    await page.evaluate(() => sessionStorage.clear())
    await page.goto('/player/development/play-it-right/topic/tec05')
    await openAt(page, 'tec05', 'do', sent)
    await expect(page.getByText('Your best: 26')).toBeVisible()
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('the minute goes on when the page is loaded again, and is over when the phone slept through it', async ({ page, context }) => {
  const sent = await backend(context, [])
  await page.clock.install()
  await openAt(page, 'tec05', 'do', sent).catch(() => {})
  await page.clock.runFor(2000)
  await page.getByRole('button', { name: 'Start one minute' }).click()
  await page.clock.runFor(10_000)
  await expect(page.getByRole('timer')).toHaveText(/^(50|49)$/)
  // Every round played before: the lesson would open on the first one, but they are counting.
  sent.played.push('tec059')
  await page.reload()
  await page.clock.runFor(1000)
  await expect(page.getByRole('timer')).toHaveText(/^4[5-9]$/)
  await page.clock.fastForward(70_000)
  await expect(page.locator('#round-title')).toHaveText('How many clean gates?')
})

test('the keyboard alone, with reduced motion: a place, a guess, a number', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sent = await backend(context, [])
  const to = async (name: string | RegExp, role: 'button' | 'slider' | 'spinbutton' = 'button') => {
    const el = page.getByRole(role, { name }).first()
    for (let i = 0; i < 14 && !(await el.evaluate(node => node === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(el).toBeFocused()
  }
  await openAt(page, 'tac05', 'pitch', sent)
  await page.locator('#round-title').focus()
  await to(/^2\. /)
  await shot(page, 'keyboard-spot')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()
  await openAt(page, 'phy08', 'guess', sent)
  await page.locator('#round-title').focus()
  await to('Your guess', 'slider')
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await to('Lock it in')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Spot on.')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()
  await openAt(page, 'tec05', 'do', sent)
  await page.locator('#round-title').focus()
  await to('I counted already')
  await page.keyboard.press('Enter')
  await to('Your number', 'spinbutton')
  await page.keyboard.type('17')
  await to('Save')
  await page.keyboard.press('Enter')
  await expect(page.locator('#round-title')).toHaveText('That’s your mark')
  await expect(page.locator('#round-title')).toBeFocused()
})
