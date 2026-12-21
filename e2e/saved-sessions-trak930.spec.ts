import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-930 (Coach reimagined Drills 2/3, 19 Dec mockup): saved sessions on Training › Drills. A coach builds a session
// to reuse (New session), names and saves it, builds it again with the pencil (Updated), deletes it and brings it back
// with Undo, then uses it for a training: one with no plan at once (the builder opens on it, the next training), one
// with a plan only after "Replace <day>'s plan", and Undo puts that plan back. Save for later in the training's builder
// keeps a copy and leaves the training's plan alone. English at 390 and 1,440 px, Greek at 2,560 px.
// Production build, synthetic intercepted backend; test people are named after footballers.
test.use({ timezoneId: 'Asia/Dubai' })

const COACH = '97293000-0000-4000-8000-000000000001'
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
function training(id: string, days: number, hhmm: string, title: string) {
  const date = new Date(Date.now() + 4 * 60 * MINUTE + days * DAY).toISOString().slice(0, 10)
  const starts = Date.parse(`${date}T${hhmm}:00+04:00`)
  return {
    id, coach_user_id: COACH, squad: 'U16', title, event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + 90 * MINUTE).toISOString(), event_date: date,
    start_time: `${hhmm}:00`, venue: 'Pitch 2', organization_id: 'org-930', family_note: null,
  }
}
const TRAININGS = [training('t-next', 2, '18:00', 'Before AEK U16 on Saturday'), training('t-later', 5, '18:00', 'Receiving under pressure')]
// Receiving under pressure is planned already; one of its drills is the coach's own (still there).
const PLANNED = [
  { position: 1, name: 'Warm-up: rondos 4v1', minutes: 15, how: '', tell: '', area: '10 × 10 m', numbers: '', direction: '', targets: '',
    conditions: '', source: 'drill', drill_id: 'd-1', library_session: null, part: 'Warm-up', part_type: 'warmup' },
  { position: 2, name: 'Pressing on the trigger', minutes: 25, how: '', tell: '', area: '30 × 40 m', numbers: '6v6', direction: '',
    targets: '', conditions: '', source: 'own', drill_id: null, library_session: null, part: 'Pressing', part_type: 'rondo' },
]
const players = ['Thierry Henry', 'Patrick Vieira', 'Robert Pires', 'Dennis Bergkamp', 'Sol Campbell', 'Ashley Cole', 'Freddie Ljungberg',
  'Jens Lehmann', 'Lauren Bisan-Etame', 'Kolo Toure', 'Gilberto Silva', 'Edu Gaspar', 'Jose Antonio Reyes', 'Pascal Cygan']
  .map((name, i) => ({ id: `sq-${i + 1}`, coach_user_id: COACH, player_name: name, position: 'Midfielder', age_group: 'U16', shirt_number: i + 1,
    status: 'active', linked_player_id: null, created_at: '2026-10-01T08:00:00Z' }))

