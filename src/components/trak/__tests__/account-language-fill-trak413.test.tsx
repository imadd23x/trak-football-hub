/**
 * TRAK-413 (Languages 8/8): an account that has never picked a language, read in Greek (picked here, else the phone's),
 * takes Greek, once, so Trak's emails come in the language the person reads Trak in. English needs no write: an empty
 * account already means English. It only ever fills an empty one, never changes a pick.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'
import { supabase } from '@/integrations/supabase/client'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { AccountLanguage } from '@/components/trak/AccountLanguage'

const state = vi.hoisted(() => ({ language: null as string | null }))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'fill-413', user_metadata: {} },
    profile: { user_id: 'fill-413', role: 'parent', language: state.language },
  }),
}))

let updateUser: ReturnType<typeof vi.spyOn>
let fills: { query: URLSearchParams; body: unknown }[]
const answer = (filled: boolean) => server.use(http.patch(`${SUPABASE_URL}/rest/v1/profiles`, async ({ request }) => {
  const body = await request.json() as { language: string }
  fills.push({ query: new URL(request.url).searchParams, body })
  return HttpResponse.json(filled ? { language: body.language } : null)
}))

beforeEach(() => {
  state.language = null
  fills = []
  updateUser = vi.spyOn(supabase.auth, 'updateUser').mockResolvedValue({ data: { user: null }, error: null } as never)
})
afterEach(async () => { cleanup(); updateUser.mockRestore(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-413: the account takes the language it is read in', () => {
  it('a never-picked account seen in Greek is filled with Greek, once, and the emails\' note follows', async () => {
    await act(async () => { await showLanguage('el', { remember: false }) })
    answer(true)
    const { rerender } = render(<AccountLanguage />)
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ data: { language: 'el' } }))
    expect(fills).toHaveLength(1)
    expect(fills[0].body).toEqual({ language: 'el' })
    // Only this account, and only while it is still empty.
    expect(fills[0].query.get('user_id')).toBe('eq.fill-413')
    expect(fills[0].query.get('language')).toBe('is.null')
    rerender(<AccountLanguage />)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(fills).toHaveLength(1)
  })

  it('writes nothing for English: an empty account already means English', async () => {
    answer(true)
    render(<AccountLanguage />)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(fills).toHaveLength(0)
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('an account filled meanwhile (on another device) is left as it is', async () => {
    await act(async () => { await showLanguage('el', { remember: false }) })
    answer(false)
    render(<AccountLanguage />)
    await waitFor(() => expect(fills).toHaveLength(1))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(updateUser).not.toHaveBeenCalled()
  })

  it('never touches an account with a language of its own', async () => {
    await act(async () => { await showLanguage('el', { remember: false }) })
    state.language = 'en'
    answer(true)
    render(<AccountLanguage />)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(fills).toHaveLength(0)
  })
})
