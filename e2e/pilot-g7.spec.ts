import { test, expect } from '@playwright/test'

for (const role of ['player', 'coach', 'club'] as const) {
  test(`G7 ${role} routes, photos and manual feedback`, async ({ page, context }, testInfo) => {
    const id = '97000000-0000-4000-8000-000000000001'
    const user = { id, email: `${role}@example.test`, email_confirmed_at: '2026-09-01T00:00:00Z', app_metadata: {}, user_metadata: {}, aud: 'authenticated', role: 'authenticated', created_at: '2026-09-01T00:00:00Z' }
    const exp = Math.floor(Date.now() / 1000) + 3600
    const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
    await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)), {
      access_token: token, refresh_token: 'synthetic', expires_in: 3600, expires_at: exp, token_type: 'bearer', user,
    })
    const unexpected: string[] = [], errors: string[] = [], opened: unknown[] = []
    let failFeedback = true
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url())
      if (url.origin === 'http://127.0.0.1:4189') return route.continue()
      const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
      if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') {
        unexpected.push(request.url())
        return route.abort()
      }
      if (url.pathname === '/auth/v1/user') return json(user)
      if (url.pathname === '/rest/v1/profiles') return json({ id, user_id: id, role, full_name: 'Synthetic Pilot', avatar_url: 'https://photos.example.test/child.jpg' })
      if (url.pathname === '/rest/v1/telemetry_events') {
        opened.push(request.postDataJSON())
        return json(null, 201)
      }
      if (url.pathname === '/rest/v1/coach_shared_feedback') {
        expect(url.searchParams.get('assessment_id')).toBe('eq.synthetic-assessment')
        expect(url.searchParams.get('published_at')).toBe('not.is.null')
        return failFeedback ? json({ message: 'Synthetic failure' }, 503) : json({ body: 'Look up before receiving. Your coach wrote this.' })
      }
      if (url.pathname === `/rest/v1/${role}_details`) return json({})
      // TRAK-13 (G6): an open player session re-checks consent (a read, over POST).
      if (role === 'player' && url.pathname === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
      if (role === 'player' && url.pathname === '/rest/v1/rpc/my_session_is_live') return json(true)
      if (['/rest/v1/squad_players', '/rest/v1/player_parent_links', '/rest/v1/coach_sessions', '/rest/v1/coach_assessments'].includes(url.pathname)) return json([])
      // TRAK-124: events are switched off for this academy (a read, over POST).
      if (url.pathname === '/rest/v1/rpc/feature_on') return json(false)
      // TRAK-479: a player's family_look switch (TRAK-441) is read through family_feature_on; on, as for every academy (#674).
      if (url.pathname === '/rest/v1/rpc/family_feature_on') return json(request.postDataJSON()?.p_feature !== 'player_frame') // TRAK-695: the player frame (player_frame) stays off here.
      // TRAK-133: Settings → Calendar asks whether a calendar link exists.
      if (url.pathname === '/rest/v1/rpc/my_calendar_link') return json([])
      // TRAK-85: the parked screens render for real, so their reads (GET only) are answered.
      if (request.method() === 'GET' && ['/rest/v1/organizations', '/rest/v1/coach_details', '/rest/v1/matches', '/rest/v1/player_details',
        '/rest/v1/recognition_awards', '/rest/v1/coach_calendar_events',
        // TRAK-136: Settings reads the reminder switch; no row means on.
        '/rest/v1/notification_settings',
        // TRAK-654: the players' avatars (TRAK-617), read where their faces show; none set.
        '/rest/v1/squad_player_profiles'].includes(url.pathname)) return json([])
      // TRAK-741: what the person has already seen, saved on their account; none here.
      if (url.pathname === '/rest/v1/user_seen_marks') return route.fulfill(request.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
      unexpected.push(request.method() + ' ' + url.pathname)
      return json({ message: 'Unmocked request blocked' }, 500)
    })

    const paths = role === 'player' ? ['/player/passport']
      : role === 'club' ? ['/club/home', '/club/squads', '/club/coaches', '/club/profile', '/club/radar']
        : ['/coach/assistant', '/coach/feedback/synthetic-assessment', '/coach/schedule']
    // TRAK-85: each parked route shows its real screen with the "Coming soon" pill.
    for (const path of paths) {
      await page.goto(path)
      await expect(page.getByRole('note', { name: 'This screen is coming soon' })).toContainText('Coming soon')
      await expect(page.getByRole('heading', { name: 'Coming soon' })).toHaveCount(0)
    }
    await page.screenshot({ path: testInfo.outputPath('coming-soon-mobile.png'), fullPage: true })
    // TRAK-992: a Settings row has its own page on a phone.
    await page.goto('/settings/details')
    // TRAK-103: a player's name is the academy's, shown with no field to edit (TRAK-261: others have a name field).
    if (role === 'player') {
      await expect(page.getByText('Your academy sets your name.')).toHaveCount(0)
      await expect(page.getByRole('textbox', { name: 'Full name' })).toHaveCount(0)
    } else await expect(page.getByRole('textbox', { name: 'Full name' })).toHaveValue('Synthetic Pilot')
    // TRAK-460 (Imad, 11 Nov): a coach may add their own picture; a player, guardian or club admin still may not (G7).
    if (role === 'coach') {
      await expect(page.locator('input[type=file]')).toHaveCount(1)
      await expect(page.getByRole('button', { name: /^(Add|Change) photo$/ })).toBeVisible()
    } else {
      await expect(page.locator('input[type=file], img')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /photo/i })).toHaveCount(0)
    }
    await page.goto('/settings/account')
    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()

    if (role === 'coach') {
      await page.goto('/coach/squad/add')
      await expect(page).toHaveURL(/\/coach\/squad$/)
      await expect(page.getByRole('heading', { name: 'Squad', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: /add player/i })).toHaveCount(0)
      await page.goto('/coach/quick-assess')
      await expect(page).toHaveURL(/\/coach\/assess$/)
      await expect(page.getByRole('heading', { name: 'Assessment' })).toBeVisible()
    }

    if (role === 'player') {
      await page.goto('/player/feedback/synthetic-assessment')
      // The SDK retries 503 responses with backoff before surfacing the error.
      // TRAK-479: the family look's error (TRAK-441 slice 5): "Couldn’t load feedback." and Try again.
      await expect(page.getByRole('alert')).toContainText(/Couldn.t load feedback/, { timeout: 15000 })
      expect(JSON.stringify(opened)).not.toContain('feedback_opened')
      failFeedback = false
      await page.getByRole('button', { name: 'Try again' }).click()
      await expect(page.getByText('Look up before receiving. Your coach wrote this.')).toBeVisible()
      await expect.poll(() => JSON.stringify(opened)).toContain('feedback_opened')
      await page.screenshot({ path: testInfo.outputPath('manual-feedback-mobile.png'), fullPage: true })
    }
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
