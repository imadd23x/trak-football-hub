/**
 * TRAK-817 (IDP 7/27): every report screen names its period, "Report period 9 Nov to 20 Dec": from the day after the
 * last report day, or the season's first day for the first report, to this report day.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { periodFrom, reportPeriod } from '@/lib/player-report'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-817 the report period', () => {
  it('starts the day after the last report day, or on the season’s first day', () => {
    expect(periodFrom('2026-11-08', '2026-09-01')).toBe('2026-11-09')
    expect(periodFrom('2026-12-31', '2026-09-01')).toBe('2027-01-01')
    expect(periodFrom(null, '2026-09-01')).toBe('2026-09-01')
  })
  it('says it in English and Greek', async () => {
    expect(reportPeriod('2026-11-09', '2026-12-20')).toBe('Report period 9 Nov to 20 Dec')
    await showLanguage('el')
    expect(reportPeriod('2026-11-09', '2026-12-20')).toMatch(/^Περίοδος αναφοράς 9 \S+ έως 20 \S+$/)
  })
})
