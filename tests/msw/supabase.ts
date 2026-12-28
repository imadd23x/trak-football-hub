import { http, HttpResponse, type HttpHandler } from 'msw'
import { authUserForToken } from './auth-sessions'

export const SUPABASE_URL = 'https://test.supabase.co'

const SINGLE_OBJECT_ACCEPT = 'application/vnd.pgrst.object+json'

/**
 * PostgREST returns a bare object (not an array) when the client sends the
 * pgrst.object Accept header, and a 406/PGRST116 when it asks for one object
 * and the result set isn't exactly one row.
 *
 * In the pinned supabase-js / postgrest-js version, only `.single()` sends
 * that Accept header; `.maybeSingle()` fetches a plain list and unwraps (or
 * errors on) cardinality client-side instead. So this handler's bare-object
 * and 406/PGRST116 branches are exercised by `.single()` callers, while
 * `.maybeSingle()` callers always hit the plain-array branch. Reproducing
 * PostgREST's actual response shapes exactly — rather than hand-rolling a
 * fake client — is the whole reason MSW was chosen: an empty result and a
 * permission failure must not render identically in the app.
 */
function respond(rows: Record<string, unknown>[], accept: string) {
  if (!accept.includes(SINGLE_OBJECT_ACCEPT)) return HttpResponse.json(rows)
  if (rows.length !== 1) {
    return HttpResponse.json(
      {
        code: 'PGRST116',
        details: `Results contain ${rows.length} rows`,
        hint: null,
        message: 'JSON object requested, multiple (or no) rows returned',
      },
      { status: 406 },
    )
  }
  return HttpResponse.json(rows[0])
}

export function table(name: string, rows: Record<string, unknown>[]): HttpHandler {
  return http.get(`${SUPABASE_URL}/rest/v1/${name}`, ({ request }) =>
    respond(rows, request.headers.get('Accept') ?? ''),
  )
}

/** TRAK-1043: a guardian's sent reports. Their lists get each report's day and bands (loadParentCards' select); the
 *  report itself comes from open_family_report(). `onRead` hears each request. */
export function parentReports(rows: { evaluation_id: string; sent_at: string; report: object; note?: string }[], onRead: (what: string) => void = () => {}): HttpHandler[] {
  return [
    http.get(`${SUPABASE_URL}/rest/v1/report_for_family`, () => {
      onRead('report_for_family')
      return HttpResponse.json(rows.map(({ evaluation_id, sent_at, report }) => {
        const { squad_player_id, report_day, assessments, before_season } = report as Record<string, unknown>
        return { evaluation_id, sent_at, squad_player_id, report_day, assessments, before_season }
      }))
    }),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/open_family_report`, async ({ request }) => {
      const { p_evaluation_id } = await request.json() as { p_evaluation_id: string }
      onRead(`open_family_report ${p_evaluation_id}`)
      return HttpResponse.json(rows.filter(row => row.evaluation_id === p_evaluation_id).map(row => ({ note: '', ...row })))
    }),
  ]
}

/** A set-returning RPC answered like a table read (one row for .maybeSingle()). */
export function rpcRows(name: string, rows: Record<string, unknown>[]): HttpHandler {
  return http.post(`${SUPABASE_URL}/rest/v1/rpc/${name}`, ({ request }) =>
    respond(rows, request.headers.get('Accept') ?? ''),
  )
}

export function rpcError(name: string, status: number, body: object): HttpHandler {
  return http.post(`${SUPABASE_URL}/rest/v1/rpc/${name}`, () =>
    HttpResponse.json(body, { status }),
  )
}

export function tableError(name: string, status: number, body: object): HttpHandler {
  return http.get(`${SUPABASE_URL}/rest/v1/${name}`, () =>
    HttpResponse.json(body, { status }),
  )
}

export function insertInto(
  name: string,
  makeRow: (body: Record<string, unknown>) => Record<string, unknown>,
): HttpHandler {
  return http.post(`${SUPABASE_URL}/rest/v1/${name}`, async ({ request }) => {
    const raw = await request.json()
    const body = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>
    const row = makeRow(body)
    const accept = request.headers.get('Accept') ?? ''
    const prefer = request.headers.get('Prefer') ?? ''
    if (!prefer.includes('return=representation')) {
      return new HttpResponse(null, { status: 201 })
    }
    return respond([row], accept)
  })
}

/** Auth hydration and telemetry verify the exact bearer token through Auth. */
export function authHandlers(): HttpHandler[] {
  return [
    // Default empty child-login state for unrelated journey fixtures. Tests
    // exercising TRAK-84 register explicit replies, including failure cases.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/get_my_child_logins`, () => HttpResponse.json([])),
    // TRAK-99: a player the consent gate refuses defaults to "no parent yet".
    // Asked only after that gate said no; tests of the reason register their own.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_player_wait_reason`, () => HttpResponse.json('parent')),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/get_my_child_credentials`, () => HttpResponse.json([])),
    // TRAK-98: no approved child waiting to sign up, unless a test says so.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/get_my_approved_children_awaiting_signup`, () => HttpResponse.json([])),
    // TRAK-104: a signed-in player's session is live unless a test says otherwise.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/my_session_is_live`, () => HttpResponse.json(true)),
    // TRAK-426: every academy feature is off unless a test switches it on, as the app treats a failed read. Answered at
    // once, so a page that waits for a switch (the old log's pages) isn't held by a failed read and its retry.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/feature_on`, () => HttpResponse.json(false)),
    // TRAK-441: the family's event pages ask for family_look.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/family_feature_on`, () => HttpResponse.json(false)),
    // TRAK-133: Home and Settings ask whether this person has a calendar link.
    // None unless a test says so; the calendar tests register their own replies.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/my_calendar_link`, () => HttpResponse.json([])),
    // TRAK-203: the event form reads the coach's saved squad kits. None unless a
    // test says so; the kit tests register their own replies.
    http.get(`${SUPABASE_URL}/rest/v1/coach_team_kits`, () => HttpResponse.json([])),
    http.get(`${SUPABASE_URL}/auth/v1/user`, ({ request }) => {
      const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
      const user = authUserForToken(token)
      return user ? HttpResponse.json(user)
        : HttpResponse.json({ message: 'Unknown synthetic token' }, { status: 401 })
    }),
    http.post(`${SUPABASE_URL}/auth/v1/token`, () =>
      HttpResponse.json({ error: 'not_implemented' }, { status: 400 }),
    ),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () =>
      new HttpResponse(null, { status: 201 }),
    ),
  ]
}

