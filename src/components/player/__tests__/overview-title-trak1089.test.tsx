/**
 * TRAK-1089: the story's Overview title, "Your game, {first name}.", is kit lettering too big for a long word on a
 * phone: "Konstantinos", or Greek's "παιχνίδι", ran past the screen with the card and Start my story. The title now
 * shrinks until its longest word fits, and keeps its size when it already fits. jsdom has no layout, so the widths are
 * stood in: the line is 300 px, the long word 600 at full size. Synthetic names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Overview } from '@/components/player/story/Overview'
import type { FamilyReport } from '@/lib/player-report'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'player-1089' } }) }))
vi.mock('@/lib/player-shirt', () => ({ usePlayerShirt: () => ({ data: { shirt: 7 } }) }))

const one = (name: string): FamilyReport => ({
  evaluation_id: 'ev-1089', sent_at: '2026-12-02T09:00:00Z', note: '', coachName: null,
  report: {
    squad_player_id: 'sq-1089', player_name: name, squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-11-05',
    report_day: '2026-12-02', last_report_day: null, before_season: null, assessments: [], matches: [], objectives: [],
    trainings: { attended: 0, total: 0 },
  },
} as unknown as FamilyReport)

/** The title's full size is 88 px; at it, a word over the 300 px line is `wide` px. */
function widths(wide: number) {
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const style = real(el, pseudo)
    return el instanceof HTMLElement && el.id === 'story-overview' ? new Proxy(style, {
      get: (s, key) => key === 'fontSize' ? '88px' : typeof Reflect.get(s, key) === 'function' ? Reflect.get(s, key).bind(s) : Reflect.get(s, key),
    }) : style
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.id === 'story-overview' ? wide : 100
  })
}
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('TRAK-1089: the Overview title fits a phone', () => {
  it('a first name too long for the line shrinks the title until it fits, whole', () => {
    widths(600)
    render(<Overview one={one('Konstantinos Papadopoulos')} />)
    const title = screen.getByRole('heading', { name: 'Your game, Konstantinos.' })
    expect(title.style.fontSize).toBe('44px')
  })

  it('a title that fits keeps its size', () => {
    widths(300)
    render(<Overview one={one('Max Lee')} />)
    expect(screen.getByRole('heading', { name: 'Your game, Max.' }).style.fontSize).toBe('')
  })
})
