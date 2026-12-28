/**
 * TRAK-1018 (Play It Right, new look 8/15, index TRAK-1011): All topics puts an area's stations on a pitch. Each station
 * is a button named in full; the pitch opens on the station with this week's next topic, which has the mascot; a station
 * shows its topics once chosen, by tap or keyboard; a finished one has a tick; a safety topic is never counted.
 * Footballers.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { format, subYears } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type Curriculum } from '@/lib/library/curriculum'

let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })
const name = (id: string) => topicById(c, id)!.name
/** Every round of a topic but the practice. */
const rounds = (id: string) => topicById(c, id)!.rounds.filter(r => r.type !== 'do').map(r => r.id)

let n = 0
function backend({ age, played = [] }: { age: number; played?: string[] }) {
  const me = { id: `player-1018-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: format(subYears(new Date(), age), 'yyyy-MM-dd') }]),
    table('squad_players', [{ id: 'sq-1018', coach_user_id: 'coach-1018', age_group: 'U16', status: 'active', position: 'Midfielder' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
    table('play_it_right_played', played.map(moment_id => ({ moment_id, played_at: new Date().toISOString() }))),
  )
}

const pitch = async (area: string) => {
  await screen.findByRole('region', { name: 'This week' }, { timeout: 8000 })
  return screen.getByRole('list', { name: `${area} stations` })
}
const stations = (list: HTMLElement) => within(list).getAllByRole('button')

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-1018: the pitch map', () => {
  it("opens on the area and station of this week's next topic, which has the mascot; each station is named in full", async () => {
    const user = userEvent.setup()
    // Week 1 is tec05, tac01, phy01, att02: with First touch finished, Look before the ball comes (Find space) is next.
    backend({ age: 16, played: rounds('tec05') })
    renderApp('/player/development/play-it-right')
    const tactical = await pitch('Tactical')
    // In reading order down the pitch, so Tab goes as the eye does.
    expect(stations(tactical).map(b => b.getAttribute('aria-label'))).toEqual(['Find space, 0 of 3 done', 'Keep the ball, 0 of 3 done',
      'Defend together, 0 of 4 done', 'Win it back, 0 of 3 done', 'Build from the back, 0 of 2 done', 'Restarts, 0 of 1 done'])
    const findSpace = within(tactical).getByRole('button', { name: 'Find space, 0 of 3 done' })
    expect(findSpace).toHaveAttribute('aria-pressed', 'true')
    expect(stations(tactical).filter(b => b.querySelector('canvas')).map(b => b.getAttribute('aria-label'))).toEqual(['Find space, 0 of 3 done'])
    expect(within(screen.getByRole('region', { name: 'Find space' })).getAllByRole('link').map(link => link.querySelector('.text-body')?.textContent))
      .toEqual(['tac01', 'tac02', 'tac04'].map(name))

    await user.click(screen.getByRole('button', { name: 'Technical' }))
    const technical = screen.getByRole('list', { name: 'Technical stations' })
    expect(within(technical).getByRole('button', { name: 'Touch, 1 of 3 done' })).toBeInTheDocument()
    // No station there holds the next topic: no mascot, and the first not finished is chosen.
    expect(technical.querySelector('canvas')).toBeNull()
    expect(within(technical).getByRole('button', { name: 'On the ball, 0 of 3 done' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('a station chosen by keyboard shows its topics', async () => {
    const user = userEvent.setup()
    backend({ age: 16, played: rounds('tec05') })
    renderApp('/player/development/play-it-right')
    const tactical = await pitch('Tactical')
    const keep = within(tactical).getByRole('button', { name: 'Keep the ball, 0 of 3 done' })
    keep.focus()
    await user.keyboard('{Enter}')
    expect(keep).toHaveAttribute('aria-pressed', 'true')
    expect(within(tactical).getByRole('button', { name: 'Find space, 0 of 3 done' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('region', { name: 'Keep the ball' })).toHaveTextContent(name('tac03'))
    expect(screen.queryByRole('region', { name: 'Find space' })).toBeNull()
  })

  it('a finished station has a tick; a station with only a safety topic counts nothing', async () => {
    const user = userEvent.setup()
    // At 9, Passing has only tec04, and Off the pitch only the safety topic att17 (att12 and att15 are from 10).
    backend({ age: 9, played: rounds('tec04') })
    renderApp('/player/development/play-it-right')
    const passing = within(await pitch('Technical')).getByRole('button', { name: 'Passing, 1 of 1 done' })
    expect(passing).toHaveTextContent('1 of 1')
    expect(passing.querySelector('.lucide-check')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Attitude' }))
    const off = within(screen.getByRole('list', { name: 'Attitude stations' })).getByRole('button', { name: 'Off the pitch' })
    expect(off).not.toHaveTextContent(/\d of \d/)
    await user.click(off)
    expect(screen.getByRole('region', { name: 'Off the pitch' })).toHaveTextContent(name('att17'))
  })
})
