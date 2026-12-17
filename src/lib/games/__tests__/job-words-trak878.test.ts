// TRAK-878 (4a-11): a player's job is a ready-made one for the place, saved in the words the coach saw and shown in the
// reader's language, or Custom, the coach's own words, shown as written.
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { JOBS, jobKey, shownJob } from '@/lib/games/job-words'
import english from '@/locales/en/jobs.json'
import greek from '@/locales/el/jobs.json'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('ready-made jobs', () => {
  it('every place has its jobs, each in English and Greek, and no job is left out', () => {
    const listed = Object.values(JOBS).flat().sort()
    expect(Object.keys(english).sort()).toEqual(listed)
    expect(Object.keys(greek).sort()).toEqual(listed)
    for (const key of listed) expect(greek[key], key).not.toBe(english[key])
  })

  it('knows a ready-made job in either language, whatever its spaces and capitals', () => {
    expect(jobKey(english.def1)).toBe('def1')
    expect(jobKey(greek.def1)).toBe('def1')
    expect(jobKey(`  ${english.gk2.toUpperCase()}  `)).toBe('gk2')
    expect(jobKey('Mark their 7 and talk to Dellas.')).toBeNull()
    expect(jobKey('')).toBeNull()
    expect(jobKey(null)).toBeNull()
  })

  it('shows a ready-made job in the language showing and the coach\'s own words as written', async () => {
    expect(shownJob(greek.mid3)).toBe(english.mid3)
    await showLanguage('el', { remember: false })
    expect(shownJob(english.mid3)).toBe(greek.mid3)
    expect(shownJob('Mark their 7 and talk to Dellas.')).toBe('Mark their 7 and talk to Dellas.')
    expect(shownJob(null)).toBeNull()
  })
})
