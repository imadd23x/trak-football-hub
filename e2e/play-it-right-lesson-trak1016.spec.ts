import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1016 (Play It Right, new look 5/15, index TRAK-1011): the lesson fills the screen, in a real browser. On a 360 × 640
// phone every round of all 63 topics opens with its name and question in view, and its buttons stay on the screen, over
// nothing; no menu, no page header, at any size; the bar has a row to itself; ×, Escape and Back leave the lesson and keep
// the rounds played; the keyboard stays in it. Production build, synthetic intercepted backend, a footballer.
const PLAYER = '97100000-0000-4000-8000-000000001016'
interface Round { id: string; type: string; title?: string; line?: string; words?: string[]; labels?: [string, string]; cards?: { right: boolean }[]; ask?: string; options?: { text: string; why: string }[]; count?: string }
interface Topic { id: string; name: string; rounds: Round[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics

async function backend(context: BrowserContext, unexpected: string[], played: string[] = [], best: Record<string, number> = {}) {
  const user = { id: PLAYER, email: 'player@pir1016.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir1016-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent = { played: [...played], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Gianluigi Donnarumma' }],
    '/rest/v1/squad_players': [{ id: 'sq-1016', coach_user_id: 'coach-1016', age_group: 'U16', status: 'active', position: 'Goalkeeper', shirt_number: 16, player_reflections: [{ report_day: null }] }],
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

const TOPIC = '/player/development/play-it-right/topic'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

/** What is wrong with the screen as it is now, in words. */
const wrongs = (page: Page) => page.evaluate(() => {
  const said: string[] = [], box = (el: Element) => el.getBoundingClientRect()
  const lesson = document.querySelector('[data-lesson]')!, body = lesson.querySelector('[data-lesson-body]')!, foot = lesson.querySelector('[data-lesson-foot]')!
  const room = box(body)
  // The lesson has the whole screen: nothing of the menu or the page shows through or lies over it.
  for (const x of [.03, .5, .97]) for (const y of [.01, .1, .5, .93, .99]) if (!lesson.contains(document.elementFromPoint(innerWidth * x, innerHeight * y))) said.push(`not the lesson at ${x}, ${y}`)
  if (document.documentElement.scrollWidth > innerWidth || body.scrollWidth > body.clientWidth) said.push('scrolls sideways')
  // The buttons: whole, on the screen, each taking a tap in its middle, and the round stops above them.
  for (const b of foot.querySelectorAll('button')) {
    const r = box(b)
    if (r.top < room.bottom - 1 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth || r.height < 44) said.push(`${b.textContent} is off`)
    if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) said.push(`${b.textContent} is under something`)
    if (b.scrollWidth > b.clientWidth) said.push(`${b.textContent} is cut`)
  }
  const bar = lesson.querySelector('[role=progressbar]'), x = lesson.querySelector('button[aria-label="Close"]')
  // The end has the week's bar and no × (TRAK-1002).
  if (bar && x && box(bar).top < box(x).bottom) said.push('the bar shares its row')
  return said
})
/** Of the round's name and its question, what isn't whole in view. */
const unseen = (page: Page) => page.evaluate(() => {
  const body = document.querySelector('[data-lesson-body]')!, room = body.getBoundingClientRect()
  return [...body.querySelectorAll('#round-title, h3')].filter(el => !el.closest('section')).filter(el => { const r = el.getBoundingClientRect(); return r.top < room.top - 1 || r.bottom > room.bottom + 1 }).map(el => `${el.textContent} not in view`)
})

/** Plays one round, looking at each of its screens. */
async function play(page: Page, r: Round, look: (screen: string) => Promise<void>) {
  const title = page.locator('#round-title')
  await expect(title).toContainText(r.type === 'do' ? 'Now try it' : r.type === 'swipe' ? r.ask! : r.title ?? r.line!.split('___')[0])
  await expect(title).toBeFocused()
  await look('opens')
  const press = async (name: string) => button(page, name).click()
  if (r.type === 'know') return press('I know this')
  if (r.type === 'do') {
    if (r.count) {
      await press('Start one minute'); await look('minute')
      await press('Stop'); await look('count')
      await press('Save'); await look('result')
    }
    return press('Done')
  }
  if (r.type === 'swipe') for (const [i, card] of r.cards!.entries()) {
    await press(r.labels![card.right ? 1 : 0])
    if (i < 4) await look(`card ${i + 1}`)
  } else if (r.type === 'fill') { await press(r.words![1]); await look('not that one'); await press(r.words![0]) }
  else if (r.type === 'order') { await press('Check'); await look('checked'); if (await button(page, 'Check').count()) await press('Check') }
  else if (r.type === 'guess') await press('Lock it in')
  else if (r.type === 'pitch') await page.getByRole('button', { name: new RegExp(`^[123]\\. ${r.options![1].text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).click()
  else {
    if (r.type === 'clock') { await press('Ready'); await look('running') }
    await press(r.options![1].text)
  }
  await look('answered')
  // Their own answer is whole in view, with why; after it, the best one too when both fit.
  await expect.poll(() => page.evaluate(() => {
    const body = document.querySelector('[data-lesson-body]')!, room = body.getBoundingClientRect(), list = body.querySelector('ul:has([data-mine])')
    if (!list) return true
    const all = list.getBoundingClientRect(), mine = list.querySelector('[data-mine]')!.getBoundingClientRect(), see = all.height <= room.height ? all : mine
    return see.top >= room.top - 1 && see.bottom <= room.bottom + 1
  }), `${r.id} answers in view`).toBe(true)
  await press('Next')
}

for (const part of [0, 1, 2, 3]) {
  test(`a 360 × 640 phone: every round's question and buttons are in view, topics ${part * 16 + 1} to ${Math.min(63, part * 16 + 16)}`, async ({ page, context }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 360, height: 640 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const unexpected: string[] = [], wrong: string[] = []
    await backend(context, unexpected)
    expect(TOPICS).toHaveLength(63)
    for (const topic of TOPICS.slice(part * 16, part * 16 + 16)) {
      await page.goto(`${TOPIC}/${topic.id}/play`)
      for (const round of topic.rounds) await play(page, round, async screen => {
        wrong.push(...(await wrongs(page)).map(w => `${round.id} ${round.type} ${screen}: ${w}`))
        if (screen === 'opens') wrong.push(...(await unseen(page)).map(w => `${round.id} ${round.type}: ${w}`))
      })
      await expect(page.getByRole('heading', { name: 'Done' })).toBeFocused()
      wrong.push(...(await wrongs(page)).map(w => `${topic.id} end: ${w}`))
    }
    expect(wrong).toEqual([])
    expect(unexpected).toEqual([])
  })
}

for (const [width, height, name] of [[390, 844, 'phone'], [820, 1180, 'tablet'], [1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: the lesson has the whole screen, and leaves as it came`, async ({ page, context }) => {
    test.setTimeout(60_000)
    await page.setViewportSize({ width, height })
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await backend(context, unexpected)
    const topic = TOPICS.find(t => t.id === 'tec05')!, lesson = page.getByRole('dialog')
    const shot = async (screen: string) => { await page.waitForTimeout(450); await page.screenshot({ path: `test-results/trak1016-${name}-${screen}.png` }) }
    await page.goto(`${TOPIC}/tec05`)
    await button(page, 'Play').click()
    await expect(lesson).toBeVisible()
    expect(new URL(page.url()).pathname).toBe(`${TOPIC}/tec05/play`)
    // For a screen reader and the keyboard too, there is only the lesson: Tab goes round in it.
    await expect(page.getByRole('navigation')).toHaveCount(0)
    for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('[data-lesson]'))).toBe(true) }
    // The bar, the round and the buttons are one column, in the middle.
    const [bar, ready] = await Promise.all([lesson.getByRole('progressbar').boundingBox(), button(page, 'Ready').boundingBox()])
    expect(Math.round(bar!.width)).toBe(Math.round(ready!.width))
    expect(Math.abs(bar!.x + bar!.width / 2 - width / 2)).toBeLessThan(10)
    await page.locator('#round-title').focus()
    for (const [i, round] of topic.rounds.entries()) await play(page, round, async screen => {
      expect(await wrongs(page), `${round.type} ${screen}`).toEqual([])
      await shot(`${i + 1}-${round.type}-${screen.replace(' ', '-')}`)
    })
    // The ball rolls into the goal, then the end.
    await expect(lesson.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '6')
    await expect(page.getByRole('heading', { name: 'Done' })).toBeFocused()
    expect(await wrongs(page)).toEqual([])
    await shot('end')
    await button(page, 'Done').click()
    await expect(lesson).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe(`${TOPIC}/tec05`)
    await expect(button(page, 'Play again')).toBeFocused()
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('×, Escape and Back each leave the lesson and keep what was played', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const unexpected: string[] = [], sent = await backend(context, unexpected)
  const rounds = TOPICS.find(t => t.id === 'att17')!.rounds, saved = TOPICS.find(t => t.id === 'phy14')!.rounds
  await page.goto('/player/development/play-it-right')
  await page.goto(`${TOPIC}/phy14`)
  const ways: [string, () => Promise<unknown>][] = [['×', () => page.getByRole('button', { name: 'Close' }).click()], ['Escape', () => page.keyboard.press('Escape')], ['Back', () => page.goBack()]]
  for (const [i, [, leave]] of ways.entries()) {
    await button(page, 'Play').click()
    // It opens on the first round not played.
    await expect(page.locator('#round-title')).toHaveText(saved[i].title!)
    await button(page, 'I know this').click()
    await expect(page.locator('#round-title')).toHaveText(saved[i + 1].title ?? 'Now try it')
    await leave()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe(`${TOPIC}/phy14`)
    await expect.poll(() => sent.played).toEqual(saved.slice(0, i + 1).map(r => r.id))
  }
  // Opened from a link, with nothing before it: × goes to the topic's page, not out of the app.
  await page.evaluate(() => window.history.replaceState(null, ''))
  await page.goto(`${TOPIC}/att17/play`)
  await expect(page.locator('#round-title')).toHaveText(rounds[0].title!)
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(button(page, 'Play')).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`${TOPIC}/att17`)
  expect(unexpected).toEqual([])
})
