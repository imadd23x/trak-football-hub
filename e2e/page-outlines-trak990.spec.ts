import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-990 (Imad, 22 Dec; the coach's pages had theirs in TRAK-884): every page opens as its own outline, and nothing
// jumps when the content arrives. Every read but the sign-in and the switches waits at the server until the test lets it
// go. While they wait: no loading words, no spinner, and the page's own shape. After: what was already on the page is
// where it was, and each card on the first screen landed where the outline had one. A phone and a laptop. Production
// build, synthetic intercepted backend. Footballers' names. The clock stands on a Monday morning, so a week always has
// the same events.
type Role = 'coach' | 'player' | 'parent' | 'club'
type Row = Record<string, unknown>
const ID = { coach: '99000000-0000-4000-8000-000000000001', player: '99000000-0000-4000-8000-000000000002', parent: '99000000-0000-4000-8000-000000000003',
  club: '99000000-0000-4000-8000-000000000004' } as const
const NOW = new Date(2027, 1, 1, 10)
const day = (n: number) => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const SQ = 'sq-0'

const event = (id: string, event_type: string, title: string, n: number, time: string, more: Row = {}): Row => ({
  id, event_type, title, opponent: null, home_away: null, venue: 'Harbour Sports Ground', status: 'scheduled', coach_user_id: ID.coach, squad: 'U16',
  published: true, sequence: 1, updated_at: '2026-10-01T00:00:00Z', family_note: null, event_date: day(n), start_time: time,
  starts_at: new Date(`${day(n)}T${time}`).toISOString(), ends_at: new Date(new Date(`${day(n)}T${time}`).getTime() + 5_400_000).toISOString(), ...more })
const EVENTS = [
  event('t-1', 'training', 'Playing out from the back', 1, '19:00:00'),
  event('m-1', 'match', 'vs Palm City', 3, '12:00:00', { opponent: 'Palm City', home_away: 'away' }),
  event('t-2', 'training', 'Finishing', 5, '19:00:00'),
  event('t-3', 'training', 'Pressing together', 8, '19:00:00'),
  event('m-2', 'match', 'vs Lakeside', 10, '12:00:00', { opponent: 'Lakeside', home_away: 'home' }),
  event('t-4', 'training', 'Set pieces', 12, '19:00:00'),
]
const PAST = event('m-0', 'match', 'vs Bay Rovers', -6, '12:00:00', { opponent: 'Bay Rovers', home_away: 'home' })
/** Neither a match nor a training: read only when its own page asks for it. */
const OTHER = event('o-1', 'other', 'Team photo', 4, '18:00:00')
const SQUAD = ['Paolo Maldini', 'Andrea Pirlo', 'Xavi Hernandez', 'Thierry Henry', 'Iker Casillas', 'Alessandro Nesta'].map((player_name, i) => ({
  id: `sq-${i}`, coach_user_id: ID.coach, player_name, position: i === 4 ? 'Goalkeeper' : 'Midfielder', shirt_number: i + 1, age_group: 'U16', status: 'active',
  linked_player_id: i ? `child-${i}` : ID.player, created_at: '2026-10-01T08:00:00Z', player_reflections: [{ report_day: null }] }))
const played = (i: number, n: number, ours: number, theirs: number): Row => ({ event_id: `m-${-i}`, event_date: day(n), starts_at: `${day(n)}T11:15:00Z`, title: 'Match',
  opponent: ['Bay Rovers', 'Lakeside', 'Hilltop'][i], home_away: i % 2 ? 'away' : 'home', published_at: `${day(n)}T18:00:00Z`, our_score: ours, their_score: theirs,
  played: true, started: true, goals: i, assists: 1, job: null, did_job: null, against_expectation: null, note: null, coach_name: 'Xabi Alonso' })
const PLAYED = [played(0, -6, 3, 1), played(1, -13, 1, 1), played(2, -20, 0, 2)]
const rated = (id: string, n: number, score: number): Row => ({ id, day: day(n), work_rate: null, tactical: score, attitude: score, technical: score, physical: score, coachability: null })
const RATED = [rated('a-1', -62, 5), rated('a-2', -34, 5), rated('a-3', -6, 7)]
const report = (id: string, n: number, last: number | null, upTo: number): Row => ({ evaluation_id: id, sent_at: `${day(n)}T18:00:00Z`, note: 'Your pressing set the tone.', report: {
  squad_player_id: SQ, player_name: 'Paolo Maldini', squad: 'U16', season_starts_on: day(-90), period_from: day(last ?? -90), report_day: day(n),
  last_report_day: last === null ? null : day(last), before_season: null, trainings: { attended: 7, total: 8 }, assessments: RATED.slice(0, upTo),
  matches: PLAYED.map(m => ({ event_id: m.event_id, day: m.event_date, opponent: m.opponent, home_away: m.home_away, our_score: m.our_score, their_score: m.their_score, job: '', played: true,
    did_job: null, against_expectation: null })),
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }] } })
const REPORTS = [report('ev-1', -62, null, 1), report('ev-2', -34, -62, 2), report('ev-3', -6, -34, 3)]
const PLAN: Row = { squad_player_id: SQ, squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'UTC', starts_on: day(-90), ends_on: day(150), eval_every: '4w', eval_day: null,
  last_evaluation_on: day(-6), position: 'Midfielder', also_plays: ['Defender'], roles: [], is_new: false, shared_at: `${day(-80)}T10:00:00Z`,
  season_objectives: [{ id: 'so-1', place: 1, title: 'Win it back within 5 seconds', looks_like: 'The nearest three press.' }, { id: 'so-2', place: 2, title: 'Stay compact', looks_like: 'No more than 35 m.' }],
  objectives: [
    { id: 'po-1', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null, history: [{ due_on: day(-34), status: 'some_progress' }, { due_on: day(-6), status: 'on_track' }] },
    { id: 'po-2', slot: 2, title: 'Play forward on the half-turn', status: 'open', current: 'some_progress', supports: null, history: [{ due_on: day(-6), status: 'some_progress' }] }] }
