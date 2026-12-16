import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { playerPlan } from '@/lib/games/lineup'
import { ListFace, Pitch, type PitchPlayer } from '../Pitch'

/* TRAK-860 (Pen, Imad 16 Dec): the line-up's pitch is dark, each player a disc with their initials or their picture,
   and the bench is rows with the full name and the shirt and position. */
const plan = playerPlan({}, 'none')
const paolo: PitchPlayer = { id: 'p-3', name: 'Paolo Maldini', absent: false, plan }
const virgil: PitchPlayer = { id: 'p-4', name: 'Virgil van Dijk', absent: false, plan, picture: 'https://pictures.test/p-4.jpg' }

describe('the line-up look (TRAK-860)', () => {
  it('draws the pitch dark, each starter as their initials or their picture', () => {
    render(<Pitch shape="4-3-3" format={11} starters={new Map([[2, paolo], [3, virgil]])} selected={null} onSelect={() => {}} swap={null} />)
    const pitch = screen.getByRole('group', { name: /4-3-3/ })
    expect(pitch).toHaveClass('bg-pitch')
    const maldini = screen.getByRole('button', { name: /Paolo Maldini/ })
    expect(within(maldini).getByText('PM')).toBeInTheDocument()
    expect(maldini.querySelector('img')).toBeNull()
    const vanDijk = screen.getByRole('button', { name: /Virgil van Dijk/ })
    expect(vanDijk.querySelector('img')?.getAttribute('src')).toContain('p-4.jpg')
  })

  it('lists a bench player as a row: disc, full name, shirt and position', () => {
    render(<ListFace player={paolo} plan={plan} list="bench" detail="#3, DEF" on={false} onOpen={() => {}} swap={null} />)
    const row = screen.getByRole('button', { name: /Paolo Maldini/ })
    expect(row).toHaveTextContent('PMPaolo Maldini#3, DEF')
    expect(row).toHaveClass('flex')
  })
})
