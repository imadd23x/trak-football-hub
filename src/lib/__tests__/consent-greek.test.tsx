/**
 * 8 Dec (Kostas): the consent wording in Greek too, no longer waiting on counsel (TRAK-22); counsel can change the words
 * later. English stays word for word. What is stored is what was read, and a Greek notice is stored with -el on its
 * version, so a past consent can be matched to the exact text.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import {
  CONSENT_NOTICE_VERSION, CONSENT_PURPOSES, CONSENT_STATEMENT_TEMPLATE, consentNoticeVersion, consentStatement,
  OWN_CONSENT_NOTICE_VERSION, OWN_CONSENT_TEXT, ownConsentNoticeVersion, ownConsentText, purposeDetail, purposeLabel, withChild,
} from '@/lib/consent'
import { supabase } from '@/integrations/supabase/client'
import { OwnConsentCard, WaitingForParent } from '@/components/player/OwnConsentCard'
import { ParentConsentBar } from '@/pages/parent/ParentConsent'
import english from '@/locales/en/consent.json'
import greek from '@/locales/el/consent.json'

const grants = vi.hoisted(() => [] as unknown[])
vi.mock('@/lib/parent-consent', () => ({
  fetchAwaitingConsent: async () => [{ player_user_id: 'child-1', full_name: 'Νίκος Παπάς', age_years: 12 }],
  fetchRosterAwaitingConsent: async () => [],
  fetchMyChildLogins: async () => [],
  recordParentApproval: async (_parent: string, approval: unknown) => { grants.push(approval); return 'saved' },
  recordRosterApproval: async () => 'saved',
  requestChildInvitation: async () => true,
}))

afterEach(async () => { cleanup(); grants.length = 0; vi.restoreAllMocks(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('consent in Greek (8 Dec)', () => {
  it('keeps the English word for word, and Greek has every word with the same {{…}} slots', () => {
    expect(english.statement).toBe(CONSENT_STATEMENT_TEMPLATE.split('{child}').join('{{child}}'))
    expect(english.ownText).toBe(OWN_CONSENT_TEXT)
    expect(consentStatement('Alex')).toBe(withChild(CONSENT_STATEMENT_TEMPLATE, 'Alex'))
    expect(ownConsentText()).toBe(OWN_CONSENT_TEXT)
    for (const purpose of CONSENT_PURPOSES) {
      expect(purposeLabel(purpose.key)).toBe(purpose.label)
      expect(purposeDetail(purpose.key, 'Alex')).toBe(withChild(purpose.detail, 'Alex'))
    }
    expect(consentNoticeVersion()).toBe(CONSENT_NOTICE_VERSION)
    expect(ownConsentNoticeVersion()).toBe(OWN_CONSENT_NOTICE_VERSION)
    expect(Object.keys(greek).sort()).toEqual(Object.keys(english).sort())
    const slots = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map(m => m[1]).sort()
    for (const [key, words] of Object.entries(english)) expect(slots((greek as Record<string, string>)[key]), key).toEqual(slots(words))
  })

  it('reads the notice in Greek and stores it with -el on the version', async () => {
    await showLanguage('el')
    expect(consentStatement('Νίκος')).toMatch(/^Με την έγκριση, επιβεβαιώνετε ότι είστε γονέας ή νόμιμος κηδεμόνας του παιδιού Νίκος/)
    expect(purposeLabel('recognition')).toBe('Διακρίσεις')
    expect(ownConsentText()).toMatch(/^Καταλαβαίνω πώς λειτουργεί το Trak/)
    expect(consentNoticeVersion()).toBe(`${CONSENT_NOTICE_VERSION}-el`)
    expect(ownConsentNoticeVersion()).toBe(`${OWN_CONSENT_NOTICE_VERSION}-el`)
  })

  it("a parent approves in Greek, and the Greek sentence they read is what's saved", async () => {
    await showLanguage('el')
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><ParentConsentBar parentId="parent-1" /></MemoryRouter></QueryClientProvider>)
    expect(await screen.findByText('Εγκρίνετε τον λογαριασμό Trak του παιδιού Νίκος;')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Λεπτομέρειες' }))
    expect(screen.getByRole('switch', { name: 'Διακρίσεις' })).not.toBeChecked()
    expect(screen.getByText(consentStatement('Νίκος'))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Έγκριση' }))
    await waitFor(() => expect(grants).toEqual([expect.objectContaining({ statement: consentStatement('Νίκος'), playerUserId: 'child-1' })]))
  })

  it('a 15–17 player agrees in Greek, with informal σου, and the Greek text goes to the database', async () => {
    await showLanguage('el')
    const rpc = vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error: null } as never)
    render(<OwnConsentCard turned={false} onChange={() => {}} />)
    expect(screen.getByText('Ο προπονητής σου θέλει να καταγράφει την πρόοδό σου στο Trak.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Λεπτομέρειες' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Καταλαβαίνω και επιλέγω για τον εαυτό μου.' }))
    await userEvent.click(screen.getByRole('button', { name: 'Έγκριση' }))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('give_my_consent', {
      p_notice_version: `${OWN_CONSENT_NOTICE_VERSION}-el`, p_consent_text: ownConsentText(),
    }))
    cleanup()
    render(<WaitingForParent />)
    expect(screen.getByText('Περιμένουμε τον γονέα σου')).toBeInTheDocument()
  })
})
