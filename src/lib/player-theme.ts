import { useSyncExternalStore } from 'react'

/* The Application theme (Profile): which colours the player look has. Since TRAK-856 every player in the new player
   screens has the look; the academy's player_look switch is retired. Trak, the default theme, is Pine with Instrument
   Sans, as TRAK-723 to TRAK-727 built it (.trak-pine in src/index.css).
   Next-gen (obsidian and mint), Hellenic Olympic (Aegean night and Olympic gold) and Gold (warm obsidian and
   championship gold) come from the three player app proposals (.trak-nextgen, the last two with data-palette).
   Dark or Light sits beside it in Profile (TRAK-754): Light is each theme's look in day colours (Trak's TRAK-762, the
   other three's TRAK-799). Choosing a theme keeps Dark or Light (TRAK-803). Both are kept on this device, so every open
   part of the frame changes together. TRAK-856 (Imad, 14 Dec): a player who never chose starts on Light. Only a stored
   'dark' gives Dark, so a saved choice is kept; the keys stay as they are, or every saved choice would be lost. */

export type PlayerTheme = 'dark' | 'light'
export type PlayerPalette = 'trak' | 'nextgen' | 'hellenic' | 'gold'

export const PLAYER_PALETTES: PlayerPalette[] = ['trak', 'nextgen', 'hellenic', 'gold']

const DEFAULT: PlayerPalette = 'trak'
const THEME_KEY = 'trak.player-theme'
const PALETTE_KEY = 'trak.player-palette'
const listeners = new Set<() => void>()

function readTheme(): PlayerTheme {
  try { return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light' } catch { return 'light' }
}

function readPalette(): PlayerPalette {
  try {
    const stored = localStorage.getItem(PALETTE_KEY)
    return PLAYER_PALETTES.includes(stored as PlayerPalette) ? stored as PlayerPalette : DEFAULT
  } catch { return DEFAULT }
}

function store(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* private mode: this visit only */ }
}

export function setPlayerTheme(theme: PlayerTheme) {
  store(THEME_KEY, theme)
  listeners.forEach(listener => listener())
}

export function setPlayerPalette(palette: PlayerPalette) {
  store(PALETTE_KEY, palette)
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const fromOtherTab = (event: StorageEvent) => { if (event.key === THEME_KEY || event.key === PALETTE_KEY) listener() }
  window.addEventListener('storage', fromOtherTab)
  return () => { listeners.delete(listener); window.removeEventListener('storage', fromOtherTab) }
}

export function usePlayerTheme(): PlayerTheme {
  return useSyncExternalStore(subscribe, readTheme, () => 'light')
}

export function usePlayerPalette(): PlayerPalette {
  return useSyncExternalStore(subscribe, readPalette, () => DEFAULT)
}
