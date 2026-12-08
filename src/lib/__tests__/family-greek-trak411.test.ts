/**
 * TRAK-411 (Languages 6/8), part 1: the family Home's words (alerts, For you, the change lines) in Greek. A guardian
 * reads the formal σας, a player the informal σου. English stays word for word.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { newsAlert, type NewsItem } from '@/lib/games/news'
import { assessmentAlertTitle, eventAlert } from '@/lib/parent-data'
import { reportAlertTitle } from '@/lib/player-report'
import type { PlayerEvent } from '@/lib/player-events'
import english from '@/locales/en/family.json'
import greek from '@/locales/el/family.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const event = { id: 'e1', kind: 'match', opponent: 'Panionios', homeAway: 'home', title: null, date: '2026-11-14', time: '10:00',
  status: 'scheduled', venue: null, sequence: 1, updatedAt: null } as unknown as PlayerEvent
const item = (over: Partial<NewsItem>) => ({ eventId: 'e1', kind: 'plan', at: '2026-11-10T10:00:00Z', event, role: 'starter',
  coachName: null, score: null, ...over }) as NewsItem

describe('TRAK-411: the family Home in Greek', () => {
  it('has every English word in Greek, with the same {{…}} slots', () => {
    expect(Object.keys(greek).sort()).toEqual(Object.keys(english).sort())
    const slots = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map(m => m[1]).sort()
    for (const [key, words] of Object.entries(english)) expect(slots((greek as Record<string, string>)[key]), key).toEqual(slots(words))
  })

  it('says it in English as before', () => {
    expect(newsAlert(item({}), 'parent', 'Nikos').title).toBe('Nikos starts')
    expect(newsAlert(item({ kind: 'plan_changed', role: 'bench' }), 'parent', 'Nikos').title).toBe('Changed: Nikos is on the bench')
    expect(newsAlert(item({ kind: 'review', score: [2, 1] }), 'player', 'Nikos')).toMatchObject({
      title: 'Your coach evaluated your match', description: 'Match vs Panionios (home) · won 2–1', action: 'Read evaluation', bellLabel: 'Read' })
    expect(eventAlert(event, {}).title).toBe('New: Match vs Panionios (home)')
    expect(assessmentAlertTitle('Maria')).toBe('New assessment from Coach Maria')
    expect(reportAlertTitle(null)).toBe('New report from your coach')
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    expect(newsAlert(item({}), 'parent', 'Nikos').title).toBe('Nikos: βασικός')
    expect(newsAlert(item({ kind: 'review', score: [2, 1] }), 'player', 'Nikos')).toMatchObject({
      title: 'Ο προπονητής σου αξιολόγησε τον αγώνα σου', description: 'Αγώνας με Panionios (εντός) · νίκη 2–1' })
    expect(eventAlert({ ...event, status: 'cancelled' } as PlayerEvent, {}).title).toBe('Ακυρώθηκε: Αγώνας με Panionios (εντός)')
    expect(reportAlertTitle('Maria')).toBe('Νέα αναφορά από τον προπονητή Maria')
  })
})
