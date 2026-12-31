/** TRAK-1101: the shared pop-up named its × "Close" unless the screen passed a name, so a Greek screen reader heard
 *  English. The phone's sheet and the laptop's card both take the name in the language showing. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { BottomSheet } from '../bottom-sheet/bottom-sheet'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const realMatchMedia = window.matchMedia
function screenIs(laptop: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: laptop && query === SIDE_MENU_QUERY, media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}
afterEach(async () => { cleanup(); window.matchMedia = realMatchMedia; await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-1101: the pop-up’s × is named in the language showing', () => {
  for (const [shape, laptop] of [['phone sheet', false], ['laptop card', true]] as const) {
    it(`${shape}: Κλείσιμο in Greek`, async () => {
      screenIs(laptop)
      await showLanguage('el', { remember: false })
      render(<BottomSheet title="Αναφορά" defaultOpen>…</BottomSheet>)
      expect(screen.getByRole('button', { name: 'Κλείσιμο' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    })

    it(`${shape}: Close in English`, () => {
      screenIs(laptop)
      render(<BottomSheet title="Report" defaultOpen>…</BottomSheet>)
      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    })

    it(`${shape}: a name the screen passes is kept`, async () => {
      screenIs(laptop)
      await showLanguage('el', { remember: false })
      render(<BottomSheet title="Αναφορά" closeLabel="Κλείσιμο αναφοράς" defaultOpen>…</BottomSheet>)
      expect(screen.getByRole('button', { name: 'Κλείσιμο αναφοράς' })).toBeInTheDocument()
    })
  }
})
