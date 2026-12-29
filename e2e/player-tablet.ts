import { test, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1067: a player's app with enough in it to scroll on every tab, for the upright tablet's tests. Synthetic
// intercepted backend; test people are footballers.
const PLAYER = '97106700-0000-4000-8000-000000000001'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
export const MATCHES = Array.from({ length: 16 }, (_, i) => ({ event_id: `m-${i}`, event_date: iso(-7 * i - 2), starts_at: `${iso(-7 * i - 2)}T12:00:00Z`,
  title: 'Match', opponent: `Lakeside ${i + 1}`, home_away: i % 2 ? 'away' : 'home', published_at: `${iso(-7 * i - 2)}T18:00:00Z`, our_score: 3, their_score: 1,
  played: true, started: true, goals: 1, assists: 0, job: 'Attack the near post', did_job: 'yes', against_expectation: null, note: null, coach_name: 'Xabi Alonso' }))
const EVENTS = [1, 3, 5, 8, 10].map((days, i) => i === 1
  ? { id: 'ev-1', event_type: 'match', title: null, event_date: iso(days), start_time: '16:00:00', status: 'scheduled', sequence: 1, opponent: 'Palm City', home_away: 'away', venue: 'Palm City Sports Ground' }
  : { id: `ev-${i}`, event_type: 'training', title: `Transition games ${i + 1}`, event_date: iso(days), start_time: '18:00:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2' })
const PLAN = {
  squad_player_id: 'sq-1067', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Asia/Dubai', starts_on: iso(-120), ends_on: iso(150), eval_every: 'month', eval_day: 0,
  last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [], season_objectives: [], is_new: false, shared_at: `${iso(-120)}T10:00:00Z`,
  objectives: [1, 2, 3, 4].map(slot => ({ id: `ob-${slot}`, slot, title: `Scan before you receive ${slot}`, status: 'open', current: 'on_track', supports: null,
    history: [{ due_on: iso(-30), status: 'on_track' }, { due_on: iso(-60), status: 'some_progress' }] })),
}
const TASKS = [1, 2, 3, 4, 5].map(n => ({ task_id: `t-${n}`, title: `Bring both kits on Sunday ${n}`, source_type: 'manual', source_id: null, answer_kind: 'got_it',
  coach_name: 'Xabi Alonso', sent_at: new Date(Date.now() - n * 3600_000).toISOString(), due_at: `${iso(4)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }))
const REPORTS = [0, 1, 2].map(n => ({ evaluation_id: `rep-${n}`, sent_at: `${iso(-30 * n - 20)}T18:00:00Z`, note: '', report: {
  squad_player_id: 'sq-1067', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: iso(-120), period_from: iso(-30 * n - 50),
  report_day: iso(-30 * n - 20), last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }))
const COUNTS = Object.fromEntries(['task1', 'above', 'homeaway', 'fullmonth', 'ever', 'met', 'hw', 'hwweek', 'hwall', 'looks', 'early', 'picks', 'always', 'bday',
  'opener', 'moved', 'pos', 'moct', 'mnov', 'mdec', 'assists', 'hat'].map(k => [k, 0]))

export async function openPlayer(page: Page, context: BrowserContext, size: { width: number; height: number }, path: string) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize(size)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const user = { id: PLAYER, email: 'player@tablet1067.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  // The first badge is new; the ones before it have been opened.
  await context.addInitScript(([session, seen]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (!localStorage.getItem(seen as string)) localStorage.setItem(seen as string, JSON.stringify({ kickoff: 1, debut: 1 }))
  }, [{ access_token: token, refresh_token: 'synthetic-tablet1067-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, `trak:badges-seen:${PLAYER}`] as const)
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-1067', coach_user_id: 'coach-1067', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10,
      created_at: '2026-10-01T08:00:00Z', player_reflections: [{ report_day: null }] }],
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/user_seen_marks': [],
    '/rest/v1/rpc/my_badge_counts': { ...COUNTS, about: 1, apps: 4, starts: 3, goals: 1, tr: 9, met_objectives: [] },
    '/rest/v1/rpc/my_tasks': TASKS,
    '/rest/v1/rpc/matches_for_player': MATCHES,
    '/rest/v1/rpc/child_training_attendance': [{ attended: 24, total: 26 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 15, threshold: 18, own_choice: true },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
  }
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { errors.push(`asked for ${req.url()}`); return route.abort() }
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'games', 'training', 'play_it_right', 'idp', 'badges'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/child_events') return json(url.searchParams.get('id') ? EVENTS.find(e => `eq.${e.id}` === url.searchParams.get('id')) ?? null : EVENTS)
    if (path in rows && req.method() !== 'PATCH') return json(rows[path])
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    errors.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.goto(path)
  return errors
}

export const IPAD = { width: 820, height: 1180 }, MINI = { width: 744, height: 1133 }, PHONE = { width: 390, height: 844 }, LAPTOP = { width: 1440, height: 900 }
