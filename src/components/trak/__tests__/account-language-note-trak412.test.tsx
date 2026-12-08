/**
 * TRAK-412 (Languages 7/8): the language saved on the account is also noted on the login (user_metadata.language), the
 * only place the Supabase sign-in email templates can read. Written once when it differs; never when it already matches
 * or when no language was picked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { supabase } from '@/integrations/supabase/client'
import { i18n, SOURCE_LANGUAGE } from '@/lib/i18n'
import { AccountLanguage } from '@/components/trak/AccountLanguage'

const state = vi.hoisted(() => ({ language: null as string | null, noted: undefined as string | undefined }))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'note-412', user_metadata: state.noted ? { language: state.noted, child_first_name: 'Kept' } : {} },
    profile: { user_id: 'note-412', role: 'parent', language: state.language },
  }),
}))

let updateUser: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  state.language = null
  state.noted = undefined
  updateUser = vi.spyOn(supabase.auth, 'updateUser').mockResolvedValue({ data: { user: null }, error: null } as never)
})
afterEach(async () => { cleanup(); updateUser.mockRestore(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-412: the language noted for the sign-in emails', () => {
  it('notes Greek on the login once, and only the language', async () => {
    state.language = 'el'
    const { rerender } = render(<AccountLanguage />)
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ data: { language: 'el' } }))
    rerender(<AccountLanguage />)
    expect(updateUser).toHaveBeenCalledTimes(1)
  })

  it('writes nothing when the note already matches, or nothing was picked', async () => {
    state.language = 'en'
    state.noted = 'en'
    const { unmount } = render(<AccountLanguage />)
    unmount()
    state.language = null
    state.noted = undefined
    render(<AccountLanguage />)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(updateUser).not.toHaveBeenCalled()
  })
})
