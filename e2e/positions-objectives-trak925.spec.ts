import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-925 (Coach reimagined 4/6): "Player positions and objectives" on the season plan. The dark pitch, one stack per
// line; a stack fans out into chips and picks its first player, whose card shows each objective with its progress, the
// pencil to the objectives editor and Open player. Escape or a tap on the pitch folds it back. Sideways from a laptop,
// upright on a phone with the chips and card under it. The section's pencil opens the picked line's pop-up, and Home's
// ?player= arrives with that player picked. A phone, a laptop and a 27-inch, in English and Greek. Production build,
// synthetic intercepted backend.
const coachId = '97925000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const SQUAD: [string, string | null][] = [
  ['Iker Casillas', 'Goalkeeper'], ['Paolo Maldini', 'Defender'], ['Alessandro Nesta', 'Defender'], ['Andrea Pirlo', 'Midfielder'],
  ['Xavi Hernandez', 'Midfielder'], ['Andres Iniesta', 'Midfielder'], ['Thierry Henry', 'Attacker'], ['Ronaldo Nazario', 'Attacker'],
  ['Francesco Totti', null],
]

async function open(page: Page, context: BrowserContext, width: number, height: number, language: 'en' | 'el', address = '/coach/season-plan') {
  const unexpected: string[] = [], saves: Row[] = [], patches: Row[] = []
  const players: Row[] = SQUAD.map(([name, position], i) => ({
    id: `sq-${i + 1}`, coach_user_id: coachId, player_name: name, position, age_group: 'U16', shirt_number: i + 1, status: 'active',
    linked_player_id: `child-${i + 1}`, created_at: '2026-10-01T08:00:00Z',
  }))
  let plan: Row = { id: 'plan-1', squad: 'U16', starts_on: '2026-09-01', ends_on: '2027-05-30', eval_every: '4w', shared_eval_every: '4w',
    shared_at: '2026-09-01T08:00:00Z', last_shared_at: '2026-09-01T08:00:00Z', positions_known: 'yes', unshared_parts: [], unshared_players: [] }
  const objectives: Row[] = [
    { id: 'so-1', plan_id: 'plan-1', place: 1, title: 'Win it back within 5 seconds', looks_like: 'The nearest three press the moment we lose it.', phase: 'transition', status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null },
    { id: 'so-2', plan_id: 'plan-1', place: 2, title: 'Play through the middle', looks_like: 'Show between the lines and play forward.', phase: 'in_possession', status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null },
  ]
  const held: Row[] = [
    { id: 'po-1', squad_player_id: 'sq-4', title: 'Finds Henry with the early pass', source: 'own', season_objective_id: null, created_at: '2026-09-01T08:00:00Z', status: 'open', retired_at: null },
    { id: 'po-2', squad_player_id: 'sq-4', title: 'Switches play under pressure', source: 'own', season_objective_id: null, created_at: '2026-09-01T08:00:00Z', status: 'open', retired_at: null },
  ]
  const user = { id: coachId, email: 'coach@plan925.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-plan925-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Synthetic Coach', language }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-925', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'season_plan'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/save_player_position_and_roles') {
      const body = req.postDataJSON()
      saves.push(body)
      const row = players.find(p => p.id === body.p_squad_player_id)!
      row.position = body.p_position
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/season_plans' && method === 'PATCH') {
      const body = req.postDataJSON()
      patches.push(body)
      plan = { ...plan, ...body, unshared_parts: ['evaluation'] }
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/season_objectives' && method === 'GET') return json(objectives)
    // Pirlo holds two objectives, one rated On track and one not rated yet; everyone else holds none.
    if (path === '/rest/v1/player_objectives' && method === 'GET') return json(held)
    if (path === '/rest/v1/objective_progress' && method === 'GET') return json([{ player_objective_id: 'po-1', status: 'on_track', season_evaluations: { due_on: '2026-11-29' } }])
    // Every other read is empty: this is about the season plan's page, not the rest of the app.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.setViewportSize({ width, height })
  await page.goto(address)
  return { unexpected, saves, patches }
}

