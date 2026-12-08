import { afterEach, describe, expect, it } from 'vitest'
import { currentLanguage, deviceLanguage, i18n, phoneLanguage, SOURCE_LANGUAGE, startLanguage } from '@/lib/i18n'

/* TRAK-413 (Languages 8/8): someone who has never picked a language opens Trak
   in their phone's own language when Trak speaks it, else English. A language
   picked on this device still wins, and the phone's is not kept as a pick, so
   Trak follows the phone until someone picks. */

const phone = (languages: string[], language = languages[0] ?? '') => {
  Object.defineProperty(navigator, 'languages', { value: languages, configurable: true })
  Object.defineProperty(navigator, 'language', { value: language, configurable: true })
}
afterEach(async () => {
  // Back to jsdom's own (en-US).
  delete (navigator as unknown as Record<string, unknown>).languages
  delete (navigator as unknown as Record<string, unknown>).language
  localStorage.clear()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
})

describe('the phone\'s own language', () => {
  it('is the first of the phone\'s languages Trak speaks, region or not', () => {
    phone(['el-GR', 'en-US'])
    expect(phoneLanguage()).toBe('el')
    phone(['en-GB', 'el-GR'])
    expect(phoneLanguage()).toBe('en')
    phone(['fr-FR', 'EL'])
    expect(phoneLanguage()).toBe('el')
  })

  it('is none when Trak speaks none of them; the browser\'s one language when it lists none', () => {
    phone(['fr-FR', 'de'])
    expect(phoneLanguage()).toBeNull()
    phone([], 'el-GR')
    expect(phoneLanguage()).toBe('el')
  })
})

describe('opening Trak for the first time', () => {
  it('a Greek phone opens Trak in Greek, without keeping it as this device\'s pick', async () => {
    phone(['el-GR', 'en-US'])
    await startLanguage()
    expect(currentLanguage()).toBe('el')
    expect(i18n.t('nav:home')).toBe('Αρχική')
    expect(document.documentElement.lang).toBe('el')
    expect(deviceLanguage()).toBeNull()
  })

  it('a phone in a language Trak doesn\'t speak yet opens in English', async () => {
    phone(['pt-PT'])
    await startLanguage()
    expect(currentLanguage()).toBe('en')
  })

  it('a language picked on this device wins over the phone\'s', async () => {
    phone(['el-GR'])
    localStorage.setItem('trak.language', 'en')
    await startLanguage()
    expect(currentLanguage()).toBe('en')
  })
})
