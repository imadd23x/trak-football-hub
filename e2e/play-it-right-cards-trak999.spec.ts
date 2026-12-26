import { readFileSync } from 'node:fs'
import { test, expect, webkit, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-999 (Play It Right, new content 4/12, index TRAK-995): swipe cards and put it in order, in a real browser. On a
// phone with a finger (touch): a slow drag that stops short springs back, a long one or a quick flick sorts the card, and
// neither scrolls the page nor goes back; a step drags into place. With the mouse, in Chrome's and Safari's engines; with
// the arrow keys and reduced motion. The longest card fits, and on a 360 px phone so does each round whole (TRAK-1012). Production build, synthetic intercepted backend, a footballer.
const PLAYER = '97999000-0000-4000-8000-000000000001'
interface Round { id: string; type: string; title?: string; ask?: string; scene?: string[]; labels?: [string, string]; cards?: { text: string; right: boolean; why: string }[]; steps?: string[]; why?: string }
interface Topic { id: string; name: string; rounds: Round[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics

async function backend(context: BrowserContext, unexpected: string[], played: string[] = []) {
  const user = { id: PLAYER, email: 'player@pir999.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir999-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent = { played: [...played], bodies: [] as string[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Rodri Hernández' }],
    '/rest/v1/squad_players': [{ id: 'sq-999', coach_user_id: 'coach-999', age_group: 'U16', status: 'active', shirt_number: 16, player_reflections: [{ report_day: null }] }],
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

/** Opens a topic on its round of this kind, the ones before it played. */
async function openAt(page: Page, context: BrowserContext, id: string, type: 'swipe' | 'order') {
  const topic = TOPICS.find(t => t.id === id)!, at = topic.rounds.findIndex(r => r.type === type)
  const unexpected: string[] = []
  // The player came from somewhere, so there is a page to go back to.
  const sent = await backend(context, unexpected, topic.rounds.slice(0, at).map(r => r.id))
  await page.goto('/player/development/play-it-right')
  await page.goto(`/player/development/play-it-right/topic/${id}/play`)
  const round = topic.rounds[at]
  await expect(page.locator('#round-title')).toContainText(type === 'swipe' ? round.ask! : round.title!, { timeout: 15_000 })
  await page.waitForTimeout(400)
  return { round, sent, unexpected }
}
const top = (page: Page) => page.getByRole('group', { name: /^Swipe right for/ }).getByRole('group')
/** What the round says; the laptop's side menu has a message box of its own. */
const said = (page: Page) => page.getByRole('article').getByRole('status')
/** Whether the player sees it: nothing (the phone's floating menu) lies over its middle or its bottom edge. */
const seen = (el: Locator) => el.evaluate(node => {
  const box = node.getBoundingClientRect()
  return [box.top + box.height / 2, box.bottom - 2].every(y => node.contains(document.elementFromPoint(box.left + box.width / 2, y)))
})
const middle = async (page: Page, of = top(page)) => { const b = (await of.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width } }
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/trak999-${name}.png` })

/** Room under the round, so the lesson has somewhere to scroll to. The round itself keeps its size. */
const longer = (page: Page) => page.evaluate(() => { const room = document.createElement('div'); room.style.cssText = 'flex:none;height:900px'; document.querySelector('[data-lesson-body]')!.append(room) })

/** A finger, through the browser's own touch input: it decides itself whether a move scrolls the page. */
async function finger(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, { steps = 10, wait = 16, hold = 0 } = {}, held?: () => Promise<void>) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: string, x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] })
  await send('touchStart', from.x, from.y)
  for (let i = 1; i <= steps; i++) { await send('touchMove', from.x + by.x * i / steps, from.y + by.y * i / steps); await page.waitForTimeout(wait) }
  await page.waitForTimeout(hold)
  await held?.()
  await send('touchEnd')
  await cdp.detach()
}

test.describe('a phone, with a finger', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

  test('swipe: stops short and springs back; a long drag and a quick flick count; the page stays put', async ({ page, context }) => {
    const { round, sent, unexpected } = await openAt(page, context, 'tec05', 'swipe')
    const cards = round.cards!, side = (c: { right: boolean }) => c.right ? 1 : -1
    // The whole pile, its line and its buttons are on the screen as the round opens.
    expect(await seen(page.getByRole('button', { name: round.labels![1] }))).toBe(true)
    await expect(page.getByText('Swipe, or use the buttons.')).toBeVisible()
    // The lesson can scroll, so a swipe that scrolled it would show.
    await longer(page)
    await page.evaluate(() => { document.querySelector('[data-lesson-body]')!.scrollTop = 40 })
    const scrolled = () => page.evaluate(() => { const body = document.querySelector('[data-lesson-body]')!; return [body.scrollLeft, body.scrollTop] })
    const url = page.url()
    await shot(page, 'phone-swipe')

    await finger(page, await middle(page), { x: 70, y: 6 }, { steps: 14, wait: 25, hold: 150 }, async () => { await shot(page, 'phone-swipe-held') })
    await page.waitForTimeout(700)
    await expect(top(page)).toHaveAccessibleName(cards[0].text)
    await expect(said(page)).toHaveText('Swipe, or use the buttons.')
    expect(Math.abs((await middle(page)).x - 195)).toBeLessThan(2)

    // A long, slow drag, with some up and down in it.
    await finger(page, await middle(page), { x: side(cards[0]) * 160, y: 30 }, { steps: 16, wait: 20, hold: 120 })
    await expect(said(page)).toContainText(cards[0].why)
    await expect(said(page)).toContainText('You were right.')
    expect(await seen(said(page).locator('p'))).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(500)
    await shot(page, 'phone-swipe-why')

    // A quick flick, too short to count as a long drag (122 px here). No waits: a busy computer slows the finger enough.
    await finger(page, await middle(page), { x: side(cards[1]) * 100, y: 0 }, { steps: 3, wait: 0 })
    await expect(said(page)).toContainText(cards[1].why)
    await page.waitForTimeout(500)
    expect(await scrolled()).toEqual([0, 40])
    expect(page.url()).toBe(url)

    // Straight up over a card, the lesson still scrolls and the card stays.
    await finger(page, await middle(page), { x: 0, y: -90 }, { steps: 8 })
    await page.waitForTimeout(500)
    expect((await scrolled())[1]).toBeGreaterThan(60)
    await expect(top(page)).toHaveAccessibleName(cards[2].text)

    // The rest, the third one wrong first: it comes back at the end.
    await finger(page, await middle(page), { x: side(cards[2]) * -160, y: 0 })
    for (const card of [cards[3], cards[4], cards[2]]) {
      await expect(top(page)).toHaveAccessibleName(card.text)
      await page.waitForTimeout(450)
      await finger(page, await middle(page), { x: side(card) * 160, y: 0 })
    }
    await expect(page.getByText('4 of 5', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport()
    await page.waitForTimeout(400)
    await shot(page, 'phone-swipe-end')
    expect(sent.played.at(-1)).toBe(round.id)
    for (const card of cards) expect(sent.bodies.join('\n')).not.toContain(card.text)
    expect(unexpected).toEqual([])
  })

  test('order: a step drags into place with a finger, and the page stays put', async ({ page, context }) => {
    const { round, sent, unexpected } = await openAt(page, context, 'att05', 'order')
    const steps = round.steps!
    await longer(page)
    await expect(page.getByRole('listitem')).toHaveCount(steps.length)
    await shot(page, 'phone-order')
    const handle = (step: string) => page.getByRole('button', { name: `Move ${step}` })
    const place = async (step: string) => (await page.getByRole('list', { name: round.title }).getByRole('listitem').allInnerTexts()).findIndex(row => row.includes(step))
    const drag = async (step: string, to: number) => {
      const at = await place(step)
      if (at === to) return
      await finger(page, await middle(page, handle(step)), { x: 0, y: (to - at) * 64 }, { steps: 16, wait: 25, hold: 200 }, async () => { if (step === steps[3]) await shot(page, 'phone-order-held') })
      await page.waitForTimeout(600)
      expect(await place(step)).toBe(to)
    }
    const arrange = async (want: string[]) => { for (const [i, step] of want.entries()) await drag(step, i) }
    // The last step first: one in the right place at most.
    await arrange([steps[3], steps[1], steps[0], steps[2]])
    expect(await page.evaluate(() => document.querySelector('[data-lesson-body]')!.scrollTop)).toBe(0)
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(said(page)).toHaveText('1 is in the right place. Have one more go.')
    await shot(page, 'phone-order-checked')
    await arrange(steps)
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(said(page)).toContainText(`Right. ${round.why}`)
    await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport()
    await page.waitForTimeout(400)
    await shot(page, 'phone-order-right')
    expect(sent.played.at(-1)).toBe(round.id)
    expect(unexpected).toEqual([])
  })
})

/** With the mouse: short springs back, long counts; then a step dragged to the top. */
async function mouse(page: Page, context: BrowserContext, name: string) {
  const swipe = await openAt(page, context, 'tec05', 'swipe')
  const cards = swipe.round.cards!
  await shot(page, `${name}-swipe`)
  const drag = async (x: number, wait: number) => {
    const at = await middle(page)
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    for (let i = 1; i <= 10; i++) { await page.mouse.move(at.x + x * i / 10, at.y); await page.waitForTimeout(wait) }
    await page.waitForTimeout(120)
    await page.mouse.up()
  }
  await drag(60, 25)
  await page.waitForTimeout(600)
  await expect(top(page)).toHaveAccessibleName(cards[0].text)
  await drag(cards[0].right ? 170 : -170, 20)
  await expect(said(page)).toContainText(`You were right. ${cards[0].text} ${swipe.round.labels![cards[0].right ? 1 : 0]}. ${cards[0].why}`)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(swipe.unexpected).toEqual([])
}
for (const [width, height, name] of [[1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: cards sort with the mouse`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    await mouse(page, context, name)
  })
}
test('Safari\'s engine: cards sort with the mouse', async ({ baseURL }) => {
  const browser = await webkit.launch()
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } })
  await mouse(await context.newPage(), context, 'webkit')
  await browser.close()
})

