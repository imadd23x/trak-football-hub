import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { authHandlers, consentBatchFromSingle, rpc, table, SUPABASE_URL } from './supabase'

// TRAK-312: the roster-wide consent check is answered from each test's single-child answers.
// TRAK-528: a player's page lists his sent reports; none unless a test says so. TRAK-529: so do the family's Homes.
// TRAK-579: the player's Home asks for My tasks; none unless a test says so. TRAK-601: and for training plans; none either.
export const server = setupServer(...authHandlers(), consentBatchFromSingle(), table('report_for_player', []), table('report_for_family', []),
  rpc('my_tasks', () => []), rpc('child_training_plan', () => []),
  // TRAK-603: and the bell for announcements; none either.
  rpc('my_announcements', () => []),
  // TRAK-638: Training › Drills asks for the academy's club drills; none unless a test says so.
  table('club_drills', []),
  // TRAK-681 fix 11: every signed-in page reads what the person has seen from their account (none), and saves marks.
  table('user_seen_marks', []), http.post(`${SUPABASE_URL}/rest/v1/user_seen_marks`, () => new HttpResponse(null, { status: 201 })),
  // TRAK-778: Play It Right reads the moments the player has played (none) and saves each one played.
  table('play_it_right_played', []), http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => new HttpResponse(null, { status: 201 })),
  // TRAK-1001: a Play It Right topic asks who the player can call; nothing on file unless a test says so.
  rpc('my_help_contacts', () => []),
  // TRAK-413: a signed-in account that never picked a language, read in Greek, fills it in; nothing is filled unless a
  // test says so. Only that call (language=is.null): any other profile update still needs its own handler.
  http.patch(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) =>
    new URL(request.url).searchParams.get('language') === 'is.null' ? HttpResponse.json(null) : undefined))
