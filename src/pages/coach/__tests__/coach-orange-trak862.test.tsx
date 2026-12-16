/**
 * TRAK-862 (Coach look extras 1/4, Pen, Imad 16 Dec): on a coach's screens Create and each page's main button are
 * orange, with pine words on them, and every button is a pill. Next steps in a list, Next between steps and a picked
 * choice stay pine. Players' and parents' buttons don't change. Test people are named after footballers.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const SRC = join(__dirname, '../../..')
const read = (file: string) => readFileSync(join(SRC, file), 'utf8')
const lineOf = (file: string, marker: string) => {
  const lines = read(file).split('\n').filter(line => line.includes(marker))
  expect([file, marker, lines.length]).toEqual([file, marker, 1])
  return lines[0]
}

/** WCAG relative luminance of "r g b". */
const luminance = (rgb: string) => {
  const [r, g, b] = rgb.trim().split(/\s+/).map(Number).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const token = (block: string, name: string) => block.match(new RegExp(`${name}:\\s*([\\d ]+);`))![1]

describe('TRAK-862: orange main buttons and pills, on coach screens only', () => {
  const css = read('index.css')

  it('pine words on the orange pass 4.5:1, whatever the language', () => {
    const light = css.slice(css.indexOf(':root.trak-pine[data-theme="light"] {'))
    const [a, b] = [luminance(token(light, '--t-you')), luminance(token(light, '--t-on-you'))]
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5)
  })

  it("the coach's screens alone get the pill and the orange: the family frames set data-frame", () => {
    expect(css).toMatch(/:root\[data-layout="coach"\]:not\(\[data-frame\]\) \{ --radius-button: 9999px; --button-main: rgb\(var\(--t-you\)\); --button-main-ink: rgb\(var\(--t-on-you\)\); \}/)
    expect(css).toContain('.pine-buttons { --button-main: initial; --button-main-ink: initial; }')
    expect(read('components/trak/FamilyFrame.tsx')).toContain('root.dataset.frame = who')
  })

  it("Arc's buttons, split buttons, Create, the bell and the calendar read the coach's tokens, and fall back to what they were", () => {
    const button = read('components/arc/button/button.module.css')
    expect(button).toContain('border-radius: var(--radius-button, var(--radius-control));')
    expect(button).toContain('.primary { color: var(--button-main-ink, var(--accent-foreground)); background: var(--button-main, var(--accent)); border-color: var(--button-main, var(--accent)); }')
    const split = read('components/arc/split-button/split-button.module.css')
    expect(split).toMatch(/\.group \{[^}]*border: 1px solid var\(--button-main, var\(--accent\)\); border-radius: var\(--radius-button, var\(--radius-control\)\); background: var\(--button-main, var\(--accent\)\);/)
    expect(split).not.toMatch(/\.(group|primary, \.trigger) \{[^}]*[^,] var\(--accent\)/)
    const morph = read('components/arc/action-morph/action-morph.module.css')
    expect(morph).toContain('.root[data-anchor="top"] .fab { background: var(--button-main, var(--accent)); color: var(--button-main-ink, var(--accent-foreground));')
    expect(morph).toContain('.root[data-anchor="bottom"][data-view="fab"] .fab { background: var(--button-main, transparent); color: var(--button-main-ink, var(--accent)); }')
    expect(read('components/arc/notification-center/notification-center.module.css')).toMatch(/^\.trigger \{[^}]*border-radius: var\(--radius-button, 12px\);/)
    expect(lineOf('components/trak/HomeHeader.tsx', 'className="w-[42px] h-[42px]')).toContain('rounded-[var(--radius-button,0.75rem)]')
  })

  // Pen: Home's to-dos, the Events and Matches lists' next steps, Next between steps and a picked choice are pine.
  it.each([
    ['pages/coach/CoachHomePage.tsx', 'pt-5 pb-24">'],
    ['components/coach/games/MatchAction.tsx', '<SplitButton className={NEXT_STEP_WIDTH}'],
    ['pages/coach/training/CoachTraining.tsx', '<SplitButton className={NEXT_STEP_WIDTH} label={action.label}'],
    ['pages/coach/CoachSchedule.tsx', 'mt-3 flex flex-wrap items-center justify-end gap-2">'],
    ['pages/coach/CoachFeedbackPage.tsx', "aria-label={t('coachSquad:assessName'"],
    ['components/coach/games/GamePlan.tsx', "t('coachMatches:nextLineUp')"],
    ['components/coach/games/Evaluation.tsx', '{next(step)}</Button>'],
    ['pages/coach/CoachAssessPage.tsx', "disabled={(stepId === 'player' && !playerReady)"],
    ['components/coach/season-plan/ObjectivesStep.tsx', "t('seasonPlan:nextShare')"],
    ['pages/coach/CoachSeasonPlan.tsx', "t('seasonPlan:nextPositions')"],
    ['pages/coach/training/Planner.tsx', "t('coachTraining:nextNamed'"],
    ['components/coach/season-plan/PositionsStep.tsx', "t('seasonPlan:nextPlayerObjectives')"],
    ['components/coach/season-plan/PositionsStep.tsx', 'loading={saveAnswer.isPending || watch.isPending}'],
    ['components/coach/season-plan/PositionsStep.tsx', 'onClick={() => place.mutate({ player, position: position.value })}'],
    ['components/coach/season-plan/Evaluation.tsx', "change(open.id, { rated: true, done: true })"],
    ['components/coach/QuickAdd.tsx', "variant={value === v ? 'primary' : 'secondary'}"],
  ])('%s (%s) stays pine', (file, marker) => {
    expect(lineOf(file, marker)).toContain('pine-buttons')
  })
})

