/**
 * TRAK-782 (Dimos, 7 Dec): on a laptop every player tab takes My card's width, the wide page, instead of a phone-like
 * column. PlayerFrame sets PagesWide beside its side menu; MobileShell's 'page' column then becomes the wide one.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { MobileShell, PagesWide } from '@/components/trak/MobileShell'

afterEach(cleanup)

const column = (ui: JSX.Element) => render(ui).container.firstElementChild!.className

describe('TRAK-782: player tabs take the wide page beside the side menu', () => {
  it('a page column becomes the wide one inside PagesWide', () => {
    const wide = column(<PagesWide.Provider value={true}><MobileShell>x</MobileShell></PagesWide.Provider>)
    expect(wide).toContain('trak-wide')
    expect(wide).not.toContain('trak-page')
  })

  it('keeps every other width as it is', () => {
    expect(column(<MobileShell>x</MobileShell>)).toContain('trak-page')
    expect(column(<PagesWide.Provider value={true}><MobileShell width="read">x</MobileShell></PagesWide.Provider>)).toContain('trak-read')
  })
})