const TASK: Row = { task_id: 't-990', title: 'Bring both kits on Sunday', source_type: 'manual', source_id: null, answer_kind: 'got_it', coach_name: 'Xabi Alonso',
  sent_at: new Date(NOW.getTime() - 3_600_000).toISOString(), due_at: `${day(4)}T12:00:00Z`, time_zone: 'UTC', answered: false, outdated: false, updated: false }
const HOMEWORK: Row = { id: 'hw-1', area: 'physical', drill: 'hop-and-stick', per_week: 2, starts_on: day(-4), ends_on: day(24), homework_done: [] }
const ASSESSMENTS = RATED.map(({ day: on, ...row }) => ({ ...row, squad_player_id: SQ, coach_user_id: ID.coach, session_id: null, evaluation_id: null, created_at: `${on}T10:00:00Z`, coach_rating: 7, scale: 'bands' })).reverse()
const AWARDS = ['player_of_the_match', 'most_improved'].map((award_type, i) => ({ id: `aw-${i}`, created_at: `${day(-6 - i)}T18:00:00Z`, coach_user_id: ID.coach, award_type, awarded_for: 'vs Bay Rovers', note: null, squad_player_id: SQ }))
const LOGGED = PLAYED.map((m, i) => ({ id: `old-${i}`, user_id: ID.player, session_id: null, opponent: m.opponent, competition: 'League', venue: null, match_date: m.event_date, created_at: m.starts_at,
  team_score: m.our_score, opponent_score: m.their_score, computed_rating: 7, goals: i, assists: 1, minutes_played: 90, position: 'Midfielder', age_group: 'U16', self_rating: 'good', body_condition: 'fresh', card_received: 'none' }))
const SEASON: Row = { id: 'plan-1', squad: 'U16', starts_on: day(-90), ends_on: day(150), eval_every: '4w', shared_eval_every: '4w', shared_at: `${day(-80)}T08:00:00Z`,
  last_shared_at: `${day(-80)}T08:00:00Z`, positions_known: 'yes', unshared_parts: [], unshared_players: [] }
const SQUAD_OBJECTIVES = ['Win it back within 5 seconds', 'Play through the middle', 'Own the set pieces'].map((title, i) => ({ id: `so-${i + 1}`, plan_id: 'plan-1', place: i + 1, title,
  looks_like: 'Everyone knows their job.', phase: 'transition', status: 'open', created_at: `${day(-80)}T08:00:00Z`, retired_at: null }))

