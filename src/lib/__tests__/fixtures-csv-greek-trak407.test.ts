/**
 * TRAK-407 (Languages 2/8): what the fixtures import says is wrong with a row or a file, in Greek. English stays word
 * for word (fixtures-csv.test.ts holds it); the template and the header names a file may use stay English.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { readFixturesCsv, validateFixture, type FixtureValues } from '@/lib/fixtures-csv'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const row = (over: Partial<FixtureValues>): FixtureValues =>
  ({ date: '2026-11-14', kickoff: '10:00', meetTime: '', opponent: 'Rivals FC', homeAway: 'Away', venue: '', kit: '', ...over })

describe('TRAK-407: the fixtures import in Greek', () => {
  it('says it in English as before', () => {
    expect(validateFixture(row({ kickoff: '25:00' }), 2).problems).toEqual(['Kick-off "25:00" is not possible.'])
    expect(readFixturesCsv('').fileErrors).toEqual(['The file is empty.'])
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    expect(validateFixture(row({ kickoff: '25:00' }), 2).problems).toEqual(['Σέντρα: η ώρα «25:00» δεν είναι δυνατή.'])
    expect(validateFixture(row({ date: '' }), 2).problems).toEqual(['Λείπει η ημερομηνία.'])
    expect(readFixturesCsv('').fileErrors).toEqual(['Το αρχείο είναι κενό.'])
    const read = readFixturesCsv('Date,Kickoff,Opponent,Notes\n2026-11-14,10:00,Rivals FC,x\n2026-11-14,10:00,Rivals FC,y\n')
    expect(read.warnings).toEqual(['Η στήλη «Notes» δεν χρησιμοποιείται και θα παραλειφθεί.'])
    expect(read.rows[1].problems).toEqual(['Ίδιος αγώνας με τη γραμμή 2.'])
  })
})