/**
 * A SECURITY DEFINER function called through PostgREST. `reply` receives the
 * posted arguments and returns either the function's result, or an error the
 * way Postgres raises one — `{ status, body }` — so a RAISE EXCEPTION can be
 * reproduced rather than approximated.
 */
export function rpc(
  name: string,
  reply: (args: Record<string, unknown>) => unknown | { status: number; body: object },
): HttpHandler {
  return http.post(`${SUPABASE_URL}/rest/v1/rpc/${name}`, async ({ request }) => {
    const args = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const out = reply(args) as { status?: number; body?: object }
    if (out && typeof out === 'object' && 'status' in out && 'body' in out) {
      return HttpResponse.json(out.body as object, { status: out.status as number })
    }
    return HttpResponse.json(out ?? null)
  })
}

/**
 * TRAK-312: coach pages ask about consent once for a whole roster (`coach_squad_players_consent_pending`). Tests
 * describe consent one child at a time (`coach_squad_player_consent_required`), so by default the batch is answered
 * by asking that single check for each id, through whatever the test set up. One failed or missing answer fails the
 * whole batch, as a failed request does in the app. A test can still answer the batch itself with `rpc()`.
 */
export function consentBatchFromSingle(): HttpHandler {
  return http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_players_consent_pending`, async ({ request }) => {
    const { p_squad_player_ids: ids = [] } = (await request.json().catch(() => ({}))) as { p_squad_player_ids?: string[] }
    const headers = new Headers(request.headers)
    headers.set('Content-Type', 'application/json')
    const answers = await Promise.all(ids.map(async id => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_player_consent_required`,
        { method: 'POST', headers, body: JSON.stringify({ p_squad_player_id: id }) })
      const body = await res.json().catch(() => null)
      return { id, ok: res.ok && typeof body === 'boolean', status: res.status, body }
    }))
    const failed = answers.find(a => !a.ok)
    if (failed) return HttpResponse.json(failed.body ?? { message: 'The consent check gave no answer' }, { status: failed.status >= 400 ? failed.status : 500 })
    return HttpResponse.json(answers.filter(a => a.body === true).map(a => a.id))
  })
}
