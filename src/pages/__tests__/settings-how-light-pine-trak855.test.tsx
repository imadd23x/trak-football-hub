/**
 * TRAK-855 (Light Pine 5/9), Settings and How Trak works: what the TRAK-854 check found. P13b the other calendars are
 * white buttons with a thin line, not grey fills. P2c How Trak works heads its cards in sentence case, in English and
 * Greek, and its rating lines are not 9 px capitals. (P13a, the children and consent rows in a parent's Settings, went
 * with TRAK-992: they are on the parent's Profile and each child's page now.)
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8')

describe('TRAK-855 Settings and How Trak works in light Pine', () => {
  it('P13b: the other calendars are not grey fills', () => {
    const calendar = source('src/components/trak/AddToCalendar.tsx')
    expect(calendar).not.toContain('--t-raised')
    expect(calendar).toContain("variant={main ? 'primary' : 'secondary'}") // TRAK-985: Arc's outlined button
  })

  it('P2c: How Trak works heads its cards in sentence case, in English and Greek', () => {
    for (const lang of ['en', 'el']) {
      const words = JSON.parse(source(`src/locales/${lang}/howTrakWorks.json`))
      for (const key of ['ideaLabel', 'bandsLabel', 'engineLabel', 'whyLabel', 'rating']) {
        expect(words[key], `${lang} ${key}`).not.toBe(words[key].toUpperCase())
      }
    }
    const page = source('src/pages/HowTrakWorks.tsx')
    expect(page).not.toContain('MetadataLabel')
    expect(page).not.toContain('text-[9px]')
    expect(page.match(/<h2 className=\{familyH2\}>/g)).toHaveLength(4)
  })
})
