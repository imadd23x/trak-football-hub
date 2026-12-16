import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { CONTEXT, rowsToSave, setRole, type PlayerPlans } from '@/lib/games/lineup'
import { whatWeAsked } from '@/lib/games/reviews'
import { PlayerPanel } from '../PlayerPanel'

/* TRAK-861 (Imad, 16 Dec): the context choices are Out of position, First start, Captain, Back from injury, Young for the
   age group, Regular starter and "+ Custom", which the coach types in a few words. The player and their family read the
   custom one as typed in "What we asked"; Playing up an age group is no longer offered, and old plans still read it. */

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

const paolo = { id: 'p-3', name: 'Paolo Maldini', shirt: 3, position: 'DEF', confirmed: true, absent: false }

function Card({ start }: { start: PlayerPlans }) {
  const [players, setPlayers] = useState(start)
  return <>
    <PlayerPanel target={{ kind: 'player', id: paolo.id }} players={players} onPlayers={setPlayers} candidates={[paolo]} shape="4-4-2" onTarget={() => {}} />
    <output data-testid="saved">{JSON.stringify(rowsToSave('m1', players, null)[0] ?? null)}</output>
  </>
}
const starter = (more = {}): PlayerPlans => ({ [paolo.id]: { role: 'starter', slot: 2, job: '', note: '', context: [], expectation: 'usual', ...more } })
const saved = () => JSON.parse(screen.getByTestId('saved').textContent ?? 'null')
const chip = (name: string) => screen.getByRole('button', { name })

describe('the context choices (TRAK-861)', () => {
  it('offers the six chips in order, Captain and Regular starter in, Playing up an age group out', () => {
    expect(CONTEXT.map(item => item.label)).toEqual(['Out of position', 'First start', 'Captain', 'Back from injury', 'Young for the age group', 'Regular starter'])
    render(<Card start={starter()} />)
    for (const label of CONTEXT.map(item => item.label)) expect(chip(label)).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: /Playing up/ })).toBeNull()
    fireEvent.click(chip('Captain'))
    expect(saved()).toMatchObject({ context: ['captain'], context_custom: '' })
  })

  it('types a custom one in a text box, shows it as a chip like the others, and removes it', () => {
    render(<Card start={starter({ context: ['first_start'] })} />)
    fireEvent.click(chip('Custom'))
    const box = screen.getByRole('textbox', { name: 'Context in your words' })
    expect(box).toHaveFocus()
    expect(box).toHaveAttribute('maxlength', '40')
    fireEvent.change(box, { target: { value: '  Leads the press ' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.queryByRole('textbox', { name: 'Context in your words' })).toBeNull()
    expect(chip('Leads the press')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Custom' })).toBeNull()
    expect(saved()).toMatchObject({ context: ['first_start'], context_custom: 'Leads the press' })
    // Another chip leaves it be; unticking it removes it.
    fireEvent.click(chip('Captain'))
    expect(saved()).toMatchObject({ context: ['first_start', 'captain'], context_custom: 'Leads the press' })
    fireEvent.click(chip('Leads the press'))
    expect(saved()).toMatchObject({ context: ['first_start', 'captain'], context_custom: '' })
    expect(chip('Custom')).toBeInTheDocument()
  })

  it('an old plan with Playing up an age group shows it, so it can be unticked', () => {
    render(<Card start={starter({ context: ['playing_up'] })} />)
    fireEvent.click(chip('Playing up an age group'))
    expect(saved()).toMatchObject({ context: [] })
    expect(screen.queryByRole('button', { name: 'Playing up an age group' })).toBeNull()
  })

  it('a player left out keeps no custom context', () => {
    const plans = setRole(starter({ contextCustom: 'Leads the press' }), paolo.id, 'not_selected')
    expect(rowsToSave('m1', plans, null)[0]).toMatchObject({ role: 'not_selected', context: [], context_custom: '' })
  })

  it('"What we asked" names the new choices, and the custom one as typed, in English and Greek', async () => {
    expect(whatWeAsked('usual', ['captain', 'regular_starter'], ' Leads the press ')).toBe('Your normal game. (captain, regular starter, Leads the press)')
    expect(whatWeAsked('usual', ['playing_up'])).toBe('Your normal game. (playing up an age group)')
    await showLanguage('el')
    expect(whatWeAsked('usual', ['captain', 'regular_starter'], 'Leads the press')).toMatch(/\(αρχηγός, σταθερά βασικός, Leads the press\)$/)
  })
})
