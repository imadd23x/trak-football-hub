import { useLayoutEffect } from 'react'
import { usePlayerPalette, usePlayerTheme } from '@/lib/player-theme'
import { useSideMenuScreen } from '@/lib/side-menu-screen'

/** The player's look on <html> for as long as the screen that asks for it is open: the player's frame, and since TRAK-1052
 *  the setup of a new account, which comes before the frame and shows the app's own cards. True on a screen with the side menu. */
export function usePlayerLook(): boolean {
  const wide = useSideMenuScreen()
  // The coach's page widths and laptop sizes (src/index.css), as today's family frame; data-frame lets the player's one
  // column grow on a big screen (Imad, 6 Dec) and take an upright tablet's width (TRAK-1068).
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.frame = 'player'
    return () => { delete root.dataset.frame }
  }, [])
  useLayoutEffect(() => {
    if (!wide) return
    const root = document.documentElement
    root.dataset.layout = 'coach'
    return () => { delete root.dataset.layout }
  }, [wide])
  // TRAK-724: the look, on <html>, so sheets, dialogs and toasts portalled to <body> take it too; gone when the frame
  // closes. TRAK-856: always on in the frame (the academy's player_look switch is retired). TRAK-726: data-theme="dark"
  // gives Arc's own materials (the tab bar's glass, scrims, badges) their dark set; Tailwind's dark: needs .dark, untouched.
  // The Application theme (Profile, src/lib/player-theme.ts) chooses the colours: Trak, the default, is Pine as
  // TRAK-723 planned it (.trak-pine); Next-gen, Hellenic Olympic and Gold are .trak-nextgen, the last two with data-palette.
  // Light, chosen beside it in Profile (TRAK-754), is each theme's look in day colours: Trak's since TRAK-762 (Imad,
  // 5 Dec), the other three's since TRAK-799 (Kostas, 12 Dec), with data-theme="light" beside the theme's class.
  const palette = usePlayerPalette()
  const mode = usePlayerTheme()
  useLayoutEffect(() => {
    const root = document.documentElement
    const theme = palette === 'trak' ? 'trak-pine' : 'trak-nextgen'
    root.classList.add(theme)
    root.dataset.theme = mode
    if (palette === 'hellenic' || palette === 'gold') root.dataset.palette = palette
    return () => { root.classList.remove(theme); delete root.dataset.theme; delete root.dataset.palette }
  }, [mode, palette])
  return wide
}
