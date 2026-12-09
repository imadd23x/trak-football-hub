/**
 * TRAK-407 (Languages 2/8): the words of an event (its heading, the meet time, the kit) in Greek. English stays word
 * for word, and the kit text saved on an event stays English whatever the coach's language.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { eventHeading, eventTime, type PlayerEvent } from '@/lib/player-events'
import { meetLead } from '@/lib/event-time'
import { colorWord, describeEventKit, describeKit, slotKitWord, type KitDesign } from '@/lib/kit-templates'
import english from '@/locales/en/events.json'
import greek from '@/locales/el/events.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const event = (over: Partial<PlayerEvent>) => ({ kind: 'match', opponent: null, homeAway: null, title: null, time: null, ...over }) as PlayerEvent
const kit: KitDesign = { pattern: 'stripes', shirt: '#781D32', secondary: '#F5F3EC', trim: '#CBA654', shorts: '#F5F3EC', socks: '#781D32' }

describe('TRAK-407: an event in Greek', () => {
  it('has every English word in Greek, with the same {{…}} slots', () => {
    expect(Object.keys(greek).sort()).toEqual(Object.keys(english).sort())
    const slots = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map(m => m[1]).sort()
    for (const [key, words] of Object.entries(english)) expect(slots((greek as Record<string, string>)[key]), key).toEqual(slots(words))
  })

  it('says it in English as before', () => {
    expect(eventHeading(event({ opponent: 'Panionios', homeAway: 'away' }))).toBe('Match vs Panionios (away)')
    expect(eventHeading(event({ opponent: 'Panionios' }))).toBe('Match vs Panionios')
    expect(eventHeading(event({ kind: 'other' }))).toBe('Event')
    expect(eventTime(event({}))).toBe('Time to be confirmed')
    expect(meetLead('17:15', '18:00', 'match')).toBe('45 min before kick-off')
    expect(meetLead('16:30', '18:00', 'training')).toBe('1 h 30 min before the start')
    expect(describeKit(kit)).toBe('Burgundy shirt with white stripes, gold trim, white shorts, burgundy socks')
    expect(slotKitWord('away')).toBe('Away kit')
  })

  it('says it in Greek with Greek showing, but saves the kit text in English', async () => {
    await showLanguage('el')
    expect(eventHeading(event({ opponent: 'Panionios', homeAway: 'home' }))).toBe('Αγώνας με Panionios (εντός)')
    expect(eventHeading(event({ kind: 'training' }))).toBe('Προπόνηση')
    expect(meetLead('17:15', '18:00', 'match')).toBe('45 λεπ. πριν τη σέντρα')
    expect(colorWord('#781D32')).toBe('Μπορντό')
    // TRAK-792: each colour after «σε», so no colour has to agree with the part it colours.
    expect(describeKit(kit)).toBe('Φανέλα σε μπορντό με ρίγες σε λευκό, τελείωμα σε χρυσό, σορτς σε λευκό, κάλτσες σε μπορντό')
    expect(describeEventKit({ version: 1, slot: 'home', design: kit }))
      .toBe('Home kit: Burgundy shirt with white stripes, gold trim, white shorts, burgundy socks')
  })
})
