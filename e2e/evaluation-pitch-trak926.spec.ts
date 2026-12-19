import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-926 (Coach reimagined 5/6, Imad 19 Dec): a match's Player evaluation as the mockup draws it. The steps as three
// thin lines; the 4-3-3 as it locked at kick-off, portrait on a phone and attacking right from a laptop; the bench under
// it (two came on, two unused); "5 of 13 done" with a segment each; and one panel beside the pitch (under it on a phone).
// The coach answers Ramos from the pitch and Nesta from the bench, "Next: <name>" saves the draft each time, and the
// count reaches 7 of 13. Production build, synthetic backend; test people are named after footballers.
test.use({ timezoneId: 'Asia/Dubai' })

const COACH = '97926000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
// Slots 1–11 of a 4-3-3, then the bench: Nesta and Hernandez came on, Courtois and Valverde didn't.
const SQUAD = ['Iker Casillas', 'Paolo Maldini', 'Alessandro Costacurta', 'Sergio Ramos', 'Gerard Pique', 'Kily Gonzalez', 'Sergio Busquets',
  'Luka Modric', 'Alessandro Del Piero', 'Cristiano Ronaldo', 'Antoine Griezmann', 'Alessandro Nesta', 'Javier Hernandez', 'Thibaut Courtois', 'Federico Valverde']
const DONE = [1, 2, 3, 7, 8] // already answered in the saved draft, by shirt

async function open(page: Page, context: BrowserContext, width: number, height: number, language: 'en' | 'el') {
  const unexpected: string[] = [], errors: string[] = [], saves: Row[] = []
  page.on('pageerror', error => errors.push(error.message))
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
  const game = { id: 'm-926', coach_user_id: COACH, squad: 'U18', title: 'vs Desert Falcons', event_type: 'match', published: true, status: 'scheduled',
    starts_at: `${yesterday}T06:00:00Z`, ends_at: `${yesterday}T07:30:00Z`, event_date: yesterday, start_time: '10:00:00', end_time: null, meet_time: null,
    opponent: 'Desert Falcons', home_away: 'home', venue: 'Trak Test Pitch', competition: 'league', kit: null, kit_snapshot: null, family_note: null,
    notes: null, series_id: null, training_themes: [], cancel_reason: null, source: 'manual', organization_id: 'org-926' }
  const players = SQUAD.map((name, i) => ({ id: `sq-${i + 1}`, coach_user_id: COACH, player_name: name, position: i ? 'Defender' : 'Goalkeeper',
    age_group: 'U18', shirt_number: i + 1, status: 'active', linked_player_id: null, created_at: '2026-09-01T08:00:00Z' }))
  const plan = { event_id: 'm-926', strength: 'similar', their_formation: '4-4-2', key_players: [], scouting: '', format: 11, formation: '4-3-3',
    goals: [{ title: 'Win it back within 5 seconds', looks_like: '' }, { title: 'Play through the middle', looks_like: '' }],
    created_at: '2026-12-15T09:00:00Z', updated_at: '2026-12-15T09:00:00Z' }
  const lineUp = SQUAD.slice(0, 11).map((_, i) => ({ event_id: 'm-926', squad_player_id: `sq-${i + 1}`, role: 'starter', slot: i + 1, note: '',
    job: i === 3 ? 'Step into midfield the moment we lose it, and organise the back line at corners.' : 'Do the simple thing well.',
    context: i === 3 ? ['captain'] : [], expectation: i === 3 ? 'stretch' : 'usual' }))
  let draft = {
    evaluation: { event_id: 'm-926', our_score: 2, their_score: 1, goals: [{ scorer: null, assist: null }, { scorer: null, assist: null }], how_they_scored: '',
      plan_worked: ['worked', 'partly'], saved_at: `${yesterday}T09:00:00Z`, published_at: null },
    players: players.map((p, i) => ({ squad_player_id: p.id, played: i < 13, did_job: DONE.includes(i + 1) ? 'yes' : null,
      against_expectation: DONE.includes(i + 1) ? 'met' : null, started_for: null, line: null, moved_to: [], started: null })),
  }
  const user = { id: COACH, email: 'coach@eval926.test', email_confirmed_at: '2026-09-01T00:00:00Z', created_at: '2026-09-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-eval926-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', headers: { 'content-range': '0-0/1' },
      body: JSON.stringify(single && Array.isArray(rows) ? rows[0] ?? null : rows) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson', language }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-926', coach_role: 'Head Coach', team: 'U18' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-926', name: 'Trak Test Academy', logo_url: null }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/coach_calendar_events') return json([game])
    if (path === '/rest/v1/game_plans') return json([plan])
    if (path === '/rest/v1/game_plan_players') return json(lineUp)
    if (path === '/rest/v1/game_shares') return json([{ event_id: 'm-926', shared_at: '2026-12-16T09:00:00Z', talked: false }])
    if (path === '/rest/v1/game_evaluations') return json([draft.evaluation])
    if (path === '/rest/v1/game_evaluation_players') return json(draft.players)
    if (path === '/rest/v1/game_evaluation_notes') return json([])
    // As save_game_evaluation keeps it: what was sent, and an answer not given stays empty.
    if (path === '/rest/v1/rpc/save_game_evaluation') {
      const body = req.postDataJSON() as { p_players: { id: string; played: boolean; did_job?: string | null; against_expectation?: string | null }[] }
      saves.push(body)
      draft = { ...draft, players: body.p_players.map(p => ({ squad_player_id: p.id, played: p.played, did_job: p.did_job ?? null,
        against_expectation: p.against_expectation ?? null, started_for: null, line: null, moved_to: [], started: null })) }
      return json(new Date().toISOString())
    }
    if (path === '/storage/v1/object/sign/player-pictures') return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty: this is about the evaluation.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.setViewportSize({ width, height })
  await page.goto('/coach/matches/m-926?tab=evaluation')
  return { unexpected, errors, saves }
}

