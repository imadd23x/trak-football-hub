/**
 * TRAK-412 (Languages 7/8): the link a reset or sign-in email brings you back to carries the language of the screen
 * it was asked from, so Supabase's template can pick Greek or English (Kostas, 8 Dec).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { linkWithLanguage } from '@/lib/email-language'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-412: the screen language on the link back', () => {
  it('says en on the English screen and el on the Greek one, in the exact form the templates compare', async () => {
    expect(linkWithLanguage('/reset-password', 'https://trakfootball.com')).toBe('https://trakfootball.com/reset-password?lang=en')
    await showLanguage('el')
    expect(linkWithLanguage('/reset-password', 'https://trakfootball.com')).toBe('https://trakfootball.com/reset-password?lang=el')
    expect(linkWithLanguage('/parent-invite', 'https://trakfootball.com')).toBe('https://trakfootball.com/parent-invite?lang=el')
  })
})
