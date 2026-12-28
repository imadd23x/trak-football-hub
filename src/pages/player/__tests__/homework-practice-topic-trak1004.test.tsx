/**
 * TRAK-1004 (Play It Right, new look 13/15, index TRAK-1011): on the player's Home, homework that is a topic's practice
 * opens its topic; homework given before report day offered practices still opens its own page. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { addDays, format, parseISO } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import CURRICULUM from '@/lib/library/curriculum.json'
import EN from '@/locales/en/homework.json'
import { dayInZone } from '@/lib/evaluation'
import { topicPath } from '@/lib/play-it-right-player'

const topic = (id: string) => CURRICULUM.topics.find(t => t.id === id)!

afterEach(() => { cleanup(); localStorage.clear() })

const today = dayInZone('UTC', new Date())
const shift = (days: number) => format(addDays(parseISO(today), days), 'yyyy-MM-dd')
const row = (id: string, drill: string) => ({ id, area: 'technical', drill, per_week: 2, starts_on: shift(-3), ends_on: shift(25), homework_done: [] })

let n = 0
function backend(rows: ReturnType<typeof row>[]) {
  const me = { id: `player-1004-${++n}` }
  signInAs(me)
  const season = {
    squad: 'U16', squad_player_id: 'sq-1004', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
    starts_on: shift(-60), ends_on: shift(60), shared_at: `${shift(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
    last_evaluation_on: shift(-3), time_zone: 'UTC', objectives: [], season_objectives: [],
  }
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1004', coach_user_id: 'coach-1004', age_group: 'U16', status: 'active', player_reflections: [{ report_day: null }] }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    table('player_reflections', []), table('game_lineup_for_players', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpcRows('season_plan_for_player', [season]), rpc('my_locked_reports', () => []),
    http.get(`${SUPABASE_URL}/rest/v1/player_homework`, () => HttpResponse.json(rows)),
  )
}

describe("TRAK-1004: the player's homework", () => {
  it('a practice opens its topic; homework given before still opens its own page', async () => {
    backend([row('hw-new', 'tec04'), row('hw-old', 'wall-passes')])
    renderApp('/player/home')
    const practice = await screen.findByRole('link', { name: topic('tec04').name }, { timeout: 8000 })
    expect(practice).toHaveAttribute('href', topicPath('tec04'))
    expect(screen.getByRole('link', { name: EN['wall-passes'].name })).toHaveAttribute('href', '/player/home/homework/hw-old')
  }, 20_000)
})
