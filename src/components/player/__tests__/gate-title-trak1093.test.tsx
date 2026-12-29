/**
 * TRAK-1093: the locked report's "Self-reflection first" is kit lettering too big for Greek's "αυτοαξιολόγηση" on a
 * phone: it widened the gate past the screen, Start with it. The heading now shrinks until the word fits, and keeps its
 * size when it already fits. jsdom has no layout, so the widths are stood in: the line is 300 px, the long word 600 at
 * full size. Synthetic report.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReportGate } from '@/components/player/SelfReflectionCard'
import { showLanguage } from '@/lib/i18n'
import type { FamilyReport } from '@/lib/player-report'

const one = {
  evaluation_id: 'ev-1093', sent_at: '2026-10-07T09:00:00Z', note: '', coachName: null, locked: true,
  report: {
    squad_player_id: 'sq-1093', player_name: 'Max Lee', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-09-01',
    report_day: '2026-10-07', last_report_day: null, before_season: null, assessments: [], matches: [], objectives: [],
    trainings: { attended: 0, total: 0 },
  },
} as unknown as FamilyReport

/** The heading's full size is 44 px; at it, its longest word is `wide` px on a 300 px line. */
function widths(wide: number) {
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const style = real(el, pseudo)
    return el instanceof HTMLHeadingElement ? new Proxy(style, {
      get: (s, key) => key === 'fontSize' ? '44px' : typeof Reflect.get(s, key) === 'function' ? Reflect.get(s, key).bind(s) : Reflect.get(s, key),
    }) : style
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this instanceof HTMLHeadingElement ? wide : 100
  })
}
const gate = () => render(<MemoryRouter><ReportGate one={one} /></MemoryRouter>)
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('TRAK-1093: the gate heading fits a phone', () => {
  it('in Greek, the word too long for the line shrinks the heading until it fits', async () => {
    await showLanguage('el', { remember: false })
    widths(600)
    gate()
    expect(screen.getByRole('heading', { name: 'Πρώτα η αυτοαξιολόγηση' }).style.fontSize).toBe('22px')
  })

  it('a heading that fits keeps its size', () => {
    widths(300)
    gate()
    expect(screen.getByRole('heading', { name: 'Self-reflection first' }).style.fontSize).toBe('')
  })
})
