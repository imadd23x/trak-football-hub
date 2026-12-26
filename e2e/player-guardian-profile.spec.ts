import { expect, test, type BrowserContext, type Page } from '@playwright/test'

// Real built route/AuthProvider/SDK, with every backend call intercepted.
// This verifies the UI boundary, not database authority or email delivery.
// TRAK-1010: players see Settings in the player frame (TRAK-992), so the check runs there: the invitation card sits
// above the rows while no parent is linked, and a linked parent is the "Your parent" row. Reads are answered; every
// write but the resend of an existing invitation fails the check.
const appOrigin = 'http://127.0.0.1:4189'
const backendOrigin = 'https://xbykbqolvqyqmipikuae.supabase.co'
const playerId = '11111111-1111-4111-8111-111111111111'
const inviteId = '22222222-2222-4222-8222-222222222222'
const guardianEmail = 'academy.supplied.guardian.with.a.long.address@example.test'
const guidance = 'Contact your academy to add a guardian or correct their email.'
// TRAK-412: the email goes out in the language the player reads Trak in.
const resend = { invite_id: inviteId, resend: true, language: 'en' }
type State = 'empty' | 'accepted' | 'pending' | 'expired'

const READS = ['feature_on', 'family_academy', 'season_plan_for_player', 'my_calendar_link', 'child_events', 'my_announcements', 'my_tasks']

async function profileFixture(page: Page, context: BrowserContext, state: State, failedRead = false) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600
  const user = {
    id: playerId, email: 'synthetic.player@example.test', email_confirmed_at: '2026-09-01T00:00:00Z',
    app_metadata: { provider: 'email' }, user_metadata: {}, aud: 'authenticated', role: 'authenticated',
    created_at: '2026-09-01T00:00:00Z',
  }
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: playerId, exp: expiresAt, role: 'authenticated', email: user.email }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  const session = { access_token: token, refresh_token: 'synthetic-profile-refresh', expires_in: 3600, expires_at: expiresAt, token_type: 'bearer', user }
  await context.addInitScript(value => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(value))
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined })
  }, session)
  let invitation = {
    id: inviteId, player_user_id: playerId, parent_email: guardianEmail,
    invite_token: 'synthetic-old-token', status: state === 'accepted' ? 'accepted' : 'pending',
    expires_at: new Date(Date.now() + (state === 'expired' ? -1 : 1) * 86_400_000).toISOString(),
  }
  const unexpected: string[] = []
  const errors: string[] = []
  const resends: unknown[] = []
  let reads = 0
  page.on('pageerror', error => errors.push(error.message))
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === appOrigin) return route.continue()
    if (url.origin !== backendOrigin) {
      unexpected.push(request.url())
      return route.abort()
    }
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const reject = () => {
      // TRAK-741: what the person has already seen, saved on their account; none here.
      if (url.pathname === '/rest/v1/user_seen_marks') return route.fulfill(request.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
      unexpected.push(`${request.method()} ${url.pathname}${url.search}`)
      return json({ message: 'Unexpected synthetic request blocked' }, 500)
    }
    if (request.headers().authorization !== `Bearer ${token}`) return reject()
    if (request.method() === 'GET') {
      if (url.pathname === '/auth/v1/user') return json(user)
      if (url.pathname === '/rest/v1/profiles' && url.searchParams.get('user_id') === `eq.${playerId}`) {
        const profile = { id: playerId, user_id: playerId, full_name: 'Synthetic Player', role: 'player', avatar_url: null, nationality: null }
        return json(request.headers().accept?.includes('vnd.pgrst.object') ? profile : [profile])
      }
      // A parent is linked once the invitation is accepted.
      if (url.pathname === '/rest/v1/player_parent_links') return json(state === 'accepted' ? [{ parent_user_id: 'parent-g2' }] : [])
      // Every other table read is empty: this is about the guardian's email, not the rest of Settings.
      if (url.pathname.startsWith('/rest/v1/') && !url.pathname.startsWith('/rest/v1/rpc/')) {
        return json(request.headers().accept?.includes('vnd.pgrst.object') ? null : [])
      }
    }
    if (request.method() === 'POST') {
      if (url.pathname === '/rest/v1/telemetry_events') return json(null, 201)
      // What the player frame reads to open Settings; none of them writes.
      const read = url.pathname.replace('/rest/v1/rpc/', '')
      if (read === 'my_session_is_live') return json(true)
      if (read === 'my_consent_status') return json({ required: false, granted: true, invited_parent: null })
      if (read === 'family_feature_on') return json(['family_look', 'player_frame'].includes(request.postDataJSON()?.p_feature))
      if (READS.includes(read)) return json(read === 'feature_on' ? false : [])
      if (url.pathname === '/rest/v1/rpc/get_player_invites_for_current_user') {
        reads++
        if (failedRead && reads === 1) return json({ message: 'Synthetic offline response' }, 503)
        return json(state === 'empty' ? [] : [invitation])
      }
      if (url.pathname === '/functions/v1/send-parent-invite') {
        const body = request.postDataJSON() as unknown
        resends.push(body)
        if (JSON.stringify(body) !== JSON.stringify(resend)) return reject()
        invitation = { ...invitation, invite_token: 'synthetic-rotated-token', expires_at: new Date(Date.now() + 86_400_000).toISOString() }
        return json({ sent: true })
      }
    }
    // Creation, provisioning and recipient/profile writes are never allowed.
    return reject()
  })
  return { unexpected, errors, resends, reads: () => reads }
}

