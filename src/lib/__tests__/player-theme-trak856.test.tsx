/**
 * TRAK-856 (Light Pine 6/9, index TRAK-850; Imad, 14 Dec): a player who has never chosen a look starts on Light, in the
 * theme they chose (Trak, light Pine, by default). A saved choice is kept: only a stored 'dark' gives Dark. The choice
 * stays on the device, under the same keys as before, so nobody loses what they picked.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { setPlayerTheme, usePlayerPalette, usePlayerTheme } from '@/lib/player-theme'

const THEME_KEY = 'trak.player-theme'
const PALETTE_KEY = 'trak.player-palette'

const look = () => renderHook(() => ({ theme: usePlayerTheme(), palette: usePlayerPalette() })).result

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-856: the look a player starts on', () => {
  it('nothing stored: Light, in the Trak theme', () => {
    expect(look().current).toEqual({ theme: 'light', palette: 'trak' })
  })

  it("a stored 'dark' stays Dark", () => {
    localStorage.setItem(THEME_KEY, 'dark')
    expect(look().current.theme).toBe('dark')
  })

  it("a stored 'light' stays Light", () => {
    localStorage.setItem(THEME_KEY, 'light')
    expect(look().current.theme).toBe('light')
  })

  it('a theme chosen with nothing stored for Dark or Light: that theme, in Light', () => {
    localStorage.setItem(PALETTE_KEY, 'gold')
    expect(look().current).toEqual({ theme: 'light', palette: 'gold' })
  })

  it('a theme chosen with Dark: that theme, in Dark', () => {
    localStorage.setItem(PALETTE_KEY, 'hellenic')
    localStorage.setItem(THEME_KEY, 'dark')
    expect(look().current).toEqual({ theme: 'dark', palette: 'hellenic' })
  })

  it('a value that is neither Dark nor Light: Light', () => {
    localStorage.setItem(THEME_KEY, 'sepia')
    expect(look().current.theme).toBe('light')
  })

  it('storage that cannot be read (private mode): Light, in the Trak theme', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(look().current).toEqual({ theme: 'light', palette: 'trak' })
  })

  it("choosing Dark stores 'dark' under the same key, and every reader changes with it", () => {
    const result = look()
    expect(result.current.theme).toBe('light')
    act(() => setPlayerTheme('dark'))
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(result.current.theme).toBe('dark')
    act(() => setPlayerTheme('light'))
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(result.current.theme).toBe('light')
  })
})
