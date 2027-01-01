import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Jersey } from '@/components/player/Jersey'

/* TRAK-1108 (Report look 1/11): the jersey's letters print as in the report mockup, cream with a pine outline and a
   hard pine shadow, from the report tokens that are the same in every look. Synthetic names only. */

afterEach(cleanup)

const scaleOf = (text: Element) => text.getAttribute('transform')!.match(/scale\(([\d.]+) ([\d.]+)\)/)!.slice(1).map(Number)

describe('TRAK-1108 the jersey print', () => {
  it('prints the surname and the number in cream, outlined in pine', () => {
    const { container } = render(<Jersey name="Alex Costa" shirt={8} />)
    const print = container.querySelector('[data-surname]')!.closest('g[paint-order]')!
    expect(print.getAttribute('class')!.split(' ')).toEqual(expect.arrayContaining(['fill-report-paper', 'stroke-report-deep']))
    expect(print.getAttribute('class')).not.toMatch(/on-you/)
    expect(print.getAttribute('paint-order')).toBe('stroke')
    expect(print.contains(container.querySelector('[data-shirt]'))).toBe(true)
    for (const text of container.querySelectorAll('text')) expect(Number(text.getAttribute('stroke-width'))).toBeGreaterThan(0)
  })

  it('gives each line a hard pine shadow', () => {
    const { container } = render(<Jersey name="Alex Costa" shirt={8} />)
    const shadows = [...container.querySelectorAll('g[style]')].map(g => g.getAttribute('style'))
    expect(shadows).toHaveLength(2)
    for (const style of shadows) expect(style).toMatch(/drop-shadow\(\d+px \d+px 0 rgb\(var\(--t-report-deep\)\)\)/)
  })

  it('stretches one digit wide and narrows two, as in the mockup', () => {
    const one = render(<Jersey name="Alex Costa" shirt={8} />).container.querySelector('[data-shirt]')!
    const [x1, y1] = scaleOf(one)
    expect(x1 / y1).toBeCloseTo(1.22)
    cleanup()
    const two = render(<Jersey name="Alex Costa" shirt={18} />).container.querySelector('[data-shirt]')!
    const [x2, y2] = scaleOf(two)
    expect(x2 / y2).toBeCloseTo(0.9)
  })
})