test('the arrow keys alone, with reduced motion', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { round } = await openAt(page, context, 'att05', 'swipe')
  // Where the page puts the focus when a round opens after another.
  await page.locator('#round-title').focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('group', { name: /^Swipe right for/ })).toBeFocused()
  await shot(page, 'keyboard-swipe')
  for (const card of round.cards!) {
    await page.keyboard.press(card.right ? 'ArrowRight' : 'ArrowLeft')
    await expect(said(page)).toContainText(card.why)
  }
  await expect(page.getByText('5 of 5', { exact: true })).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#round-title')).toBeFocused()
})

test('order with the up and down keys: the handle keeps the focus', async ({ page, context }) => {
  const { round } = await openAt(page, context, 'att05', 'order')
  const steps = round.steps!, texts = () => page.getByRole('listitem').allInnerTexts()
  for (const [to, step] of steps.entries()) {
    const handle = page.getByRole('button', { name: `Move ${step}` })
    await handle.focus()
    for (let i = 0; i < 4 && (await texts()).findIndex(row => row.includes(step)) > to; i++) {
      await page.keyboard.press('ArrowUp')
      await expect(handle).toBeFocused()
    }
  }
  await page.getByRole('button', { name: 'Check' }).press('Enter')
  await expect(said(page)).toContainText('Right.')
  await expect(page.getByRole('list', { name: round.title })).toBeFocused()
})

