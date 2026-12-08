import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { squadLabelFrom, whatsAppShareText, type ShareableEvent } from '../event-share'
import english from '@/locales/en/coachSchedule.json'
import greek from '@/locales/el/coachSchedule.json'

// TRAK-412 (Languages 7/8): "Share to WhatsApp" writes the message in the
// language the coach's Trak is showing. English is pinned word for word in
// event-share.test.ts.

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const training: ShareableEvent = {
  id: 'ev-13', kind: 'training', squadLabel: 'U15', date: '2026-10-13', startTime: '18:00', meetTime: null,
  opponent: null, homeAway: null, venue: 'Main pitch', kit: null, status: 'scheduled', cancelReason: null,
}
const opts = { childNames: [] as string[] }
const link = 'https://trakfootball.com/event/ev-13'

describe('the WhatsApp message in Greek', () => {
  it('a training', async () => {
    await showLanguage('el')
    expect(whatsAppShareText(training, opts)).toBe([
      '*⚽ ΠΡΟΠΟΝΗΣΗ | U15 Προπόνηση*',
      '📅 Πότε: Τρί, 13 Οκτ στις 18:00',
      '🏟️ Γήπεδο: Main pitch',
      `🔗 Λεπτομέρειες και διαθεσιμότητα: ${link}`,
    ].join('\n'))
  })

  it('a match with meet time, kick-off and kit', async () => {
    await showLanguage('el')
    expect(whatsAppShareText({ ...training, kind: 'match', opponent: 'Rivals FC', homeAway: 'away', meetTime: '17:15', kit: 'White' }, opts)).toBe([
      '*⚔️ ΑΓΩΝΑΣ | U15 Αγώνας με Rivals FC (Εκτός)*',
      '📅 Πότε: Τρί, 13 Οκτ',
      '⏰ Συνάντηση: 17:15 | Σέντρα: 18:00',
      '🏟️ Γήπεδο: Main pitch',
      '👕 Εμφάνιση: White',
      `🔗 Επιβεβαιώστε τη διαθεσιμότητα: ${link}`,
    ].join('\n'))
  })

  it('a cancellation with its reason', async () => {
    await showLanguage('el')
    expect(whatsAppShareText({ ...training, status: 'cancelled', cancelReason: 'Rain' }, opts)).toBe([
      '*❌ ΑΚΥΡΩΘΗΚΕ | U15 Προπόνηση*',
      '📅 Τρί, 13 Οκτ στις 18:00',
      '📌 Λόγος: Rain',
      'Αυτή η προπόνηση δεν θα γίνει.',
      `🔗 Λεπτομέρειες: ${link}`,
    ].join('\n'))
  })

  it('a training with a meet time, and no time yet', async () => {
    await showLanguage('el')
    expect(whatsAppShareText({ ...training, meetTime: '17:45' }, opts)).toContain('⏰ Συνάντηση: 17:45 | Έναρξη: 18:00')
    expect(whatsAppShareText({ ...training, startTime: null }, opts)).toContain('📅 Πότε: Τρί, 13 Οκτ, η ώρα θα επιβεβαιωθεί')
    expect(squadLabelFrom([])).toBe('Ομάδα')
  })

  it('every message word has a Greek version', () => {
    const keys = Object.keys(english).filter(k => k.startsWith('wa'))
    expect(keys.length).toBeGreaterThan(20)
    for (const key of keys) expect((greek as Record<string, string>)[key], key).toBeTruthy()
  })
})