// A match's review step: its own Share plan is the page's one main button, so the header has no Review & share (Pen).
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const phoneTZ = process.env.TZ
beforeAll(() => { process.env.TZ = 'Asia/Dubai' })
afterAll(() => { process.env.TZ = phoneTZ })
const COACH = { id: 'coach-862' }

function game() {
  const kickOff = Math.ceil((Date.now() + 5 * DAY) / MINUTE) * MINUTE
  const at = new Date(kickOff + 4 * 60 * MINUTE).toISOString()
  return {
    id: 'g1', coach_user_id: COACH.id, squad: 'U16', title: 'vs Parkview Athletic', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: at.slice(0, 10), start_time: `${at.slice(11, 16)}:00`, end_time: null, meet_time: null,
    opponent: 'Parkview Athletic', home_away: 'home', venue: 'Rehearsal Park', kit: null, kit_snapshot: null,
    family_note: null, notes: null, series_id: null, training_themes: [], cancel_reason: null,
  }
}

beforeEach(() => {
  signInAs(COACH)
  server.use(
    table('season_plans', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Carlo Ancelotti', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Trak Test Academy', logo_url: null }]),
    table('squad_players', [{ id: 'pirlo', coach_user_id: COACH.id, player_name: 'Andrea Pirlo', age_group: 'U16', status: 'active', shirt_number: 21, position: 'Midfielder', created_at: '2026-10-01T08:00:00Z' }]),
    table('event_confirmations', []),
    table('event_absences', []),
    rpc('coach_squad_player_consent_required', () => false),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('notification_settings', []),
    table('coach_calendar_events', [game()]),
    table('game_plans', []),
    table('game_plan_players', []),
    http.get(`${SUPABASE_URL}/rest/v1/game_shares`, () => HttpResponse.json([])),
    rpc('game_plan_changes', () => []),
    rpc('feature_on', () => true),
    table('game_evaluations', []),
    table('game_evaluation_players', []),
    table('game_evaluation_notes', []),
    table('squad_player_also_plays', []),
    table('squad_player_roles', []),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

/** The header's Review & share: not the stepper's step of the same name. */
const headerReview = () => screen.queryAllByRole('button', { name: 'Review & share' })
  .filter(button => !within(screen.getByRole('navigation', { name: 'Game plan' })).queryAllByRole('button').includes(button))

describe("TRAK-862: one main button on a match's page", { timeout: 30_000 }, () => {
  it('Tactics has the header\'s Review & share; Review & share has its own Share plan and no header one', async () => {
    const first = renderApp('/coach/matches/g1?tab=plan')
    await screen.findByRole('button', { name: 'Next: Line-up and jobs' })
    expect(headerReview()).toHaveLength(1)
    first.unmount()

    renderApp('/coach/matches/g1?tab=plan&step=share')
    await screen.findByRole('region', { name: 'Game plan review' })
    expect(screen.getByRole('button', { name: 'Share plan' })).toBeInTheDocument()
    expect(headerReview()).toHaveLength(0)
  })
})
