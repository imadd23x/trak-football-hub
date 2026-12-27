/**
 * TRAK-1027: a pop-up is a card on a laptop and a sheet on a phone (TRAK-450). A tablet turned while one was open swapped
 * the one for the other, and built its contents again: a reason picked or words typed were gone. An open pop-up now
 * keeps the shape it opened with; the next one opens in the shape for the screen.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BottomSheet } from '../bottom-sheet/bottom-sheet'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const realMatchMedia = window.matchMedia
/** A screen that can be turned: `turn` tells whoever listens, as a browser does. */
function tablet(startsWide: boolean) {
  let wide = startsWide
  const listening = new Set<() => void>()
  window.matchMedia = ((query: string) => ({
    get matches() { return query === SIDE_MENU_QUERY && wide }, media: query, onchange: null, dispatchEvent: () => true,
    addEventListener: (_: string, heard: () => void) => { listening.add(heard) },
    removeEventListener: (_: string, heard: () => void) => { listening.delete(heard) },
    addListener: () => {}, removeListener: () => {},
  })) as unknown as typeof window.matchMedia
  return { turn: () => act(() => { wide = !wide; listening.forEach(heard => heard()) }) }
}
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

const Popup = () => <BottomSheet title="New formation" trigger={<button type="button">Open</button>}>
  <label>Name<input /></label>
</BottomSheet>

describe('TRAK-1027: a tablet turned with a pop-up open', () => {
  it.each([['held sideways', true], ['held upright', false]])('%s: what was typed and the cursor stay, and the next pop-up fits the screen', async (_, wide) => {
    const screenIs = tablet(wide), user = userEvent.setup()
    render(<Popup />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.type(await screen.findByLabelText('Name'), 'Diamond')
    const isCard = () => screen.getByRole('dialog').hasAttribute('data-card')
    expect(isCard()).toBe(wide)

    for (let turns = 0; turns < 2; turns++) {
      screenIs.turn()
      expect(screen.getByLabelText('Name')).toHaveValue('Diamond')
      expect(screen.getByLabelText('Name')).toHaveFocus()
    }

    screenIs.turn()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await screen.findByRole('dialog')
    expect(isCard()).toBe(!wide)
  })
})