const WORDS = {
  en: { players: 'Player evaluation', steps: ['Result', 'Player evaluation', 'Publish'], evaluation: 'Evaluation', pitch: '4-3-3, the line-up at kick-off',
    bench: 'Bench', cameOn: 'Came on', unused: 'Unused', done: (name: string) => `${name}, done`, of: (n: number) => `${n} of 13`, where: 'Defender, captain',
    level: 'Expected level: Stretch', didJob: 'Did the job?', against: 'Against expectation', yes: 'Yes', met: 'Met', partly: 'Partly', above: 'Above', na: 'N/A',
    note: 'Note', next: (name: string) => `Next: ${name}`, nextPlayers: 'Next: Player evaluation', nextPublish: 'Next: Publish' },
  el: { players: 'Αξιολόγηση παικτών', steps: ['Αποτέλεσμα', 'Αξιολόγηση παικτών', 'Δημοσίευση'], evaluation: 'Αξιολόγηση', pitch: '4-3-3, η ενδεκάδα στην έναρξη',
    bench: 'Πάγκος', cameOn: 'Μπήκε', unused: 'Δεν μπήκε', done: (name: string) => `${name}, αξιολογήθηκε`, of: (n: number) => `${n} από 13`,
    where: 'Αμυντικός, αρχηγός', level: 'Αναμενόμενο επίπεδο: Πρόκληση', didJob: 'Έκανε τον ρόλο του;', against: 'Σε σχέση με την προσδοκία', yes: 'Ναι',
    met: 'Όπως αναμενόταν', partly: 'Εν μέρει', above: 'Πάνω', na: 'Δ/Ε', note: 'Σημείωση', next: (name: string) => `Επόμενο: ${name}`,
    nextPlayers: 'Επόμενο: Αξιολόγηση παικτών', nextPublish: 'Επόμενο: Δημοσίευση' },
} as const
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en']] as const) {
  test(`TRAK-926: player evaluation at ${width} px (${language}): the pitch, the bench, two answers and the count`, async ({ page, context }, testInfo) => {
    const W = WORDS[language]
    const { unexpected, errors, saves } = await open(page, context, width, height, language)
    await page.getByRole('button', { name: W.nextPlayers }).click()

    // The steps: three thin lines with their labels, the open one current; no numbers or circles.
    const steps = page.getByRole('list', { name: W.evaluation, exact: true })
    await expect(steps.getByRole('button')).toHaveText([...W.steps])
    await expect(steps.getByRole('button', { name: W.players })).toHaveAttribute('aria-current', 'step')

    // The pitch as it locked: eleven faces, five ticked, Ramos (the first still to do) open.
    const pitch = page.getByRole('group', { name: W.pitch })
    await expect(pitch.getByRole('button')).toHaveCount(11)
    await expect(pitch.locator('[data-mark="done"]')).toHaveCount(5)
    await expect(pitch.getByRole('button', { name: W.done('Iker Casillas') })).toBeVisible()
    const ramos = pitch.getByRole('button', { name: 'Sergio Ramos', exact: true })
    await expect(ramos).toHaveAttribute('aria-pressed', 'true')
    await expect(ramos.getByText('Ramos', { exact: true })).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    // A two-word surname stays whole under the face.
    await expect(pitch.getByText('Del Piero', { exact: true })).toBeVisible()
    // On a phone the pitch runs top to bottom; from a laptop up, left to right.
    const pitchBox = (await pitch.boundingBox())!
    expect(width < 1024 ? pitchBox.height > pitchBox.width : pitchBox.width > pitchBox.height).toBe(true)

    // The bench: who came on opens, the unused are dimmed and can't.
    const bench = page.getByRole('heading', { name: W.bench, exact: true }).locator('..')
    await expect(bench.getByRole('button', { name: `Alessandro Nesta, ${W.cameOn}` })).toBeEnabled()
    await expect(bench.getByRole('button', { name: `Thibaut Courtois, ${W.unused}` })).toBeDisabled()
    await expect(bench.getByRole('button', { name: `Federico Valverde, ${W.unused}` })).toBeDisabled()
    const progress = page.getByText(W.of(5), { exact: true }).locator('xpath=ancestor::p[1]')
    await expect(progress.locator('i')).toHaveCount(13)
    await expect(progress.locator('i.bg-brand')).toHaveCount(5)

    // Ramos's panel: kit number and name, where he played, the job and the level as plain text, nothing chosen yet.
    const panel = page.getByRole('heading', { level: 3, name: /Sergio Ramos/ }).locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]')
    await expect(panel.getByRole('heading', { level: 3 })).toHaveText('4Sergio Ramos')
    await expect(panel.getByText(W.where, { exact: true })).toBeVisible()
    await expect(panel.getByText(/^Step into midfield/)).toBeVisible()
    await expect(panel.getByText(W.level, { exact: true })).toBeVisible()
    for (const radio of await panel.getByRole('radio').all()) await expect(radio).not.toBeChecked()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`evaluation-${width}-${language}-start.png`) })

    // Answer Ramos from the pitch: pine marks only the chosen answer.
    await panel.getByRole('group', { name: W.didJob }).getByText(W.yes, { exact: true }).click()
    await panel.getByRole('group', { name: W.against }).getByText(W.met, { exact: true }).click()
    const brand = await page.evaluate(() => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--t-brand').trim().split(/\s+/).join(', ')})`)
    await expect(panel.getByRole('group', { name: W.didJob }).locator('label').filter({ hasText: W.yes })).toHaveCSS('background-color', brand)
    await expect(panel.getByRole('group', { name: W.didJob }).locator('label').filter({ hasText: W.partly })).not.toHaveCSS('background-color', brand)
    await expect(page.getByText(W.of(6), { exact: true })).toBeVisible()
    await expect(pitch.getByRole('button', { name: W.done('Sergio Ramos') })).toBeVisible()
    // Next saves the draft and opens the next player still to do.
    await panel.getByRole('button', { name: W.next('Pique') }).click()
    await expect.poll(() => saves.length).toBe(1)
    expect((saves[0].p_players as Row[]).find(p => p.id === 'sq-4')).toMatchObject({ played: true, did_job: 'yes', against_expectation: 'met' })
    await expect(pitch.getByRole('button', { name: 'Gerard Pique', exact: true })).toHaveAttribute('aria-pressed', 'true')

    // Answer Nesta from the bench, with a note. He has no job, so "Did the job?" is N/A and one answer is enough.
    await bench.getByRole('button', { name: `Alessandro Nesta, ${W.cameOn}` }).click()
    const nesta = page.getByRole('heading', { level: 3, name: /Alessandro Nesta/ }).locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]')
    await expect(nesta.getByText(W.cameOn, { exact: true })).toBeVisible()
    await expect(nesta.getByRole('group', { name: W.didJob })).toHaveCount(0)
    await expect(nesta.getByText(W.na, { exact: true })).toBeVisible()
    await nesta.getByRole('group', { name: W.against }).getByText(W.above, { exact: true }).click()
    await nesta.getByRole('textbox', { name: W.note }).fill('Read every ball over the top.')
    await expect(page.getByText(W.of(7), { exact: true })).toBeVisible()
    await expect(page.getByText(W.of(7), { exact: true }).locator('xpath=ancestor::p[1]').locator('i.bg-brand')).toHaveCount(7)
    await expect(bench.locator('[data-mark="done"]')).toHaveCount(1)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`evaluation-${width}-${language}-answered.png`), fullPage: true })
    await nesta.getByRole('button', { name: W.next('Hernandez') }).click()
    await expect.poll(() => saves.length).toBe(2)
    expect((saves[1].p_players as Row[]).find(p => p.id === 'sq-12')).toMatchObject({ played: true, did_job: null, against_expectation: 'above', note: 'Read every ball over the top.' })

    // The panel sits beside the pitch from a laptop up, under the bench on a phone; the phone's bench scrolls sideways.
    const hernandez = page.getByRole('heading', { level: 3, name: /Javier Hernandez/ }).locator('xpath=ancestor::div[contains(@class, "rounded-2xl")][1]')
    const panelBox = (await hernandez.boundingBox())!, benchBox = (await bench.boundingBox())!
    if (width < 1024) {
      expect(panelBox.y).toBeGreaterThan(benchBox.y + benchBox.height)
      expect(await bench.getByRole('list').evaluate(list => list.scrollWidth > list.clientWidth)).toBe(true)
    } else expect(panelBox.x).toBeGreaterThan(pitchBox.x + pitchBox.width)
    // The bottom bar: Back and Next: Publish.
    await expect(page.getByRole('button', { name: W.nextPublish })).toHaveCount(1)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
