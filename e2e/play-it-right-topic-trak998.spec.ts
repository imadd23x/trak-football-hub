import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-998 (Play It Right, new content 3/12, index TRAK-995): in a real browser on a phone (390 × 844), a laptop
// (1440 × 900) and a 27" screen (2560 × 1440), a topic's page plays from Start to Done, all six kinds of round between
// three topics: with the mouse, and with only the keyboard and reduced motion on (nothing slides). A finished round is
// saved once, by its id; Ask for help never; no answer leaves the page. Nothing scrolls sideways. Production build,
// synthetic intercepted backend. The test player is a footballer.
const PLAYER = '97998000-0000-4000-8000-000000000001'
interface Round { id: string; type: string; title?: string; ask?: string; line?: string; words?: string[]; options?: { text: string; why: string }[]
  labels?: [string, string]; cards?: { right: boolean }[]; count?: string }
interface Topic { id: string; name: string; idea: string; rounds: Round[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics
const topic = (id: string) => TOPICS.find(t => t.id === id)!
const playable = (t: Topic) => t.rounds.filter(r => ['call', 'reply', 'clock', 'fill', 'swipe', 'order', 'pitch', 'guess', 'know', 'do'].includes(r.type))

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@pir998.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir998-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent = { played: [] as string[], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Rodri Hernández' }],
    '/rest/v1/squad_players': [{ id: 'sq-998', coach_user_id: 'coach-998', age_group: 'U16', status: 'active', shirt_number: 16, player_reflections: [{ report_day: null }] }],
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
    if (path === '/rest/v1/rpc/save_play_it_right_best') return json(req.postDataJSON().p_best)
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

/** Plays a topic from Start to Done, pressing with `press`; a picture of each screen when `shots` names them. */
async function play(page: Page, id: string, press: (name: string) => Promise<void>, shots?: string) {
  const t = topic(id)
  const shot = async (name: string) => {
    expect(await sideways(page), name).toBeLessThanOrEqual(0)
    if (shots) { await page.waitForTimeout(350); await page.screenshot({ path: `test-results/trak998-${shots}-${id}-${name}.png` }) }
  }
  await page.goto(`/player/development/play-it-right/topic/${id}`)
  await expect(page.getByRole('heading', { name: t.name, level: 2 })).toBeVisible({ timeout: 15_000 })
  await shot('0-start')
  await press('Play')
  for (const [i, round] of playable(t).entries()) {
    const title = page.locator('#round-title')
    await expect(title).toContainText(round.type === 'do' ? 'Now try it' : round.type === 'swipe' ? round.ask! : round.title ?? round.line!.split('___')[0])
    // The round's name has the focus, so a screen reader reads it and Tab goes on from there.
    await expect(title).toBeFocused()
    await shot(`${i + 1}-${round.type}`)
    if (round.type === 'know') { await press('I know this'); continue }
    if (round.type === 'do') {
      // Something to count: TRAK-1000 has its own check; here a number is saved and the round is done.
      if (round.count) { await press('I counted already'); await press('One more'); await press('Save') }
      await press('Done')
      continue
    }
    if (round.type === 'swipe') {
      // TRAK-999 has its own check (play-it-right-cards-trak999); here they are only played through.
      for (const card of round.cards!) await press(round.labels![card.right ? 1 : 0])
    } else if (round.type === 'fill') {
      await press(round.words![1])
      await expect(page.getByText('Not that one. Try another.')).toBeVisible()
      await press(round.words![0])
    } else {
      if (round.type === 'clock') {
        await press('Ready')
        await expect(page.getByRole('timer')).toBeVisible()
        await shot(`${i + 1}-clock-running`)
      }
      await press(round.options![1].text)
      await expect(page.getByText('The best call', { exact: true })).toBeVisible()
      await expect(page.getByRole('list', { name: round.ask })).toContainText(round.options![1].why)
      await expect(page.getByRole('timer')).toHaveCount(0)
    }
    await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport()
    await shot(`${i + 1}-${round.type}-after`)
    await press('Next')
  }
  await expect(page.getByRole('heading', { name: 'Done' })).toBeFocused()
  await expect(page.getByRole('dialog').getByText(t.idea)).toBeVisible()
  await shot('end')
}

for (const [width, height, name] of [[390, 844, 'phone'], [1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: all six kinds, Start to Done`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const sent = await backend(context, unexpected)
    const click = (label: string) => page.getByRole('button', { name: label, exact: true }).click()
    // Between them: clock, call, fill, do; answer back; know this.
    for (const id of ['tec05', 'att03', 'att17']) await play(page, id, click, name)
    expect(sent.played).toEqual([...playable(topic('tec05')), ...playable(topic('att03'))].map(r => r.id))
    for (const o of topic('tec05').rounds.flatMap(r => r.options ?? [])) expect(sent.bodies.join('\n')).not.toContain(o.text)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('the keyboard alone, with reduced motion: nothing slides', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, unexpected)
  // Anything in the round that moves is caught as it happens.
  await page.addInitScript(() => {
    const moved: string[] = []
    Object.assign(window, { moved })
    const look = () => {
      document.querySelectorAll('article, article *').forEach(el => {
        if (el.tagName !== 'svg' && getComputedStyle(el).transform.match(/matrix\(1, 0, 0, 1, (?!0, 0\))/)) moved.push(el.className.toString())
      })
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const byKeyboard = async (label: string) => {
    const button = page.getByRole('button', { name: label, exact: true })
    await expect(button).toBeVisible()
    for (let i = 0; i < 12 && !(await button.evaluate(el => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
    await page.keyboard.press('Enter')
  }
  for (const id of ['tec05', 'att03', 'phy14']) await play(page, id, byKeyboard)
  expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved)).toEqual([])
  expect(unexpected).toEqual([])
})
