/**
 * TRAK-716 (Imad, 3 Dec): Squad's players as picture tiles where the academy has squad_grid. A tile is the player's
 * picture (or their drawn face on a plain ground), name, position and shirt number: no band, no state tag, no button
 * but the tile itself, which opens the player's page. Search by name or number, position pills and a sort menu. Where
 * the academy has player_pictures, the coach adds or removes a player's picture from the face's sheet.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { SquadPlayer } from '@/components/arc/blocks/team-directory/squad-directory'
import { SquadGrid } from '../SquadGrid'
import { PlayerAvatarEditor } from '../PlayerAvatarEditor'

const messages = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: messages.success, error: messages.error } }))
const bucket = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn(), from: vi.fn() }))
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: (name: string) => { bucket.from(name); return { upload: bucket.upload, remove: bucket.remove } } } },
  SUPABASE_FUNCTIONS_URL: 'https://test.supabase.co/functions/v1', SUPABASE_PUBLISHABLE_KEY: 'test-anon-key',
}))

const player = (id: string, name: string, group: SquadPlayer['group'], shirt: number | null, extra: Partial<SquadPlayer> = {}): SquadPlayer =>
  ({ id, name, group, shirt, position: group ? { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', ATT: 'Attacker' }[group] : '', band: 'Good', move: 1,
    flag: <span>Watching</span>, ...extra })
const SQUAD = [
  player('p9', 'Cristiano Ronaldo', 'ATT', 9),
  player('p1', 'Iker Casillas', 'GK', 1),
  player('p5', 'Xavi Hernandez', 'MID', 5),
  player('p2', 'Paolo Maldini', 'DEF', 2),
  player('pn', 'Alessandro Del Piero', null, null),
  player('pw', 'Andrea Pirlo', 'MID', 21, { waiting: true }),
]
const tiles = () => screen.getAllByRole('list').flatMap(list => within(list).getAllByRole('button'))
const names = () => tiles().map(tile => tile.getAttribute('aria-label')!.split(',')[0])

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe('TRAK-716: the tile', () => {
  it('shows the picture, name and shirt number, and nothing else (TRAK-722: its section says the position)', () => {
    const open = vi.fn()
    render(<SquadGrid players={SQUAD} title="U18 players" pictures={new Map([['p1', 'https://pictures.test.invalid/p1.jpg']])} onOpen={open} />)
    const tile = screen.getByRole('button', { name: 'Iker Casillas, number 1' })
    expect(tile).toHaveTextContent('Iker Casillas')
    expect(tile).not.toHaveTextContent('Goalkeeper')
    expect(tile).toHaveTextContent('1')
    expect(tile.querySelector('img')).toHaveAttribute('src', 'https://pictures.test.invalid/p1.jpg')
    // No band, no state tag, no Profile button, no position colour behind the picture.
    expect(screen.queryByText('Good')).toBeNull()
    expect(screen.queryByText('Watching')).toBeNull()
    expect(screen.queryByRole('button', { name: /profile/i })).toBeNull()
    expect(tiles()).toHaveLength(6)
    expect(tile.querySelector('[data-face]')).toBeNull()
    fireEvent.click(tile)
    expect(open).toHaveBeenCalledWith('p1')
  })

  it('draws the face where the player has no picture', () => {
    render(<SquadGrid players={SQUAD} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    const xavi = screen.getByRole('button', { name: 'Xavi Hernandez, number 5' })
    expect(xavi.querySelector('img')).toBeNull()
    expect(xavi.querySelector('[data-face]')).not.toBeNull()
    expect(screen.getByRole('heading', { name: 'U18 players 6' })).toBeInTheDocument()
  })
})

describe('TRAK-722: the tiles in position sections', () => {
  const section = (name: RegExp) => screen.getByRole('region', { name })
  const inSection = (name: RegExp) => within(section(name)).getAllByRole('button').map(tile => tile.getAttribute('aria-label')!.split(',')[0])

  it('puts each player under their position, GK to ATT, then no position yet, then waiting for consent, with each count', () => {
    const squad = [...SQUAD, player('p3', 'Carles Puyol', 'DEF', 5), player('p4', 'Fabio Cannavaro', 'DEF', 4)]
    render(<SquadGrid players={squad} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    // The page's own region (U18 players) comes first; the sections are inside it.
    expect(within(section(/^U18 players$/)).getAllByRole('region').map(region => region.getAttribute('aria-labelledby'))).toEqual(
      ['squad-grid-GK', 'squad-grid-DEF', 'squad-grid-MID', 'squad-grid-ATT', 'squad-grid-NONE', 'squad-grid-WAITING'])
    expect(section(/^Defenders · 3$/)).toBeInTheDocument()
    expect(inSection(/^Defenders/)).toEqual(['Paolo Maldini', 'Fabio Cannavaro', 'Carles Puyol'])
    expect(inSection(/^Goalkeepers · 1$/)).toEqual(['Iker Casillas'])
    expect(inSection(/^No position yet · 1$/)).toEqual(['Alessandro Del Piero'])
    expect(inSection(/^Waiting for consent · 1$/)).toEqual(['Andrea Pirlo'])
  })

  it('leaves a section out when no one is in it', () => {
    render(<SquadGrid players={SQUAD.filter(p => p.group !== 'ATT')} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    expect(screen.queryByRole('region', { name: /^Attackers/ })).toBeNull()
  })
})

describe('TRAK-716: finding a player', () => {
  it('sorts by number or name inside each position section (TRAK-722)', () => {
    const squad = [...SQUAD, player('p7', 'Andres Iniesta', 'MID', 8), player('p6', 'Zinedine Zidane', 'MID', 3)]
    render(<SquadGrid players={squad} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    expect(names()).toEqual(['Iker Casillas', 'Paolo Maldini', 'Zinedine Zidane', 'Xavi Hernandez', 'Andres Iniesta', 'Cristiano Ronaldo', 'Alessandro Del Piero', 'Andrea Pirlo'])
    const sort = screen.getByRole('combobox', { name: 'Sort players' })
    fireEvent.change(sort, { target: { value: 'name' } })
    expect(names()).toEqual(['Iker Casillas', 'Paolo Maldini', 'Andres Iniesta', 'Xavi Hernandez', 'Zinedine Zidane', 'Cristiano Ronaldo', 'Alessandro Del Piero', 'Andrea Pirlo'])
    expect(within(sort).getAllByRole('option').map(option => option.textContent)).toEqual(['Number', 'Name'])
  })

  it('searches by name or number, and filters by position', () => {
    render(<SquadGrid players={SQUAD} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    const search = screen.getByRole('searchbox', { name: 'Search players' })
    fireEvent.change(search, { target: { value: 'mal' } })
    expect(names()).toEqual(['Paolo Maldini'])
    fireEvent.change(search, { target: { value: '9' } })
    expect(names()).toEqual(['Cristiano Ronaldo'])
    fireEvent.change(search, { target: { value: 'zidane' } })
    expect(screen.getByText('No one matches “zidane”')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Midfielders' }))
    expect(names()).toEqual(['Xavi Hernandez', 'Andrea Pirlo'])
    expect(screen.queryByRole('button', { name: 'Needs you' })).toBeNull()
  })
})

describe('TRAK-716: the coach adds and removes a picture', () => {
  const sheet = (picture: string | null | undefined) => render(<QueryClientProvider client={new QueryClient()}>
    <PlayerAvatarEditor playerId="p5" name="Xavi Hernandez" coachId="c1" picture={picture}><span>face</span></PlayerAvatarEditor>
  </QueryClientProvider>)

  it('offers no picture where the academy\'s switch is off', () => {
    sheet(undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Edit Xavi\'s avatar' }))
    expect(screen.queryByRole('button', { name: 'Add picture' })).toBeNull()
  })

  it('removes the picture with the bin, by the squad player\'s id', async () => {
    bucket.remove.mockResolvedValue({ data: [], error: null })
    sheet('https://pictures.test.invalid/p5.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Xavi\'s avatar' }))
    expect(screen.getByRole('button', { name: 'Change picture' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove picture' }))
    await waitFor(() => expect(bucket.remove).toHaveBeenCalledWith(['p5']))
    expect(bucket.from).toHaveBeenCalledWith('player-pictures')
    await waitFor(() => expect(messages.success).toHaveBeenCalledWith('Removed Xavi\'s picture'))
  })

  it('says so when the picture can\'t be saved', async () => {
    bucket.remove.mockResolvedValue({ data: null, error: new Error('refused') })
    sheet('https://pictures.test.invalid/p5.jpg')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Xavi\'s avatar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove picture' }))
    await waitFor(() => expect(messages.error).toHaveBeenCalledWith('Couldn\'t save. Check your connection and try again.'))
  })
})

describe('TRAK-809: Squad tiles in Safari 18', () => {
  // Safari 18.6 doesn't stretch the picture area across the tile (a <button> laid out as a column), and with only
  // absolutely placed things inside, it was 0 px wide, so 0 px tall: no face, no shirt number, only the name.
  // Chrome and newer Safari stretch it. A set width draws the tile the same everywhere (checked in Safari 18.6).
  it('gives the picture area the full width of the tile', () => {
    render(<SquadGrid players={SQUAD} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    for (const tile of tiles()) expect(tile.firstElementChild!.className.split(' ')).toContain('w-full')
  })
})

describe('TRAK-846: the sort menu in Safari', () => {
  // Safari draws a menu in its own style unless told not to: 27 px instead of 44, with its own up/down arrows. Without
  // the browser's look (appearance-none) and with our own arrow, it is the same 44 px pill with one arrow everywhere
  // (checked in Safari 18.6 and Chrome: 44 px in both).
  it('drops the browser\'s own look and draws one arrow of its own', () => {
    render(<SquadGrid players={SQUAD} title="U18 players" pictures={new Map()} onOpen={() => {}} />)
    const sort = screen.getByRole('combobox', { name: 'Sort players' })
    expect(sort.className.split(' ')).toEqual(expect.arrayContaining(['appearance-none', 'min-h-11', 'rounded-full']))
    const arrow = sort.parentElement!.querySelector('svg')!
    expect(arrow.getAttribute('aria-hidden')).toBe('true')
    expect(arrow.getAttribute('class')).toContain('pointer-events-none')
  })
})
