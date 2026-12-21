import { describe, expect, it } from 'vitest'
import { DRILL_OBJECTIVES, forObjectives } from '@/lib/training/library/objectives'
import { LIBRARY } from '@/lib/training/library'
import { objectiveKey, type ObjectiveKey } from '@/lib/objective-words'
import en from '@/locales/en/objectives.json'
import el from '@/locales/el/objectives.json'

describe('TRAK-931: the drills for the season objectives', () => {
  it('names only real drills and real season objectives', () => {
    const ids = new Set(LIBRARY.map(d => d.id))
    for (const [id, keys] of Object.entries(DRILL_OBJECTIVES)) {
      expect(ids.has(id), id).toBe(true)
      expect(keys.length, id).toBeGreaterThan(0)
      for (const k of keys) expect(k, id).toMatch(/^preset[0-5]Title$/)
    }
  })

  it('keeps the drills for a squad objective saved in either language', () => {
    const keys = new Set([objectiveKey(en.preset2Title), objectiveKey(el.preset3Title)].filter((k): k is ObjectiveKey => !!k))
    const kept = LIBRARY.filter(forObjectives(keys)).map(d => d.id)
    expect(kept).toContain('lib-go-wide-first')
    expect(kept).toContain('lib-hold-the-line')
    expect(kept).not.toContain('lib-win-it-pass-it-out')
    expect(kept).not.toContain('lib-just-play')
  })

  it('keeps nothing for a coach-written objective or for set pieces alone', () => {
    expect(objectiveKey('Score more from corners')).toBeNull()
    expect(LIBRARY.filter(forObjectives(new Set())).length).toBe(0)
    expect(LIBRARY.filter(forObjectives(new Set<ObjectiveKey>(['preset4Title']))).length).toBe(0)
  })
})
