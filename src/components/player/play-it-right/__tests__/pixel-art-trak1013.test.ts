import { describe, expect, it } from 'vitest'
import curriculum from '@/lib/library/curriculum.json'
import { MOVES, TOPIC_MOVES } from '../pixel-art'

// TRAK-1013: each of the topics has art, so none shows an empty box.
describe('TRAK-1013: the pixel players', () => {
  it('every topic has a move, and every move is drawn', () => {
    const missing = curriculum.topics.filter(topic => !MOVES.has(TOPIC_MOVES[topic.id]))
    expect(missing.map(topic => topic.id)).toEqual([])
    expect(curriculum.topics.length).toBe(63)
  })

  it('the end of a topic and the mascot have their own art', () => {
    expect(MOVES.has('cheer')).toBe(true)
    expect(MOVES.has('mini')).toBe(true)
  })
})