/** A squad with every line filled, for the season plan's steps. */
const PLACED = [...SQUAD, ...['Cafu', 'Roberto Carlos', 'Didier Drogba'].map((player_name, i) => ({ ...SQUAD[1], id: `sq-${i + 6}`, player_name, shirt_number: i + 7, linked_player_id: `child-${i + 6}` }))]
  .map(player => ({ ...player, position: /Cafu|Carlos|Maldini/.test(player.player_name) ? 'Defender' : /Drogba|Henry/.test(player.player_name) ? 'Attacker' : player.position }))
/** A squad of 15, as Squad's outline draws it (TRAK-1025: its players are the first thing on the page). */
const FIFTEEN = Array.from({ length: 15 }, (_, i) => ({ ...SQUAD[1], id: `sq-${i}`, player_name: `${SQUAD[i % 6].player_name} ${i + 1}`, shirt_number: i + 1, linked_player_id: `child-${i}`,
  position: i < 2 ? 'Goalkeeper' : i < 7 ? 'Defender' : i < 12 ? 'Midfielder' : 'Attacker' }))
/** The squad's saved formations, and its academy's own drills. */
const FORMATIONS = [['Attacking tactic', '3-4-3'], ['Park the bus', '5-4-1'], ['Balanced', '4-3-3']].map(([name, shape], i) => ({ id: `f-${i}`, name, format: 11, shape, is_default: !i, squad: 'U16',
  formation_players: SQUAD.map((player, slot) => ({ slot, squad_player_id: player.id })), formation_copies: [] }))
const CLUB_DRILLS = ['Third man runs', 'Two against one', 'Press from the front', 'Hold the line', 'Switch the play', 'Overlap and cross', 'Track the runner', 'Close the gap'].map((name, i) => ({ id: `cd-${i}`, name, their_name: '',
  kind: 'technical', club_group: i < 6 ? 'attacking' : 'defending', time_label: '4x2', minutes: 15, players: '12 players', pitches: '1', area: '20x20 m', why: 'It opens the middle.', how: ['Play and move.'],
  watch: ['The first touch.'], pictures: [], position: i }))

/** `draft`: a coach whose season plan isn't shared yet, so its steps are open. `fifteen`: a squad of 15. */
interface Open { role: Role; framed?: boolean; draft?: boolean; fifteen?: boolean; homework?: boolean }

