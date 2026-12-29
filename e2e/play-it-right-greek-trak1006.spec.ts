import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1006 (Play It Right, new look 14/15, index TRAK-1011): with the app in Greek, a topic's page and its lesson have no
// English in them, on a narrow phone (360 × 780) and a laptop (1440 × 900): all ten kinds of round between six topics,
// played to the end. Nothing scrolls sideways and no word is cut off or split in two. Production build, synthetic intercepted backend.
// The test player is a footballer.
const PLAYER = '97100600-0000-4000-8000-000000000001'
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
interface Round { id: string; type: string; count?: string; cards?: { right: boolean }[] }
interface Words { title?: string; ask?: string; line?: string; words?: string[]; labels?: string[]; options?: { text: string; why: string }[]; why?: string }
const TOPICS = (read('src/lib/library/curriculum.json') as { topics: { id: string; rounds: Round[] }[] }).topics
const GREEK = read('src/lib/library/curriculum.el.json') as { topics: Record<string, { name: string; idea: string }>; rounds: Record<string, Words> }
const UI = read('src/locales/el/playItRight.json') as Record<string, string>
const COMMON = read('src/locales/el/common.json') as Record<string, string>

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@pir1006.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    localStorage.setItem('trak.language', 'el')
  }, { access_token: token, refresh_token: 'synthetic-pir1006-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Γιώργος Καραγκούνης', language: 'el' }],
    '/rest/v1/squad_players': [{ id: 'sq-1006', coach_user_id: 'coach-1006', age_group: 'U16', status: 'active', position: 'Goalkeeper', shirt_number: 10, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: '2009-06-22' },
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Ακαδημία', logo_url: null }],
  }
  const played: string[] = []
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_played' && req.method() === 'GET') return json(played.map(moment_id => ({ moment_id })))
    if (path === '/rest/v1/play_it_right_played') { played.push(req.postDataJSON().moment_id); return route.fulfill({ status: 201, body: '' }) }
    if (path === '/rest/v1/rpc/save_play_it_right_best') return json(req.postDataJSON().p_best)
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** What is wrong with the words on the screen: English ones (seen or read out), a page wider than the screen, words cut off, a word
 *  split over two lines in the big letters. */
const wrong = (page: Page) => page.evaluate(() => {
  // The lesson, or the topic's page without the app's frame around it.
  const root = document.querySelector('[role="dialog"]') ?? document.querySelector('#topic-title')!.closest('article')!.parentElement!
  const read = [(root as HTMLElement).innerText, ...[...root.querySelectorAll('[aria-label]')].map(el => el.getAttribute('aria-label')!)].join('\n')
  const cut = [...root.querySelectorAll<HTMLElement>('*')].filter(el => {
    const { overflowX, overflowY, position } = getComputedStyle(el)
    if (position === 'absolute' && el.offsetWidth <= 1 || !/\p{L}/u.test(el.innerText ?? '')) return false
    return (overflowX === 'hidden' && el.scrollWidth - el.clientWidth > 2) || (['hidden', 'clip'].includes(overflowY) && el.scrollHeight - el.clientHeight > 2)
  }).map(el => `cut off: ${el.innerText.slice(0, 60)}`)
  const split = [...root.querySelectorAll<HTMLElement>('.kit-card, .kit-row')].flatMap(el => {
    const out: string[] = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.textContent!.matchAll(/[\p{L}]+/gu)) {
      const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length)
      if (new Set([...r.getClientRects()].map(b => Math.round(b.top))).size > 1) out.push(`split: ${m[0]}`)
    }
    return out
  })
  const wide = document.documentElement.scrollWidth - window.innerWidth
  return [...(read.replace(/Play It Right|Trak/g, '').match(/[A-Za-z]{2,}/g) ?? []), ...cut, ...split, ...(wide > 0 ? [`${wide}px too wide`] : [])]
})

async function play(page: Page, id: string, shots?: string) {
  const topic = GREEK.topics[id], { rounds } = TOPICS.find(t => t.id === id)!
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const look = async (at: string) => {
    expect(await wrong(page), `${id} ${at}`).toEqual([])
    if (shots) { await page.waitForTimeout(350); await page.screenshot({ path: `test-results/trak1006-${shots}-${id}-${at}.png` }) }
  }
  await page.goto(`/player/development/play-it-right/topic/${id}`)
  await expect(page.getByRole('heading', { name: topic.name, level: 2 })).toBeVisible({ timeout: 15_000 })
  await look('0-page')
  await button(UI.playTopic).click()
  for (const [i, { id: roundId, type, count, cards }] of rounds.entries()) {
    const round = GREEK.rounds[roundId], name = `${i + 1}-${type}`
    await expect(page.locator('#round-title')).toContainText(type === 'do' ? UI.nowTry : type === 'swipe' ? round.ask! : round.title ?? round.line!.split('___')[0].trim())
    await look(name)
    if (type === 'know') { await button(UI.iKnow).click(); continue }
    if (type === 'do') {
      if (count) { await button(UI.counted).click(); await look(`${name}-count`); await button(UI.oneMore).click(); await button(UI.save).click() }
      await look(`${name}-end`)
      await button(COMMON.done).or(button(UI.done)).first().click()
      continue
    }
    if (type === 'swipe') for (const card of cards!) await button(round.labels![card.right ? 1 : 0]).click()
    else if (type === 'fill') { await button(round.words![1]).click(); await button(round.words![0]).click() }
    else if (type === 'order') { for (let n = 0; n < 2 && await button(UI.check).isVisible(); n++) await button(UI.check).click() }
    else if (type === 'guess') await button(UI.lockIn).click()
    else {
      if (type === 'clock') await button(UI.ready).click()
      const text = round.options![1].text
      await (type === 'pitch' ? page.getByRole('button', { name: `2. ${text}` }).or(page.getByRole('button', { name: text })).first() : button(text)).click()
      await expect(page.getByText(round.options![0].why).first()).toBeVisible()
    }
    await expect(button(UI.nextRound)).toBeInViewport()
    // The finished line is one whole sentence.
    if (type === 'fill') await expect(page.locator('#round-title')).toHaveText(round.line!.replace('___', round.words![0]))
    await look(`${name}-after`)
    await button(UI.nextRound).click()
  }
  await expect(page.getByRole('dialog').getByText(topic.idea)).toBeVisible()
  await look('end')
}

// Between them every kind: clock, swipe, call, fill, do; answer back; know this; put in order; the spot; the guess.
const SIX = ['tec05', 'att03', 'att17', 'tac05', 'phy08', 'att05']
for (const [width, height, name] of [[360, 780, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${name}: six topics in Greek, Start to Done, with no English and nothing cut off`, async ({ page, context }) => {
    test.setTimeout(120_000)
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    for (const id of SIX) await play(page, id, name)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
