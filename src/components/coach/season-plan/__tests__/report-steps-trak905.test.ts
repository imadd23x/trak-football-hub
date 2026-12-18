import { describe, expect, it } from 'vitest'
import { nextToDo, stepFrom } from '../report-steps'
import type { DayState } from '../ReportDayList'

// TRAK-905: one player at a time. Done opens the next still to do; the arrows move among those still to send.
const players = ['Casillas', 'Ramos', 'Puyol', 'Xavi', 'Iniesta'].map(name => ({ id: name.toLowerCase(), name }))
const states = (s: Record<string, DayState>) => (id: string) => s[id] ?? 'todo'

describe('TRAK-905: moving through the report day', () => {
  it('Done: the next still to do after this one, going round; none after the last', () => {
    const day = states({ ramos: 'ready', xavi: 'sent' })
    expect(nextToDo(players, day, 'casillas')?.id).toBe('puyol')
    expect(nextToDo(players, day, 'puyol')?.id).toBe('iniesta')
    expect(nextToDo(players, day, 'iniesta')?.id).toBe('casillas')
    expect(nextToDo(players, states({ casillas: 'ready', ramos: 'ready', puyol: 'sent', xavi: 'ready' }), 'iniesta')).toBeUndefined()
  })

  it('the arrows: before and after among those still to send, going round, past the sent', () => {
    const day = states({ ramos: 'ready', xavi: 'sent' })
    expect(stepFrom(players, day, 'puyol', 1)?.id).toBe('iniesta')
    expect(stepFrom(players, day, 'iniesta', -1)?.id).toBe('puyol')
    expect(stepFrom(players, day, 'iniesta', 1)?.id).toBe('casillas')
    expect(stepFrom(players, day, 'casillas', -1)?.id).toBe('iniesta')
    expect(stepFrom(players, day, 'ramos', 1)?.id).toBe('puyol')
  })
})
