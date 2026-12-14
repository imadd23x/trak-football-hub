import { describe, expect, it } from 'vitest'
import type { PlayerPlans } from '../lineup'
import { evaluationToForm, formToSave, movesOf, setCameOn, setMoves, setPlayed, slotPosition, startInstead, startLine, withoutLine } from '../evaluation'

// TRAK-829 (IDP 19/27, index TRAK-810): where each player played. A starter's line is the line-up's, locked, as is the
// no-show's for who started in their place; the coach says where the bench came on and who moved, in order. Greece 2004.
const plans: PlayerPlans = {
  nikopolidis: { role: 'starter', slot: 1, job: '', note: '', context: [], expectation: 'usual' },
  basinas: { role: 'starter', slot: 6, job: '', note: '', context: [], expectation: 'usual' },
  charisteas: { role: 'starter', slot: 10, job: '', note: '', context: [], expectation: 'usual' },
}
const listed = [
  ...['nikopolidis', 'basinas', 'charisteas'].map(id => ({ id, starter: true })),
  ...['karagounis', 'zagorakis', 'katsouranis'].map(id => ({ id, starter: false })),
]
const empty = { evaluation: null, players: [], notes: [] }

describe('TRAK-829: the lines', () => {
  it('a slot reads its line in the profile\'s words; the front line is Attacker', () => {
    expect(['1', '2', '6', '10'].map(slot => slotPosition('4-4-2', Number(slot)))).toEqual(['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'])
    expect(slotPosition(null, 6)).toBeNull()
    expect(slotPosition('4-4-2', null)).toBeNull()
  })

  it('a starter\'s line and the no-show\'s are locked; the bench\'s is where they came on', () => {
    let form = startInstead(setPlayed(evaluationToForm(empty), 'nikopolidis', false), 'nikopolidis', 'zagorakis')
    form = setPlayed(form, 'karagounis', true)
    expect(startLine(form, 'basinas', plans, '4-4-2')).toEqual({ line: 'Midfielder', locked: true })
    expect(startLine(form, 'zagorakis', plans, '4-4-2')).toEqual({ line: 'Goalkeeper', locked: true })
    expect(startLine(form, 'karagounis', plans, '4-4-2')).toEqual({ line: null, locked: false })
    expect(withoutLine(form, listed, plans, '4-4-2').map(p => p.id)).toEqual(['karagounis'])
    form = setCameOn(form, 'karagounis', 'Midfielder')
    expect(startLine(form, 'karagounis', plans, '4-4-2')).toEqual({ line: 'Midfielder', locked: false })
    expect(withoutLine(form, listed, plans, '4-4-2')).toEqual([])
    // A starter whose line-up has no shape doesn't hold publishing up.
    expect(withoutLine(form, listed, plans, null)).toEqual([])
  })

  it('moves keep their order; the line they came on at isn\'t a move', () => {
    let form = setPlayed(evaluationToForm(empty), 'karagounis', true)
    form = setMoves(form, 'karagounis', ['Attacker'])
    form = setMoves(form, 'karagounis', ['Defender', 'Attacker'])
    expect(movesOf(form, 'karagounis')).toEqual(['Attacker', 'Defender'])
    form = setCameOn(form, 'karagounis', 'Attacker')
    expect(movesOf(form, 'karagounis')).toEqual(['Defender'])
  })

  it('save sends the bench\'s line and everyone\'s moves; a draft reads them back', () => {
    let form = setCameOn(setPlayed(evaluationToForm(empty), 'karagounis', true), 'karagounis', 'Midfielder')
    form = setMoves(setMoves(form, 'karagounis', ['Attacker']), 'basinas', ['Defender'])
    const players = formToSave('ev', form, listed).p_players
    expect(players.find(p => p.id === 'karagounis')).toMatchObject({ line: 'Midfielder', moved_to: ['Attacker'] })
    expect(players.find(p => p.id === 'basinas')).toMatchObject({ moved_to: ['Defender'] })
    expect(players.find(p => p.id === 'basinas')).not.toHaveProperty('line')
    expect(players.find(p => p.id === 'charisteas')).not.toHaveProperty('moved_to')
    const back = evaluationToForm({ evaluation: null, notes: [], players: [
      { squad_player_id: 'karagounis', played: true, did_job: null, against_expectation: null, line: 'Midfielder', moved_to: ['Attacker'] },
      { squad_player_id: 'basinas', played: true, did_job: null, against_expectation: null, line: 'Midfielder', moved_to: ['Defender'] },
    ] })
    expect(startLine(back, 'karagounis', plans, '4-4-2').line).toBe('Midfielder')
    expect(movesOf(back, 'karagounis')).toEqual(['Attacker'])
    expect(movesOf(back, 'basinas')).toEqual(['Defender'])
  })
})
