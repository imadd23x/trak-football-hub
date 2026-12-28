import { describe, expect, it } from 'vitest'
import { partById } from '@/lib/library/play-it-right'
import EN from '@/locales/en/homework.json'
import EL from '@/locales/el/homework.json'
import { HOMEWORK, homeworkById } from '../homework'

/* TRAK-825 (IDP 15/27): the homework list. Three home drills each for Technical, Tactical and Physical, and Play It
   Right parts for Attitude, each with its words in English and Greek.
   TRAK-1004: report day offers the topics' practices instead (homework-practices-trak1004.test.tsx); these twelve stay
   in HOMEWORK, no longer offered, so homework given before keeps its name and steps. */

describe('TRAK-825: the homework list', () => {
  it('has three home drills for each of Technical, Tactical and Physical, with minutes', () => {
    for (const band of ['technical', 'tactical', 'physical'] as const) {
      const drills = HOMEWORK.filter(h => h.band === band)
      expect(drills, band).toHaveLength(3)
      for (const d of drills) {
        expect(d.part, d.id).toBeUndefined()
        expect(d.minutes, d.id).toBeGreaterThan(0)
      }
    }
  })

  it('points Attitude to Play It Right parts that exist', () => {
    const attitude = HOMEWORK.filter(h => h.band === 'attitude')
    expect(attitude.map(d => d.part)).toEqual(['match', 'train', 'sport'])
    for (const d of attitude) expect(partById(d.part), d.id).toBeDefined()
  })

  it('keeps ids the database accepts, each once', () => {
    const ids = HOMEWORK.map(d => d.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,60}$/)
    expect(homeworkById('keepy-ups')?.band).toBe('technical')
    expect(homeworkById('nothing')).toBeUndefined()
  })

  it('has a name and three steps for each, in English and Greek, and no other words', () => {
    for (const words of [EN, EL] as Record<string, { name: string; steps: string[] }>[]) {
      expect(Object.keys(words).sort()).toEqual(HOMEWORK.map(d => d.id).sort())
      for (const [id, { name, steps }] of Object.entries(words)) {
        expect(name.trim(), id).not.toBe('')
        expect(steps, id).toHaveLength(3)
      }
    }
    expect(EL['wall-passes'].name).not.toBe(EN['wall-passes'].name)
  })
})
