import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Toaster, toast } from '../sonner'

/* TRAK-857 (O6): the toast library gives its pop-ups the computer's own font (a zero-weight :where rule), so every
   pop-up message in Trak was in the system font. Trak's Toaster makes them take the page's font, in any look. */
afterEach(cleanup)

describe('pop-up messages (TRAK-857)', () => {
  it('use the page\'s font, not the library\'s system font', async () => {
    const { container } = render(<Toaster />)
    act(() => { toast.error('Could not sign in.') })
    const toaster = await waitFor(() => {
      const element = container.querySelector<HTMLElement>('[data-sonner-toaster]')
      expect(element).not.toBeNull()
      return element!
    })
    expect(toaster.style.fontFamily).toBe('inherit')
  })
})
