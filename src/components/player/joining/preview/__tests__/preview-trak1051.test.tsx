/**
 * TRAK-1051 (Player onboarding 7/11, index TRAK-1044): the welcome's preview shows the rest: the Coach's Evaluation, the
 * homework, the report, the objectives and the season, in the mockup's order, then starts again. Everyone in it is invented.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, render, within } from '@testing-library/react'
import { showLanguage } from '@/lib/i18n'
import { matchTitle } from '@/lib/player-matches'
import { BEATS, READ } from '../beats'
import Preview from '../Preview'
import { samplePlayed } from '../sample'

vi.mock('motion/react', async original => ({ ...await original<typeof import('motion/react')>(), useReducedMotion: () => false }))

/** Time passes, a beat at a time, as each one sets the next. */
const wait = (ms: number) => { for (let at = 0; at < ms; at += 50) act(() => { vi.advanceTimersByTime(50) }) }
const open = () => document.querySelector('[data-open]')?.getAttribute('data-sheet') ?? 'home'
const part = (name: string) => within(document.querySelector<HTMLElement>(`[data-part="${name}"], [data-sheet="${name}"]`)!)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('TRAK-1051: the preview shows the rest', () => {
  it('plays the scenes in the mockup\'s order and time, then starts again', () => {
    render(<Preview />)
    const seen: [string, number][] = []
    for (let at = 0; at < 30_000; at += 50) {
      if (seen.at(-1)?.[0] !== open()) seen.push([open(), at])
      wait(50)
    }
    expect(seen).toEqual([
      ['home', 0], ['plan', 2350], ['home', 7450], ['evaluation', 9000], ['home', 13_100], ['report', 15_700], ['home', 18_600],
      // Round again, after 23 seconds.
      ['plan', 25_350],
    ])
    // Home's last parts, in their order.
    expect(BEATS.slice(-3).map(beat => beat.at)).toEqual(['working', 'working', 'season'])
  })

  it('every part a moment names is there to scroll to', () => {
    render(<Preview />)
    for (const { at, see, sheet, read } of BEATS) {
      if (at) expect(document.querySelector(`[data-part="${at}"]`), at).not.toBeNull()
      if (see) expect(document.querySelector(`[data-see="${see}"]`), see).not.toBeNull()
      if (read) expect(document.querySelector(`[data-sheet="${sheet}"]`)!.querySelector((READ[read].first ?? READ[read].shows)!), read).not.toBeNull()
    }
  })

  it('from the coach, as Home has it (TRAK-1087): the homework done once more, the evaluation, the report', () => {
    render(<Preview />)
    expect(document.querySelector('[data-part="coach"]')).toHaveTextContent(
      /^To do0 of 1 doneWall passes, weaker foot.*1 of 3 this weekDoneCoach's Evaluation2–1at Wrenfold3 JanYour new report$/)
    wait(13_100 + 500)
    expect(part('coach').getByRole('listitem')).toHaveTextContent('2 of 3 this week')
  })

  it('the Coach\'s Evaluation of a played match, as the match page shows it', () => {
    render(<Preview />)
    const sheet = part('evaluation')
    expect(sheet.getByText('at Wrenfold')).toBeInTheDocument()
    expect(sheet.getByText('2–1')).toBeInTheDocument()
    // In midfield, to match the job, with ten team-mates round them.
    const you = sheet.getByRole('img', { name: 'You started. 1 goal' })
    expect(you.querySelectorAll('[data-mate]')).toHaveLength(10)
    expect(you.querySelector('text')).toHaveTextContent('8')
    expect(sheet.getByRole('region', { name: /^Coach's Evaluation/ })).toHaveTextContent(
      /You found the half-turn early and we played through them\..*Your jobPlay forward on the half-turnDone.*Your normal gameDone, and more$/)
  })

  it('the report: Your progress, with a tile per rating band and the season so far', () => {
    render(<Preview />)
    const sheet = part('report')
    expect(sheet.getByText('Your progress')).toBeInTheDocument()
    expect(sheet.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'TechnicalSame band as the last reportGood', 'TacticalUp from SteadyGood', 'PhysicalSame band as the last reportSteady', 'AttitudeSame band as the last reportGood',
    ])
    expect(sheet.getByText('Season so far')).toBeInTheDocument()
  })

  it('an objective goes a step up while Working on is on the screen, then the season\'s numbers', () => {
    render(<Preview />)
    expect(part('working').getByText('Working on')).toBeInTheDocument()
    expect(part('working').getAllByRole('listitem')[0]).toHaveTextContent(/Plays forward on the half-turn.*Some progress$/)
    wait(18_600 + 900)
    expect(part('working').getAllByRole('listitem')[0]).toHaveTextContent(/On track from Some progress$/)
    expect(part('season').getByText('Your season')).toBeInTheDocument()
    expect(document.querySelector('[data-part="season"] dl')).toHaveTextContent('Matches12Goals3Assists4Trainings28')
  })

  it('a match\'s title is in the player\'s language', async () => {
    const match = samplePlayed()
    expect(matchTitle({ ...match, opponent: 'Larkmere', home_away: 'home' })).toBe('vs Larkmere')
    expect(matchTitle(match)).toBe('at Wrenfold')
    await showLanguage('el')
    onTestFinished(() => showLanguage('en'))
    expect(matchTitle({ ...match, opponent: 'Γαλανόκαμπος', home_away: 'home' })).not.toMatch(/[A-Za-z]/)
    expect(matchTitle(samplePlayed())).not.toMatch(/[A-Za-z]/)
  })
})