const SCREENS = [[390, 844, 'phone'], [1280, 800, 'laptop']] as const

for (const [width, height, screen] of SCREENS) {
  for (const state of ['empty', 'pending', 'expired'] as const) {
    test(`${screen}: Settings has no guardian editor with ${state} invitations`, async ({ page, context }, testInfo) => {
      const observed = await profileFixture(page, context, state)
      await page.setViewportSize({ width, height })
      await page.goto('/player/profile')
      const card = page.getByRole('region', { name: 'Parent invitations' })
      await expect(card.getByText(guidance, { exact: true })).toBeVisible()
      await expect(card.getByText('Loading invitations…')).toHaveCount(0)
      await expect(page.getByRole('textbox')).toHaveCount(0)
      await expect(card.getByRole('button', { name: 'Invite', exact: true })).toHaveCount(0)
      if (state === 'empty') await expect(card.getByRole('button')).toHaveCount(0)
      else await expect(card.getByText(guardianEmail, { exact: true })).toBeVisible()
      if (state === 'expired') await expect(card.getByRole('button', { name: 'Share link' })).toHaveCount(0)
      await card.scrollIntoViewIfNeeded()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await page.screenshot({ path: testInfo.outputPath(`settings-${state}-${width}.png`) })
      expect(observed.resends).toEqual([])
      expect(observed.unexpected).toEqual([])
      expect(observed.errors).toEqual([])
    })
  }

  // A linked parent is a row that says so: no card, nothing to type and nothing to press about the guardian.
  test(`${screen}: Settings shows a linked parent as a row, with no invitation card`, async ({ page, context }, testInfo) => {
    const observed = await profileFixture(page, context, 'accepted')
    await page.setViewportSize({ width, height })
    await page.goto('/player/profile')
    await expect(page.getByText('Your parent', { exact: true })).toBeVisible()
    await expect(page.getByText('Linked', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Parent invitations' })).toHaveCount(0)
    await expect(page.getByText(guardianEmail)).toHaveCount(0)
    await expect(page.getByRole('textbox')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`settings-accepted-${width}.png`) })
    expect(observed.resends).toEqual([])
    expect(observed.unexpected).toEqual([])
    expect(observed.errors).toEqual([])
  })
}

test('Settings retries a failed invitation lookup without offering creation', async ({ page, context }) => {
  const observed = await profileFixture(page, context, 'empty', true)
  await page.goto('/player/profile')
  const card = page.getByRole('region', { name: 'Parent invitations' })
  await expect(card.getByRole('alert')).toContainText("Couldn't load current invitations")
  await expect(card.getByRole('textbox')).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Invite', exact: true })).toHaveCount(0)
  await card.getByRole('button', { name: 'Retry loading' }).click()
  await expect(card.getByRole('alert')).toHaveCount(0)
  await expect(card.getByText(guidance, { exact: true })).toBeVisible()
  await expect(card.getByRole('textbox')).toHaveCount(0)
  expect(observed.reads()).toBe(2)
  expect(observed.resends).toEqual([])
  expect(observed.unexpected).toEqual([])
  expect(observed.errors).toEqual([])
})

test('Settings renews an expired invitation only for its existing recipient', async ({ page, context }) => {
  const observed = await profileFixture(page, context, 'expired')
  await page.goto('/player/profile')
  const card = page.getByRole('region', { name: 'Parent invitations' })
  await expect(card.getByRole('button', { name: 'Share link' })).toHaveCount(0)
  await card.getByRole('button', { name: 'Resend email' }).click()
  await expect(card.getByText('Email sent. Ask your parent to check their inbox and spam folder.')).toBeVisible()
  await expect(card.getByText(guardianEmail, { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Share link' }).click()
  const link = card.getByRole('textbox')
  await expect(link).toHaveValue(`${appOrigin}/parent-invite?token=synthetic-rotated-token`)
  await expect(link).toHaveAttribute('readonly', '')
  await expect(card.getByRole('button', { name: 'Invite', exact: true })).toHaveCount(0)
  expect(observed.resends).toEqual([resend])
  expect(observed.reads()).toBe(2)
  expect(observed.unexpected).toEqual([])
  expect(observed.errors).toEqual([])
})
