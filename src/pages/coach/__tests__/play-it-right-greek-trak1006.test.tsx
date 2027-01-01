/**
 * TRAK-1006 (Play It Right, new look 14/15, index TRAK-1011): a coach reading Greek picks and reads a topic in Greek. The
 * homework's title is stored in English, whoever sends it, so each reader sees it in their own language.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { i18n, showLanguage } from '@/lib/i18n'
import { loadCurriculum, topicById } from '@/lib/library/curriculum'
import ENGLISH from '@/lib/library/curriculum.json'
import { topicTitle } from '@/lib/play-it-right-homework'
import common from '@/locales/el/common.json'
import words from '@/locales/el/coachTasks.json'

const COACH = { id: 'coach-1006' }
/** What the coach sent before, as stored: in English. */
const SENT = ENGLISH.topics.find(t => t.id === 'tac01')!
let sent: Record<string, unknown>[]
beforeEach(() => {
  signInAs(COACH)
  sent = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [{ id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1', age: 15, position: 'Defender' }]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'tasks'),
    rpc('coach_tasks', () => [{ task_id: 't-1', squad: 'U16', player_name: null, title: `Play It Right: ${SENT.name}`, answer_kind: 'done', due_at: null, time_zone: 'Europe/Athens', sent_at: '2026-12-20T10:00:00Z' }]),
    rpc('send_play_it_right_topic', args => { sent.push(args); return 'task-1' }),
    table('season_plans', []), table('player_objectives', []), rpcRows('coach_player_birth_dates', []), table('play_it_right_homework', []),
  )
})
afterEach(async () => { cleanup(); localStorage.clear(); await i18n.changeLanguage('en') })

describe('TRAK-1006: a coach reading Greek', { timeout: 30_000 }, () => {
  it('picks a topic in Greek; its title goes out in English, and what was sent is listed in Greek', async () => {
    await showLanguage('el')
    const [el, en] = await Promise.all([loadCurriculum('el'), loadCurriculum()])
    renderApp('/coach/tasks')
    expect(await screen.findByText(`Play It Right: ${topicById(el, 'tac01')!.name}`, {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(SENT.name))).toBeNull()

    await userEvent.click(await screen.findByRole('button', { name: words.sendHomework }))
    const radios = within(await screen.findByRole('group', { name: words.thisWeeksTopics })).getAllByRole('radio')
    expect(radios.map(r => r.closest('label')!.querySelector('strong')!.textContent)).toEqual(['tec05', 'tac01', 'phy01', 'att02'].map(id => topicById(el, id)!.name))
    // pickDate reads English names only.
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${words.due}`) }))
    const date = await screen.findByRole('dialog', { name: new RegExp(`^${words.due}`) })
    const today = date.querySelector(`[data-present] [data-date="${localTodayISO()}"]`)
    await userEvent.click(today ?? within(date).getByRole('button', { name: common.done }))
    await userEvent.click(screen.getByRole('button', { name: words.send }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ p_topic: 'tec05', p_topic_name: topicById(en, 'tec05')!.name, p_why_line: topicById(el, 'tec05')!.idea })
  })

  it('a title is as stored in English, when it is no topic\'s, and until the topics are in', async () => {
    const [el, en] = await Promise.all([loadCurriculum('el'), loadCurriculum()])
    expect(topicTitle('Play It Right: First touch', el)).toBe(`Play It Right: ${topicById(el, 'tec05')!.name}`)
    for (const c of [en, undefined]) expect(topicTitle('Play It Right: First touch', c)).toBe('Play It Right: First touch')
    expect(topicTitle('First touch', el)).toBe('First touch')
    expect(topicTitle('Play It Right: Match day', el)).toBe('Play It Right: Match day')
  })
})
