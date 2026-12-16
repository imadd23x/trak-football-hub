import type { Locator, Page } from '@playwright/test'

/** A chip's words against the fill behind them, as WCAG measures it (TRAK-852). Each colour is painted on a canvas, so
 *  any CSS colour reads as sRGB and a see-through fill is laid over what is behind it. */
export const chipContrast = (words: Locator) => words.evaluate(el => {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const lay = (colour: string) => { paint.fillStyle = colour; paint.fillRect(0, 0, 1, 1) }
  const read = () => [...paint.getImageData(0, 0, 1, 1).data]
  // The fills behind the words, nearest first, down to the first solid one.
  const fills: string[] = []
  for (let box: Element | null = el; box; box = box.parentElement) {
    const fill = getComputedStyle(box).backgroundColor
    paint.clearRect(0, 0, 1, 1)
    lay(fill)
    const alpha = read()[3]
    if (alpha > 0) fills.push(fill)
    if (alpha === 255) break
  }
  lay('white')
  fills.reverse().forEach(lay)
  const fill = read()
  lay(getComputedStyle(el).color)
  const text = read()
  const light = (colour: number[]) => colour.slice(0, 3).map(v => v / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const [hi, lo] = [light(fill), light(text)].sort((a, b) => b - a)
  return { fill: fill.slice(0, 3).join(' '), ratio: (hi + 0.05) / (lo + 0.05) }
})

/** Light Pine as step 3 puts it on a coach's screens (TRAK-853): the class and the theme on <html>. Colours fade over,
 *  so it waits for them to settle. */
export async function lightPine(page: Page) {
  await page.evaluate(() => { document.documentElement.classList.add('trak-pine'); document.documentElement.dataset.theme = 'light' })
  await page.waitForTimeout(400)
}

/** A coach list as Pen draws it (TRAK-852, D1 to D3): a sentence-case heading, one panel whose rows have no edge of
 *  their own, and each row's status as plain words, not a box. `region` is the list's section. */
export const listLook = async (region: Locator) => ({
  heading: await region.getByRole('heading').first().evaluate(el => getComputedStyle(el).textTransform),
  panel: await region.getByRole('list').evaluate(el => { const s = getComputedStyle(el); return { edge: s.borderTopWidth, radius: s.borderTopLeftRadius } }),
  rows: await region.getByRole('link').evaluateAll(links => links.map(link => {
    const row = getComputedStyle(link), status = getComputedStyle(link.lastElementChild!)
    return { edge: row.borderLeftWidth, shadow: row.boxShadow, statusEdge: status.borderTopWidth, statusFill: status.backgroundColor }
  })),
})
export const PLAIN_ROW = { edge: '0px', shadow: 'none', statusEdge: '0px', statusFill: 'rgba(0, 0, 0, 0)' }