// 760 px is where the card's words grow: the narrowest and shortest screens at each size.
for (const [width, height] of [[320, 568], [360, 640], [360, 760], [390, 844], [1440, 900]]) {
  test(`${width} × ${height}: every card's words fit it, with its own question above, and the buttons are in view`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    const { round } = await openAt(page, context, 'tec05', 'swipe')
    expect(await seen(page.getByRole('button', { name: round.labels![1] }))).toBe(true)
    const over = await top(page).evaluate((card, rounds) => {
      const face = card.querySelector('.font-kit') as HTMLElement, q = document.querySelector('#round-title')!, s = document.querySelector('#round-scene p')!
      return rounds.flatMap(r => {
        q.textContent = r.ask!; s.textContent = r.scene![0]
        return r.cards!.filter(c => { face.textContent = c.text; return face.scrollHeight > face.clientHeight || face.scrollWidth > face.clientWidth }).map(c => c.text)
      })
    }, TOPICS.flatMap(t => t.rounds.filter(r => r.type === 'swipe')))
    expect(over).toEqual([])
  })
}

// TRAK-1012: the situation, the question, the card and the whole explanation, with nothing over any of it.
test.describe('a 360 × 640 phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })

  test('the question, the card, the explanation and the buttons are all in view, in every round', async ({ page, context }) => {
    const { round } = await openAt(page, context, 'tac10', 'swipe')
    const question = page.locator('#round-title'), scene = page.getByText(round.scene![0]), [left, right] = round.labels!
    const inView = async () => { for (const el of [scene, question, top(page), said(page).locator('p'), page.getByRole('button', { name: left }), page.getByRole('button', { name: right })]) expect(await seen(el), String(el)).toBe(true) }
    await inView()
    await shot(page, 'small-swipe')
    const wrong = round.cards![0].right ? left : right
    await page.getByRole('button', { name: wrong }).click()
    await expect(said(page)).toContainText('Not this time.')
    await page.waitForTimeout(500)
    await inView()
    await shot(page, 'small-swipe-why')
    // Every round's words, in this one's place: the round never needs to scroll, and the card keeps its smallest height.
    const rounds = TOPICS.flatMap(t => t.rounds.filter(r => r.type === 'swipe'))
    const tall = await page.evaluate(rounds => {
      const q = document.querySelector<HTMLElement>('#round-title')!, s = document.querySelector<HTMLElement>('#round-scene p')!
      const body = document.querySelector<HTMLElement>('[data-lesson-body]')!, note = q.closest('article')!.querySelector<HTMLElement>('[role=status]')!
      const card = note.querySelector<HTMLElement>('.block')!, answer = note.querySelector('b')!, why = answer.nextSibling!.nextSibling!
      const buttons = [...document.querySelectorAll('[data-lesson-foot] button')], label = (b: Element) => [...b.querySelectorAll('*'), b].flatMap(n => [...n.childNodes]).find(n => n.nodeType === 3 && n.textContent!.trim())!
      return rounds.map(r => {
        s.textContent = r.scene![0]; q.textContent = r.ask!; buttons.forEach((b, i) => { label(b).textContent = r.labels![i] })
        const over = r.cards!.map(c => { card.textContent = c.text; answer.textContent = `${r.labels![c.right ? 1 : 0]}.`; why.textContent = c.why; return body.scrollHeight - body.clientHeight })
        return { id: r.id, over: Math.max(...over), wide: buttons.some(b => b.scrollWidth > b.clientWidth) || document.documentElement.scrollWidth > innerWidth }
      })
    }, rounds)
    expect(tall).toHaveLength(60)
    expect(tall.filter(t => t.over > 0 || t.wide)).toEqual([])
  })
})
