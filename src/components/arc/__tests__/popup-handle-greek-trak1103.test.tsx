/** TRAK-1103 (found with TRAK-1101): on a phone, the pop-up's drag handle and its height announcements were English
 *  literals, so a Greek screen reader heard "Expand sheet" and "Sheet expanded". They're in the language showing. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { BottomSheet } from '../bottom-sheet/bottom-sheet'

const realMatchMedia = window.matchMedia
const phone = () => {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia
}
afterEach(async () => { cleanup(); window.matchMedia = realMatchMedia; await i18n.changeLanguage(SOURCE_LANGUAGE) })

const WORDS = {
  en: { expand: 'Expand sheet', collapse: 'Collapse sheet', expanded: 'Sheet expanded', collapsed: 'Sheet collapsed', middle: 'Sheet at 60 percent height' },
  el: { expand: 'Ανάπτυξη παραθύρου', collapse: 'Σύμπτυξη παραθύρου', expanded: 'Το παράθυρο αναπτύχθηκε', collapsed: 'Το παράθυρο συμπτύχθηκε', middle: 'Το παράθυρο στο 60 τοις εκατό του ύψους' },
}

describe('TRAK-1103: the phone pop-up’s drag handle speaks the language showing', () => {
  for (const lang of ['el', 'en'] as const) it(`${lang}: the handle’s name and every height it announces`, async () => {
    phone()
    if (lang === 'el') await showLanguage('el', { remember: false })
    const words = WORDS[lang], user = userEvent.setup()
    render(<BottomSheet title="Pop-up" detents={[.3, .6, .9]} defaultOpen>…</BottomSheet>)
    const dialog = screen.getByRole('dialog')
    const handle = within(dialog).getByRole('button', { name: words.expand })
    const status = within(dialog).getByRole('status')
    handle.focus()
    await user.keyboard('{ArrowUp}')
    expect(status).toHaveTextContent(words.middle)
    await user.keyboard('{ArrowUp}')
    expect(status).toHaveTextContent(words.expanded)
    expect(handle).toHaveAccessibleName(words.collapse)
    expect(handle).toHaveAttribute('aria-expanded', 'true')
    await user.click(handle)
    expect(status).toHaveTextContent(words.collapsed)
    expect(handle).toHaveAccessibleName(words.expand)
  })
})
