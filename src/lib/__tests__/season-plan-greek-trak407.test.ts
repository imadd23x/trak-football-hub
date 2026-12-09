/**
 * TRAK-407 (Languages 2/8): the season plan's own words (where the plan stands, weeks left, what is not shared yet, how
 * an objective is going, a phase of play) in Greek. English stays word for word as it was.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { changesText, notSharedYet, phaseLabel, planLabel, seasonLeft, shownPreset, type SeasonPlan } from '@/lib/season-plan'
import { progressLabel } from '@/lib/objective-progress'
import { evalDay, firstDateLine, nextDateLine, rhythmText, weekdayName } from '@/lib/evaluation'
import { nextReportText } from '@/lib/season-plan-page'
import { ruleText, watchState } from '@/lib/watch-first'
import { libraryFor } from '@/lib/player-objectives'
import { lineGroupWord, shortWord } from '@/lib/position-words'
import english from '@/locales/en/seasonPlan.json'
import greek from '@/locales/el/seasonPlan.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const plan = (over: Partial<SeasonPlan> = {}): SeasonPlan => ({
  id: 'p', squad: 'U14', starts_on: '2026-09-01', ends_on: '2027-05-31', shared_at: '2026-11-06T10:00:00Z', positions_known: 'yes',
  watch_rule: null, last_shared_at: null, unshared_parts: [], unshared_players: [], ...over,
} as SeasonPlan)

describe('TRAK-407: the season plan in Greek', () => {
  it('has every English word in Greek, with the same {{…}} slots', () => {
    expect(Object.keys(greek).sort()).toEqual(Object.keys(english).sort())
    for (const [key, words] of Object.entries(english)) {
      const slots = (s: string) => [...s.matchAll(/{{(\w+)}}/g)].map(m => m[1]).sort()
      expect(slots((greek as Record<string, string>)[key]), key).toEqual(slots(words))
    }
  })

  it('says it all in English as before', () => {
    expect(planLabel(plan()).text).toBe('Shared 6 Nov')
    expect(planLabel(plan({ shared_at: null })).text).toBe('Not shared yet')
    expect(planLabel(plan({ unshared_parts: ['dates'] })).text).toBe('Changes not shared')
    expect(seasonLeft(plan(), '2027-05-20')).toBe('2 weeks left')
    expect(seasonLeft(plan(), '2027-05-30')).toBe('1 week left')
    expect(seasonLeft(plan(), '2026-08-01')).toBe('starts 1 Sept')
    expect(seasonLeft(plan(), '2027-06-02')).toBe('season over')
    expect(notSharedYet(plan({ unshared_parts: ['season_objectives'], unshared_players: ['a', 'b', 'c'] }), id => (id === 'a' ? 'Nikos Papas' : undefined)))
      .toEqual(['season objectives', 'Nikos’s objectives', '2 other players’ objectives'])
    expect(changesText(['a', 'b', 'c', 'd'])).toBe('4 changes')
    expect(progressLabel('some_progress')).toBe('Some progress')
    expect(progressLabel('unrated')).toBe('Not rated yet')
    expect(phaseLabel('set_pieces')).toBe('Set pieces')
    expect(phaseLabel('nonsense')).toBeNull()
    expect(weekdayName(0)).toBe('Sunday')
    expect(weekdayName(1, true)).toBe('Mon')
    expect(evalDay('2026-11-29')).toBe('Sun 29 Nov')
    expect(firstDateLine({ startsOn: null, endsOn: null, every: 'month', day: 0, today: '2026-11-01' })).toBe('Add the season’s dates to see your report days.')
    expect(nextDateLine({ dueOn: '2026-11-29', since: '2026-11-01', next: null }, '2026-11-29')).toBe('Due now, since Sun 1 Nov.')
    expect(nextDateLine({ dueOn: null, since: null, next: null }, '2026-11-29')).toBe('No report is left this season.')
    expect(shownPreset(3)).toMatchObject({ title: 'Stay compact', looksLike: 'No more than 35 m from back to front.', phase: 'out_of_possession' })
    expect(rhythmText('month', 0)).toBe('every month, on the last Sunday')
    expect(rhythmText('3m', 6)).toBe('every 3 months, on the last Saturday')
    expect(rhythmText('2w', 3)).toBe('every 2 weeks, on Wednesday')
    expect(ruleText('t2')).toBe('after 2 trainings')
    expect(ruleText('w1')).toBe('after 1 week')
    expect(nextReportText({ dueOn: null, next: '2026-11-29' }, '2026-11-24')).toBe('Next report: Sun 29 Nov (in 5 days)')
    expect(nextReportText({ dueOn: null, next: '2026-11-25' }, '2026-11-24')).toBe('Next report: Wed 25 Nov (tomorrow)')
    expect(nextReportText({ dueOn: '2026-11-24', next: null }, '2026-11-24')).toBe('Report due now')
    const watched = watchState({ since: '2026-11-01T12:00:00Z', rule: 't2', timeZone: 'UTC', now: new Date('2026-11-10T12:00:00Z'),
      sessions: [{ date: '2026-11-03', type: 'training', present: true }] })
    expect(watched).toEqual({ ready: false, why: null, progress: '1 of 2 trainings so far' })
    expect(shortWord('Defender')).toBe('DEF')
    expect(lineGroupWord('GK')).toBe('Goalkeepers')
    const library = libraryFor('Midfielder', [{ id: 's1', title: 'Win it back within 5 seconds' }])
    expect(library[0]).toEqual({ title: 'Wins it back in midfield within 5 seconds', seasonObjectiveId: 's1', supports: 'Win it back within 5 seconds' })
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    expect(planLabel(plan()).text).toMatch(/^Στάλθηκε 6 Νο/)
    expect(planLabel(plan({ shared_at: null })).text).toBe('Δεν έχει σταλεί')
    expect(seasonLeft(plan(), '2027-05-20')).toBe('απομένουν 2 εβδομάδες')
    expect(seasonLeft(plan(), '2027-05-30')).toBe('απομένει 1 εβδομάδα')
    expect(seasonLeft(plan(), '2027-06-02')).toBe('η σεζόν τελείωσε')
    expect(notSharedYet(plan({ unshared_parts: ['dates'], unshared_players: ['x'] }), () => undefined))
      .toEqual(['ημερομηνίες σεζόν', 'στόχοι άλλου παίκτη'])
    expect(changesText(['a', 'b', 'c', 'd'])).toBe('4 αλλαγές')
    expect(progressLabel('on_track')).toBe('Σε καλό δρόμο')
    expect(phaseLabel('transition')).toBe('Μετάβαση')
    expect(weekdayName(0)).toBe('Κυριακή')
    expect(evalDay('2026-11-29')).toMatch(/^Κυρ 29 Νο/)
    expect(nextDateLine({ dueOn: null, since: null, next: null }, '2026-11-29')).toBe('Δεν απομένει αναφορά αυτή τη σεζόν.')
    expect(shownPreset(3)).toMatchObject({ title: 'Μένουμε συμπαγείς', phase: 'out_of_possession' })
    expect(rhythmText('month', 0)).toBe('κάθε μήνα, την τελευταία Κυριακή')
    expect(rhythmText('3m', 6)).toBe('κάθε 3 μήνες, το τελευταίο Σάββατο')
    expect(rhythmText('2w', 3)).toBe('κάθε 2 εβδομάδες, την Τετάρτη')
    expect(ruleText('t2')).toBe('μετά από 2 προπονήσεις')
    expect(nextReportText({ dueOn: null, next: '2026-11-29' }, '2026-11-24')).toMatch(/^Επόμενη αναφορά: .+ \(σε 5 ημέρες\)$/)
    expect(shortWord('Defender')).toBe('ΑΜΥ')
    // A season objective picked from the presets in Greek, or saved earlier in English, is still found, and named in
    // Greek (TRAK-784).
    for (const title of ['Την ξανακερδίζουμε μέσα σε 5 δευτερόλεπτα', 'Win it back within 5 seconds']) {
      const [first] = libraryFor('Midfielder', [{ id: 's1', title }])
      expect(first).toEqual({ title: 'Την ξανακερδίζει στη μεσαία γραμμή μέσα σε 5 δευτερόλεπτα', seasonObjectiveId: 's1', supports: 'Την ξανακερδίζουμε μέσα σε 5 δευτερόλεπτα' })
    }
  })
})