const WORDS = {
  en: { section: 'Player positions and objectives', pitch: 'Positions', mid: 'Midfielders', gk: 'Goalkeepers', def: 'Defenders', att: 'Attackers',
    onTrack: 'On track', unrated: 'Not rated yet', none: 'No objective yet', edit: (n: string) => `Edit ${n}'s objectives`, open: 'Open player',
    editPositions: 'Edit positions', noPosition: 'No position yet (1)' },
  el: { section: 'Θέσεις και στόχοι παικτών', pitch: 'Θέσεις', mid: 'Μέσοι', gk: 'Τερματοφύλακες', def: 'Αμυντικοί', att: 'Επιθετικοί',
    onTrack: 'Σε καλό δρόμο', unrated: 'Χωρίς βαθμολογία ακόμα', none: 'Χωρίς στόχο ακόμα', edit: (n: string) => `Επεξεργασία στόχων: ${n}`, open: 'Άνοιγμα παίκτη',
    editPositions: 'Επεξεργασία θέσεων', noPosition: 'Χωρίς θέση ακόμα (1)' },
} as const
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const inside = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.width <= b.x + b.width + 1 && a.y + a.height <= b.y + b.height + 1

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en']] as const) {
  test(`TRAK-925: positions and objectives at ${width} px (${language}): pick a line, a player, edit, fold`, async ({ page, context }, testInfo) => {
    const w = WORDS[language]
    const laptop = width >= 1024
    const { unexpected } = await open(page, context, width, height, language)
    const section = page.getByRole('region', { name: w.section })
    await expect(section).toBeVisible()
    const pitch = section.getByRole('group', { name: w.pitch, exact: true })
    for (const line of [`${w.att} (2)`, `${w.mid} (3)`, `${w.def} (2)`, `${w.gk} (1)`]) await expect(pitch.getByRole('button', { name: line, exact: true })).toBeVisible()
    await expect(section.getByRole('region', { name: w.noPosition })).toBeVisible()
    await expect(page.locator('[data-chip]')).toHaveCount(0)
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`925-closed-${width}-${language}.png`), fullPage: true })

    // A line fans out, its first player (by name) picked, with focus on them.
    const mid = pitch.getByRole('button', { name: `${w.mid} (3)`, exact: true })
    await mid.click()
    const fan = section.locator('[data-chips]')
    await expect(fan).toHaveAttribute('aria-label', w.mid)
    const chips = fan.locator('[data-chip]')
    await expect(chips).toHaveCount(3)
    expect(await chips.evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual(['Andrea Pirlo', 'Andres Iniesta', 'Xavi Hernandez'])
    await expect(chips.first()).toHaveAttribute('aria-pressed', 'true')
    await expect(chips.first()).toBeFocused()
    const card = section.getByRole('region', { name: 'Andrea Pirlo' })
    await expect(card).toContainText('Finds Henry with the early pass')
    await expect(card).toContainText(w.onTrack)
    await expect(card).toContainText('Switches play under pressure')
    await expect(card).toContainText(w.unrated)
    // From a laptop the chips sit where the stack was, inside the pitch, and the card beside them; on a phone the lit
    // stack stays on the pitch and the chips and card come under it.
    const [pitchBox, chipsBox, cardBox] = await Promise.all([pitch.boundingBox(), fan.boundingBox(), card.boundingBox()])
    if (laptop) {
      await expect(mid).toBeHidden()
      expect(inside(chipsBox!, pitchBox!)).toBe(true)
      expect(inside(cardBox!, pitchBox!)).toBe(true)
      expect(cardBox!.x + cardBox!.width <= chipsBox!.x || cardBox!.x >= chipsBox!.x + chipsBox!.width).toBe(true)
    } else {
      await expect(mid).toBeVisible()
      await expect(mid).toHaveAttribute('aria-expanded', 'true')
      expect(chipsBox!.y).toBeGreaterThanOrEqual(pitchBox!.y + pitchBox!.height)
      expect(cardBox!.y).toBeGreaterThanOrEqual(chipsBox!.y + chipsBox!.height)
    }
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`925-picked-${width}-${language}.png`), fullPage: !laptop })

    // Another chip, another card; the pencil opens their objectives.
    await chips.nth(2).click()
    const xavi = section.getByRole('region', { name: 'Xavi Hernandez' })
    await expect(xavi).toContainText(w.none)
    await xavi.getByRole('button', { name: w.edit('Xavi Hernandez') }).click()
    const sheet = page.getByRole('dialog', { name: /Xavi/ })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`925-editor-${width}-${language}.png`) })
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(xavi).toBeVisible()

    // The section's pencil opens the picked line's pop-up; closing it keeps the pick.
    const pencil = section.getByRole('button', { name: w.editPositions })
    await pencil.click()
    const line = page.getByRole('dialog', { name: w.mid })
    await expect(line).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(line).toHaveCount(0)
    await expect(pencil).toBeFocused()
    await expect(xavi).toBeVisible()

    // Escape folds it back, focus on the line's stack.
    await chips.nth(2).focus()
    await page.keyboard.press('Escape')
    await expect(page.locator('[data-chip]')).toHaveCount(0)
    await expect(xavi).toHaveCount(0)
    await expect(mid).toBeFocused()

    // A tap on the pitch away from the stacks folds it too.
    await pitch.getByRole('button', { name: `${w.def} (2)`, exact: true }).click()
    await expect(section.getByRole('region', { name: 'Alessandro Nesta' })).toBeVisible()
    await pitch.click({ position: laptop ? { x: pitchBox!.width / 2, y: 20 } : { x: 20, y: pitchBox!.height / 2 } })
    await expect(page.locator('[data-chip]')).toHaveCount(0)

    // Open player goes to their page.
    await pitch.getByRole('button', { name: `${w.att} (2)`, exact: true }).click()
    await section.getByRole('region', { name: 'Ronaldo Nazario' }).getByRole('button', { name: w.open }).click()
    await expect(page).toHaveURL(/\/coach\/squad\/player\/sq-8$/)
    expect(unexpected).toEqual([])
  })
}

test('TRAK-925: with no line picked the pencil opens Goalkeepers, and Home\'s ?player= arrives with that player picked', async ({ page, context }) => {
  const { unexpected } = await open(page, context, 1440, 900, 'en', '/coach/season-plan?player=sq-7')
  const section = page.getByRole('region', { name: WORDS.en.section })
  await expect(section.getByRole('region', { name: 'Thierry Henry' })).toBeVisible()
  await expect(section.locator('[data-chip="sq-7"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(section.locator('[data-chip="sq-7"]')).toBeFocused()
  await expect(page).toHaveURL(/\/coach\/season-plan$/)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-chip]')).toHaveCount(0)
  await section.getByRole('button', { name: WORDS.en.editPositions }).click()
  await expect(page.getByRole('dialog', { name: WORDS.en.gk })).toBeVisible()
  expect(unexpected).toEqual([])
})