type Row = Record<string, unknown>
async function backend(context: BrowserContext, unexpected: string[]) {
  const plans = new Map<string, Row[]>([['t-later', PLANNED]])
  const sessions: Row[] = []
  const user = { id: COACH, email: 'coach@sessions930.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-sessions930-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    const value = (key: string) => url.searchParams.get(key)
    const matches = (key: string) => {
      const v = value(key)
      const wanted = v?.startsWith('in.(') ? v.slice(4, -1).split(',') : v ? [v.slice(3)] : null
      return (id: string) => !wanted || wanted.includes(id)
    }
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Arsène Wenger' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-930', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-930', name: 'Rehearsal FC', logo_url: null }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    if (path === '/rest/v1/coach_calendar_events') return json(TRAININGS.filter(t => matches('id')(t.id)))
    if (path === '/rest/v1/training_plans') return json([...plans.keys()].filter(matches('event_id')).map(event_id => ({ event_id, updated_at: '2026-12-20T10:00:00Z', note: '' })))
    if (path === '/rest/v1/training_plan_practices') {
      return json([...plans].filter(([id]) => matches('event_id')(id)).flatMap(([event_id, rows]) => rows.map(row => ({ event_id, ...row }))))
    }
    if (path === '/rest/v1/rpc/save_training_plan') {
      const { p_event_id, p_practices } = req.postDataJSON() as { p_event_id: string; p_practices: Row[] }
      plans.set(p_event_id, p_practices.map(({ save_to_drills: _s, ...p }, i) => ({ ...p, position: i + 1 })))
      return route.fulfill({ status: 204, body: '' })
    }
    // The coach's own drill in Tuesday's plan is still there.
    if (path === '/rest/v1/coach_drills') return json(['d-1'].filter(matches('id')).map(id => ({ id })))
    // DB17: the coach's saved sessions, newest first.
    if (path === '/rest/v1/coach_saved_sessions') {
      if (method === 'GET') return json([...sessions].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))))
      if (method === 'POST') {
        const row = req.postDataJSON() as Row
        const kept = { id: `ss-${sessions.length + 1}`, created_at: new Date(Date.now() + sessions.length).toISOString(), ...row }
        sessions.push(kept)
        return json({ id: kept.id }, 201)
      }
      const id = value('id')!.slice(3), at = sessions.findIndex(s => s.id === id)
      if (method === 'PATCH') { Object.assign(sessions[at], req.postDataJSON()); return json({ id }) }
      if (method === 'DELETE') { sessions.splice(at, 1); return route.fulfill({ status: 204, body: '' }) }
    }
    if (path.startsWith('/rest/v1/')) return json(method === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, language] of [[390, 844, 'en'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  const el = language === 'el'
  const w = el
    ? { build: 'Φτιάξτε μια προπόνηση', reuse: 'Για μελλοντική χρήση', newOne: 'Νέα προπόνηση', name: 'Δώστε όνομα στην προπόνηση',
        nameFirst: 'Δώστε πρώτα όνομα στην προπόνηση', saveLater: 'Αποθήκευση για αργότερα', savedLater: (n: string) => `Αποθηκεύτηκε για αργότερα: «${n}»`,
        updated: (n: string) => `Ενημερώθηκε: «${n}»`, deleted: (n: string) => `Διαγράφηκε: «${n}»`, saved: 'Αποθηκευμένες προπονήσεις', edit: (n: string) => `Επεξεργασία: ${n}`,
        bin: (n: string) => `Διαγραφή: ${n}`, use: (n: string) => `Χρήση: «${n}»`, which: 'Για ποια προπόνηση;', useFor: (d: string) => `Χρήση για ${d}`,
        replace: (d: string) => `Αντικατάσταση πλάνου (${d})`, has: (d: string, n: string) => `Η προπόνηση (${d}) έχει ήδη πλάνο. Με την «${n}» αντικαθίσταται.`,
        now: (n: string, d: string) => `Η «${n}» είναι τώρα το πλάνο της προπόνησης (${d})`, undo: 'Αναίρεση', add: 'Προσθήκη', notSaved: 'Δεν αποθηκεύτηκε',
        next: 'Επόμενη προπόνηση', close: 'Κλείσιμο', save: 'Αποθήκευση', savedWord: 'Αποθηκεύτηκε', parts: 'Τα μέρη της προπόνησης',
        drills: { warm: 'Ζέσταμα σε κίνηση', pass: 'Πάσα και ακολουθώ', keep: 'Κράτα τη μπάλα' } }
    : { build: 'Build a session', reuse: 'To reuse later', newOne: 'New session', name: 'Name this session', nameFirst: 'Name the session first',
        saveLater: 'Save for later', savedLater: (n: string) => `Saved for later: “${n}”`, updated: (n: string) => `Updated “${n}”`, deleted: (n: string) => `Deleted “${n}”`,
        saved: 'Saved sessions', edit: (n: string) => `Edit ${n}`, bin: (n: string) => `Delete ${n}`, use: (n: string) => `Use “${n}”`, which: 'For which training?',
        useFor: (d: string) => `Use for ${d}`, replace: (d: string) => `Replace ${d}'s plan`, has: (d: string, n: string) => `${d} already has a plan. Using “${n}” replaces it.`,
        now: (n: string, d: string) => `“${n}” is now ${d}'s plan`, undo: 'Undo', add: 'Add', notSaved: 'Not saved', next: 'Next training',
        close: 'Close the builder', save: 'Save', savedWord: 'Saved', parts: 'The session\'s parts',
        drills: { warm: 'Moving warm-up', pass: 'Pass and follow', keep: 'Keep the ball' } }
  const weekday = (date: string) => new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(`${date}T12:00:00Z`))
  const [nextDay, laterDay] = TRAININGS.map(t => weekday(t.event_date))
  const toast = (page: Page, text: string) => page.locator('[data-sonner-toast]').filter({ hasText: text })

  test(`TRAK-930: a saved session: build, save, edit, delete and Undo, then Use and Undo at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    test.setTimeout(90_000)
    if (el) await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const kept: { method: string; body: Row | null }[] = [], plansSent: { p_event_id: string; p_practices: Row[] }[] = []
    page.on('request', req => {
      if (req.url().includes('/rest/v1/coach_saved_sessions') && req.method() !== 'GET') kept.push({ method: req.method(), body: req.postDataJSON() as Row | null })
      if (req.url().endsWith('/rest/v1/rpc/save_training_plan')) plansSent.push(req.postDataJSON())
    })
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/training/drills')

    // Closed: no saved sessions yet, and the second way in.
    const start = page.getByRole('region', { name: w.build })
    const reuse = start.getByRole('button', { name: new RegExp(w.reuse) })
    await expect(reuse).toContainText(w.newOne)
    await expect(page.getByRole('heading', { name: new RegExp(`^${w.saved}`) })).toHaveCount(0)

    // New session: a name where the date was; Save for later is off until something is planned, and asks for a name.
    await reuse.click()
    await expect(page).toHaveURL(/[?&]build=later/)
    const panel = page.getByRole('region', { name: w.reuse })
    const saveLater = panel.getByRole('button', { name: w.saveLater })
    await expect(saveLater).toBeDisabled()
    const add = (name: string) => page.getByRole('button', { name: `${w.add}: ${name}`, exact: true }).click()
    await add(w.drills.warm)
    await add(w.drills.pass)
    await expect(panel.locator('.font-kit')).toHaveText('35')
    await saveLater.click()
    await expect(toast(page, w.nameFirst)).toBeVisible()
    const name = panel.getByRole('textbox', { name: w.name })
    await expect(name).toBeFocused()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`930-new-session-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Unsaved, it waits on its card while the app is open.
    await panel.getByRole('button', { name: w.close }).click()
    await expect(reuse).toContainText(`${w.notSaved}, 35`)
    await reuse.click()
    await expect(panel.getByRole('list', { name: w.parts })).toContainText(w.drills.pass)
    await name.fill('Finishing')
    await saveLater.click()
    await expect(toast(page, w.savedLater('Finishing'))).toBeVisible()
    await expect(page).not.toHaveURL(/build=/)
    expect(kept.map(k => [k.method, k.body?.name, (k.body?.practices as Row[]).map(p => p.trak_drill)]))
      .toEqual([['POST', 'Finishing', ['lib-moving-warm-up', 'lib-pass-and-follow']]])

    // The card: name, pencil, bin, each drill with its minutes, the total and Use.
    const card = page.getByRole('article', { name: 'Finishing' })
    await expect(card).toContainText(w.drills.warm)
    await expect(card).toContainText(w.drills.pass)
    await expect(card.locator('.font-kit')).toHaveText('35')
    await expect(reuse).toContainText(w.newOne)

    // The pencil builds it again: Saved until it changes, then Updated.
    await card.getByRole('button', { name: w.edit('Finishing') }).click()
    await expect(name).toHaveValue('Finishing')
    await expect(panel.getByRole('button', { name: w.savedWord })).toBeDisabled()
    await panel.getByRole('list', { name: w.parts }).getByRole('button').nth(2).click()
    await add(w.drills.keep)
    await saveLater.click()
    await expect(toast(page, w.updated('Finishing'))).toBeVisible()
    expect(kept.at(-1)!.method).toBe('PATCH')
    await expect(card).toContainText(w.drills.keep)
    await expect(card.locator('.font-kit')).toHaveText('55')

    // The bin, and Undo brings it back as it was.
    await card.getByRole('button', { name: w.bin('Finishing') }).click()
    await expect(card).toHaveCount(0)
    await toast(page, w.deleted('Finishing')).getByRole('button', { name: w.undo }).click()
    await expect(card).toContainText(w.drills.keep)
    expect(kept.slice(-2).map(k => k.method)).toEqual(['DELETE', 'POST'])
    expect(kept.at(-1)!.body).toMatchObject({ id: 'ss-1', name: 'Finishing' })
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`930-saved-sessions-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Use on the next training, which has no plan: no warning, saved at once, and the builder opens on it.
    await card.getByRole('button', { name: w.use('Finishing') }).click()
    const sheet = page.getByRole('dialog', { name: w.use('Finishing') })
    await expect(sheet.getByText(w.which, { exact: true })).toBeVisible()
    await expect(sheet.getByRole('radio')).toHaveCount(2)
    await expect(sheet.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true')
    await expect(sheet.getByText(w.has(nextDay, 'Finishing'))).toHaveCount(0)
    await sheet.getByRole('button', { name: w.useFor(nextDay) }).click()
    await expect(toast(page, w.now('Finishing', nextDay))).toBeVisible()
    await expect(toast(page, w.now('Finishing', nextDay)).getByRole('button', { name: w.undo })).toHaveCount(0)
    await expect(page).toHaveURL(/[?&]build=t-next/)
    expect(plansSent.map(p => [p.p_event_id, p.p_practices.map(x => x.trak_drill)])).toEqual([['t-next', ['lib-moving-warm-up', 'lib-pass-and-follow', 'lib-keep-the-ball']]])
    const builder = page.getByRole('region', { name: w.next })
    await expect(builder.getByRole('list', { name: w.parts })).toContainText(w.drills.keep)

    // Save for later from the training's builder: a copy, named after the training; the training's plan stays as it is.
    await builder.getByRole('button', { name: w.saveLater }).click()
    const naming = page.getByRole('dialog', { name: w.saveLater })
    await expect(naming.getByRole('textbox')).toHaveValue('Before AEK U16 on Saturday')
    await naming.getByRole('button', { name: w.save, exact: true }).click()
    await expect(toast(page, w.savedLater('Before AEK U16 on Saturday'))).toBeVisible()
    expect(plansSent).toHaveLength(1)
    await builder.getByRole('button', { name: w.close }).click()
    await expect(page.getByRole('article')).toHaveCount(2)

    // Use on a training with a plan: it warns first, replaces only on "Replace <day>'s plan", and Undo puts it back.
    await card.getByRole('button', { name: w.use('Finishing') }).click()
    await sheet.getByRole('radio').nth(1).click()
    await expect(sheet.getByText(w.has(laterDay, 'Finishing'))).toBeVisible()
    await expect(sheet.getByRole('button', { name: w.useFor(laterDay) })).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`930-use-${width}-${language}.png`) })
    await sheet.getByRole('button', { name: w.replace(laterDay) }).click()
    await expect(page).not.toHaveURL(/build=/)
    await toast(page, w.now('Finishing', laterDay)).getByRole('button', { name: w.undo }).click()
    await expect.poll(() => plansSent.length).toBe(3)
    expect(plansSent[1].p_event_id).toBe('t-later')
    expect(plansSent[2]).toMatchObject({ p_event_id: 't-later' })
    expect(plansSent[2].p_practices.map(p => [p.name, p.minutes, p.drill_id ?? null])).toEqual([['Warm-up: rondos 4v1', 15, 'd-1'], ['Pressing on the trigger', 25, null]])

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
