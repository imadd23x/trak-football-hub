/**
 * TRAK-725 (Player look 2/15, index TRAK-723): the band as five steps with its word and no number, and an objective as a
 * four-step path. A screen reader hears one sentence for each, not a row of boxes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { PINE_BANDS } from '@/lib/types'
import type { Progress } from '@/lib/objective-progress'

afterEach(() => { cleanup() })
// TRAK-762: the look's band colours are tokens, rgb(var(--t-band-…, r g b)), which jsdom drops from a style; here they
// are their dark shades written plainly, so the bar's colour can be read.
vi.mock('@/lib/types', async original => {
  const actual = await original<typeof import('@/lib/types')>()
  const plain = (colour: string) => `#${colour.match(/, (\d+) (\d+) (\d+)\)\)$/)!.slice(1).map(v => Number(v).toString(16).padStart(2, '0')).join('')}`
  return { ...actual, PINE_BANDS: Object.fromEntries(Object.entries(actual.PINE_BANDS).map(([word, b]) => [word, { color: plain(b.color), text: plain(b.text) }])) }
})

const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
const filled = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-filled]')]
// A score in each band, and the steps it fills.
const SCORES = { Difficult: [1, 1], Developing: [3, 2], Steady: [5, 3], Good: [8, 4], Exceptional: [10, 5] } as const

describe('TRAK-725: the band bar in steps', () => {
  it('fills one step for Difficult up to five for Exceptional, in the band\'s colour', () => {
    for (const [word, [score, steps]] of Object.entries(SCORES)) {
      const { container, unmount } = render(<CategoryBar label="Work rate" score={score} steps />)
      expect([word, filled(container).length, container.querySelectorAll('.grid > div').length]).toEqual([word, steps, 5])
      // TRAK-856: the player look is always on, so the steps take its own band colours.
      expect(filled(container).map(el => el.style.backgroundColor)).toEqual(Array(steps).fill(rgb(PINE_BANDS[word as keyof typeof PINE_BANDS].color)))
      expect(container.textContent).toBe(`Work rate${word}`)
      unmount()
    }
  })

  it('reads as one sentence, with the way it moved, and an arrow before the word', () => {
    const { container } = render(<>
      <CategoryBar label="Work rate" score={8} steps move={1} />
      <CategoryBar label="Tactical" score={3} steps move={-1} />
      <CategoryBar label="Attitude" score={5} steps />
      <CategoryBar label="Physical" steps />
    </>)
    expect(screen.getAllByRole('img').map(el => el.getAttribute('aria-label'))).toEqual(['Work rate: Good, up', 'Tactical: Developing, down', 'Attitude: Steady', 'Physical'])
    const [up, down, still] = [...container.querySelectorAll('[role="img"] > div:first-child > span:last-child')]
    expect([up.firstElementChild?.tagName, down.firstElementChild?.tagName, still.firstElementChild]).toEqual(['svg', 'svg', null])
    expect(up.firstElementChild?.classList.contains('lucide-arrow-up')).toBe(true)
    expect(filled(container.lastElementChild as HTMLElement)).toHaveLength(0)
  })

  it('without steps, the bar is as before', () => {
    const { container } = render(<CategoryBar label="Work rate" score={8} />)
    expect(container.querySelector('[role="img"]')).toBeNull()
    expect(container.querySelector<HTMLElement>('div[style*="width"]')!.style.width).toBe('80%')
  })
})

const PATH: [Progress, number, string, string][] = [
  ['not_yet', 1, 'bg-ink-2', 'Not yet'], ['some_progress', 2, 'bg-attention', 'Some progress'],
  ['on_track', 3, 'bg-success', 'On track'], ['met', 4, 'bg-success', 'Met'],
]

describe('TRAK-725: the objective path', () => {
  it('fills a step per stage, quiet, then amber, then green', () => {
    for (const [now, steps, tone, word] of PATH) {
      const { container, unmount } = render(<ObjectivePath label="Scan before you receive" now={now} />)
      expect([now, filled(container).length, container.querySelectorAll('.grid > div').length]).toEqual([now, steps, 4])
      expect([now, filled(container).every(el => el.classList.contains(tone))]).toEqual([now, true])
      expect(screen.getByRole('img', { name: `Scan before you receive: ${word}, step ${steps} of 4` })).toBeTruthy()
      expect(container.textContent).toBe(word)
      unmount()
    }
  })

  it('says the step it moved from, and nothing when it stayed', () => {
    const { container, rerender } = render(<ObjectivePath label="Scan before you receive" now="on_track" before="some_progress" />)
    expect(container.textContent).toBe('On track from Some progress')
    rerender(<ObjectivePath label="Scan before you receive" now="on_track" before="on_track" />)
    expect(container.textContent).toBe('On track')
  })
})