async function backend(context: BrowserContext, { role, framed, draft, fifteen, homework = true }: Open, unexpected: string[]) {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  const id = ID[role]
  const user = { id, email: `${role}@outline990.test`, email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated',
    app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(NOW.getTime() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(({ session, reader }) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    // My card has shown the last report's change of level already.
    localStorage.setItem(`trak:family-news-opened:${reader}`, JSON.stringify({ [`${reader}:card:ev-3`]: Date.now() }))
    // Everything that moves on the screen, as the browser itself measures it.
    const moves: { what: string; by: number }[] = Object.assign(window, { __moves: [] }).__moves
    new PerformanceObserver(list => {
      for (const entry of list.getEntries() as unknown as { sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[] }[]) for (const { node, previousRect: a, currentRect: b } of entry.sources) {
        // The bell's number rolls in its own circle.
        if (!a.width || !a.height || !b.width || !b.height || node?.parentElement?.closest('[aria-haspopup=dialog]')) continue
        moves.push({ what: `${node?.nodeName} ${(node?.textContent ?? '').trim().slice(0, 50) || (node as Element | null)?.className}`, by: Math.round(b.y - a.y) })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  }, { reader: id, session: { access_token: token, refresh_token: 'synthetic-outline990-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user } })
  const family = ['family_look', 'events', 'games', 'training', ...(framed ? ['player_frame', 'idp', 'badges'] : [])]
  const coach = ['events', 'games', 'training', 'season_plan', 'tasks', 'announcements', 'squad_grid']
  const mine = role === 'coach' ? 'Xabi Alonso' : role === 'player' ? 'Paolo Maldini' : role === 'parent' ? 'Cesare Maldini' : 'Crescent Park'
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, asked = (name: string) => url.searchParams.get(name)?.replace(/^eq\./, '')
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    // One row asked for (single, maybeSingle) comes back as an object.
    const one = (req.headers().accept ?? '').includes('vnd.pgrst.object')
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(one && Array.isArray(body) ? body[0] ?? null : body), headers: { 'content-range': '0-0/1' } })
    // Known before the page is: who they are and what's switched on.
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles' && asked('user_id') === id) return json([{ id, user_id: id, role, full_name: mine, language: 'en' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(coach.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_feature_on') return json(family.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Crescent Park', logo_url: null }])
    if (path === '/rest/v1/coach_details') { if (role === 'club') await held; return json([{ user_id: ID.coach, organization_id: 'org-990', coach_role: 'Head Coach', team: 'U16', current_club: 'Crescent Park' }]) }
    // Everything else waits until the test has looked at the outline.
    await held
    const only = <T extends Row>(rows: T[]) => asked('id') ? rows.filter(row => row.id === asked('id')) : rows
    const rows: Record<string, () => unknown> = {
      '/rest/v1/profiles': () => [{ user_id: ID.player, full_name: 'Paolo Maldini' }, { user_id: ID.coach, full_name: 'Xabi Alonso' }],
      '/rest/v1/organizations': () => [{ id: 'org-990', name: 'Crescent Park' }],
      '/rest/v1/player_parent_links': () => [{ player_user_id: ID.player, parent_user_id: ID.parent }],
      '/rest/v1/squad_players': () => role === 'coach' || role === 'club' ? only(draft ? PLACED : fifteen ? FIFTEEN : SQUAD) : [SQUAD[0]],
      '/rest/v1/player_details': () => [{ user_id: ID.player, position: 'Midfielder', current_club: 'Crescent Park', age_group: 'U16', shirt_number: 3, date_of_birth: '2011-06-26' }],
      '/rest/v1/coach_calendar_events': () => only(asked('id') ? [...EVENTS, PAST, OTHER] : [...EVENTS, PAST]).filter(e => !asked('event_type') || e.event_type === asked('event_type')),
      // Asked for by id, from today on (or=), or between two days.
      '/rest/v1/rpc/child_events': () => url.searchParams.has('or') ? EVENTS : only([PAST, ...EVENTS]).filter(e => url.searchParams.getAll('event_date').every(edge =>
        edge.startsWith('gte.') ? String(e.event_date) >= edge.slice(4) : String(e.event_date) <= edge.slice(4))),
      '/rest/v1/rpc/matches_for_player': () => PLAYED,
      '/rest/v1/matches': () => only(LOGGED),
      '/rest/v1/rpc/child_training_attendance': () => [{ attended: 21, total: 24 }],
      '/rest/v1/rpc/family_training_history': () => [-4, -8, -11, -15].map(n => ({ session_id: `s${n}`, session_date: day(n), focus: ['Finishing'], attendance: 'present' })),
      '/rest/v1/rpc/season_plan_for_player': () => [PLAN],
      '/rest/v1/rpc/my_tasks': () => role === 'player' || role === 'parent' ? [TASK] : [],
      '/rest/v1/report_for_player': () => REPORTS,
      '/rest/v1/report_for_family': () => REPORTS,
      '/rest/v1/player_homework': () => homework ? [HOMEWORK] : [],
      '/rest/v1/rpc/my_play_it_right_homework': () => [{ part: 'commit', moment_ids: ['c1', 'c4', 'c6', 'c7', 'c8'] }],
      // A coach's squad rates six areas, a family reads the four rating bands.
      '/rest/v1/coach_assessments': () => only(role === 'coach' ? ASSESSMENTS.map(row => ({ ...row, work_rate: 6, coachability: 6 })) : ASSESSMENTS),
      '/rest/v1/coach_shared_feedback': () => [{ body: 'Keep pressing after losing the ball.', published_at: `${day(-6)}T10:00:00Z` }],
      '/rest/v1/recognition_awards': () => AWARDS,
      '/rest/v1/rpc/my_consent_status': () => ({ required: false, granted: true, invited_parent: null, age: 15, consent_age: 15, threshold: 18, own_choice: true }),
      '/rest/v1/rpc/guardian_consent_applies': () => true,
      // The parent's own approval, so the child's page says so.
      '/rest/v1/parental_consents': () => [{ id: '99000000-0000-4000-8000-0000000000c1', relationship_declared: 'parent', purposes: { coaching_records: true, recognition: true },
        notice_version: 'synthetic', consent_text: 'Synthetic consent' }],
      '/rest/v1/rpc/get_player_invites_for_current_user': () => [{ id: 'inv-1', player_user_id: ID.player, invite_token: 'synthetic-990', parent_email: 'c.maldini@outline990.test', status: 'accepted', expires_at: `${day(5)}T00:00:00Z`, created_at: `${day(-60)}T00:00:00Z`, accepted_at: `${day(-59)}T00:00:00Z` }],
      '/rest/v1/rpc/my_badge_counts': () => ({ ...Object.fromEntries('about task1 apps starts goals assists hat above homeaway tr fullmonth ever met hw hwweek hwall looks early picks always bday opener moved pos moct mnov mdec'
        .split(' ').map(count => [count, 0])), apps: 3, starts: 3, goals: 3, assists: 3, tr: 9, met_objectives: [] }),
      '/rest/v1/rpc/my_calendar_link': () => [{ created_at: '2026-10-02T10:00:00Z', last_fetched_at: `${day(0)}T06:00:00Z` }],
      '/rest/v1/season_plans': () => [draft ? { ...SEASON, shared_at: null, last_shared_at: null, shared_eval_every: null } : SEASON],
      '/rest/v1/formations': () => FORMATIONS,
      '/rest/v1/club_drills': () => CLUB_DRILLS,
      '/rest/v1/season_objectives': () => SQUAD_OBJECTIVES,
      '/rest/v1/coach_todos': () => [{ id: 'td-1', title: 'Order new bibs', due_on: day(0), urgent: false, done_at: null, created_at: `${day(-1)}T08:00:00Z`, calendar_event_id: null }],
      '/rest/v1/rpc/coach_squad_player_consent_required': () => false,
    }
    if (path in rows) return json(rows[path]())
    if (path.startsWith('/storage/v1/object/sign/')) return json([])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill({ status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return { release }
}

/** What's on the page: words and spinners that say it's loading, how many blocks stand in for content, where each named
 *  thing is, and where each card starts. */
const look = (page: Page) => page.evaluate(() => {
  const shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden' }
  const root = document.querySelector('#root')!
  const words: string[] = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) if (/loading|φόρτωση/i.test(walk.currentNode.textContent ?? '') && shown(walk.currentNode.parentElement!)) words.push(walk.currentNode.textContent!.trim())
  const named = new Map<string, number | null>()
  for (const el of root.querySelectorAll('h1, h2, h3, a[href], button, [role=tab]')) {
    const text = (el as HTMLElement).innerText.trim().replace(/\s+/g, ' ')
    if (!text || !shown(el) || el.closest('[aria-hidden=true]')) continue
    const key = `${el.tagName} ${text}`
    named.set(key, named.has(key) ? null : Math.round(el.getBoundingClientRect().top + scrollY)) // named twice: not one thing
  }
  const main = document.querySelector('main') ?? root
  const cards = [...main.querySelectorAll('[class*="rounded-2xl"]')].filter(el => shown(el) && el.getBoundingClientRect().width > 120 && el.getBoundingClientRect().height > 30
    && !el.parentElement?.closest('[class*="rounded-2xl"]')).map(el => ({ top: Math.round(el.getBoundingClientRect().top + scrollY), height: Math.round(el.getBoundingClientRect().height), text: (el as HTMLElement).innerText.trim().replace(/\s+/g, ' ').slice(0, 50) }))
  return { words, spinners: [...root.querySelectorAll('.animate-spin')].filter(shown).length, bones: [...root.querySelectorAll('.bone')].filter(shown).length,
    named: Object.fromEntries([...named].filter((pair): pair is [string, number] => pair[1] !== null)), cards }
})

const settled = async (page: Page) => {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(700) // content fades in
}

const PAGES: (Open & { who: string; paths: string[] })[] = [
  // Home's outline is the usual Home; homework waiting (TRAK-1087) puts To do before Play It Right, which nothing tells
  // before it has come. home-play-it-right-trak1020 checks that one stays still.
  { who: 'player', role: 'player', framed: true, homework: false, paths: ['/player/home'] },
  { who: 'player', role: 'player', framed: true, paths: ['/player/events', '/player/development', '/player/development/reports', '/player/development/reports/ev-3/full',
    '/player/development/play-it-right', '/player/development/play-it-right/topic/tec03',
    `/player/home/self-reflection?day=${day(3)}`, '/player/home/homework/hw-1', '/player/matches', '/player/stats', '/player/card', '/player/card/badges', '/player/profile'] },
  { who: 'player without the player frame', role: 'player', paths: ['/player/home', '/player/matches', '/player/trainings', '/player/season', '/player/event/m-1', '/player/report/ev-3', '/player/feedback/a-3',
    '/player/calendar', '/player/profile', '/player/match/old-0'] },
  { who: 'parent', role: 'parent', paths: ['/parent/home', '/parent/matches', '/parent/season', '/parent/profile', `/parent/profile/child/${ID.player}`, '/parent/assessments', '/parent/assessment/a-3', '/parent/report/ev-3',
    '/parent/event/m-1', '/parent/match/old-0', '/parent/consent'] },
  { who: 'coach', role: 'coach', paths: ['/coach/home', '/coach/schedule', '/coach/matches', '/coach/matches/past', '/coach/training', '/coach/announcements', '/coach/tasks', '/coach/season-plan',
    '/coach/evaluation', '/coach/feedback', '/coach/assess', '/coach/assess?assessment=a-3', '/settings',
    // Opened from them.
    '/coach/matches/m-1', '/coach/matches/m-1?tab=plan', '/coach/matches/m-0?tab=evaluation', '/coach/training/t-1', '/coach/training/t-1?tab=plan', '/coach/training/past', '/coach/training/drills',
    '/coach/training/drills/all', '/coach/training/drills/club', '/coach/training/drills/club/cd-0', '/coach/training/drills/kind/technical', '/coach/training/drills?build=t-1', '/coach/training/drills/d/lib-tag-games', '/coach/events/o-1', '/coach/squad?tab=formations', '/coach/squad/player/sq-1', '/coach/squad/player/sq-1/report',
    '/coach/evaluation/sq-1', '/coach/season-plan/edit/schedule', '/coach/season-plan/edit/reminder', '/settings/club', '/settings/notifications'] },
  { who: 'coach with a squad of 15', role: 'coach', fifteen: true, paths: ['/coach/squad'] },
  { who: 'coach setting up the season plan', role: 'coach', draft: true, paths: ['/coach/season-plan/positions', '/coach/season-plan/objectives', '/coach/season-plan/share'] },
  { who: 'club', role: 'club', paths: ['/club/home', '/club/squads', '/club/coaches', '/club/radar'] },
]

for (const [size, width, height] of [['phone', 390, 844], ['laptop', 1440, 900]] as const) for (const { who, paths, ...as } of PAGES) for (const path of paths) {
  test(`${size}: ${path} for a ${who} opens as its outline, and nothing jumps`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.clock.setFixedTime(NOW)
    const { release } = await backend(context, as, unexpected)
    await page.goto(path)
    await page.waitForFunction(() => !!document.querySelector('#root [role=status]') || (document.querySelector('#root')?.textContent ?? '').length > 0)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const before = await look(page)
    await page.screenshot({ path: info.outputPath('outline.png') })

    await page.evaluate(() => { (window as unknown as { __moves: unknown[] }).__moves.length = 0 })
    release()
    await settled(page)
    const after = await look(page)
    await page.screenshot({ path: info.outputPath('content.png') })
    const moves = await page.evaluate(() => (window as unknown as { __moves: { what: string; by: number }[] }).__moves)

    expect.soft(before.words, 'loading words').toEqual([])
    expect.soft(before.spinners, 'spinners').toBe(0)
    expect.soft(before.bones, 'blocks of the outline').toBeGreaterThan(0)
    expect.soft(after.bones, 'the outline has gone').toBe(0)
    expect.soft(Object.entries(before.named).filter(([name, top]) => name in after.named && Math.abs(after.named[name] - top) > 4).map(([name, top]) => `${name}: ${top} to ${after.named[name]}`),
      'what was on the page stayed where it was').toEqual([])
    expect.soft(after.cards.filter(card => card.top < height - 120 && !before.cards.some(was => Math.abs(was.top - card.top) <= 16)).map(card => `${card.top} ${card.text}`),
      `each card landed where the outline had one (${before.cards.map(card => card.top).join(', ')})`).toEqual([])
    expect.soft(moves.filter(move => Math.abs(move.by) > 12), 'nothing moved as the content came').toEqual([])
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
