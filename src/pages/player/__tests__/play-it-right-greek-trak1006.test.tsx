/**
 * TRAK-1006 (Play It Right, new look 14/15, index TRAK-1011): with the app in Greek a player's topic reads in Greek, on
 * its page and all through its lesson, and homework a coach sent is named in Greek. The words themselves:
 * src/lib/library/__tests__/curriculum-greek-trak1006.test.ts. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { i18n, showLanguage } from '@/lib/i18n'
import { loadCurriculum, topicById, type RoundOf } from '@/lib/library/curriculum'
import { PLAY_IT_RIGHT } from '@/lib/play-it-right-player'
import { BandHomework } from '@/components/coach/season-plan/HomeworkParts'
import playItRight from '@/locales/el/playItRight.json'

function backend(played: string[]) {
  const me = { id: 'player-1006' }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Άγγελος Χαριστέας' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: `${new Date().getUTCFullYear() - 15}-01-01` }]),
    table('squad_players', [{ id: 'sq-1006', coach_user_id: 'coach-1006', age_group: 'U16', status: 'active', position: 'Defender' }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => []),
    rpc('my_tasks', () => [{
      task_id: 'task-1006', title: 'Play It Right: First touch', source_type: 'play_it_right', source_id: 'h-1006', answer_kind: 'done',
      due_at: '2099-12-31T22:00:00Z', time_zone: 'Europe/Athens', answered: false, outdated: false, updated: false, coach_name: 'Ότο Ρεχάγκελ', sent_at: '2026-12-28T09:00:00Z',
    }]),
    rpc('my_play_it_right_homework', () => [{ part: 'tec05', moment_ids: [], why_line: null }]),
    table('play_it_right_best', []),
    table('play_it_right_played', played.map(moment_id => ({ moment_id, played_at: '2026-12-20T10:00:00Z' }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => new HttpResponse(null, { status: 201 })),
  )
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
/** What the page says in Latin letters, the names aside (DEV is a test build's own badge). */
const english = (el: HTMLElement) => el.textContent!.replace(/Play It Right|Trak|Crescent Park|DEV/g, '').match(/[A-Za-z]{2,}/g) ?? []

afterEach(async () => { cleanup(); localStorage.clear(); sessionStorage.clear(); await i18n.changeLanguage('en') })

describe('TRAK-1006: Play It Right in Greek', () => {
  it("a topic's page and its lesson: no English, and Finish the line reads as one sentence", async () => {
    await showLanguage('el')
    const topic = topicById(await loadCurriculum('el'), 'tec05')!
    const fill = topic.rounds.find((r): r is RoundOf<'fill'> => r.type === 'fill')!
    // Played up to Finish the line.
    backend(topic.rounds.slice(0, topic.rounds.indexOf(fill)).map(r => r.id))
    renderApp(`${PLAY_IT_RIGHT}/topic/tec05`)
    const card = within(await screen.findByRole('article', { name: topic.name }, { timeout: 8000 }))
    expect(screen.getByText(topic.idea)).toBeInTheDocument()
    expect(english(document.body)).toEqual([])

    await userEvent.click(card.getByRole('button', { name: playItRight.playTopic }))
    for (const word of fill.words) expect(await screen.findByRole('button', { name: word }, { timeout: 8000 })).toBeInTheDocument()
    await press(fill.words[0])
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(fill.line.replace('___', fill.words[0]))
    expect(screen.getByText(fill.why)).toBeInTheDocument()
    expect(english(document.body)).toEqual([])
  }, 30_000)

  it('homework from the coach is the topic in Greek, though its title is stored in English', async () => {
    await showLanguage('el')
    const topic = topicById(await loadCurriculum('el'), 'tec05')!
    backend([])
    renderApp('/player/home')
    await waitFor(() => expect(screen.getAllByRole('link', { name: topic.name }).length).toBeGreaterThan(0), { timeout: 8000 })
    expect(screen.queryByText(/First touch/)).toBeNull()
  }, 30_000)

  it("a practice given on report day has its topic's name in Greek", async () => {
    await showLanguage('el')
    const topic = topicById(await loadCurriculum('el'), 'tec04')!
    render(<BandHomework band="technical" player={{ age: 15, position: null }} low pick={{ drill: 'tec04', per_week: 1 }} until="2027-01-20" onChange={() => {}} />)
    expect(screen.getByText(topic.name)).toBeInTheDocument()
  })
})
