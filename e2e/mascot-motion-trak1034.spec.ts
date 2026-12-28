import { expect, test, type Page } from '@playwright/test'

// TRAK-1034 (Play It Right mascots 1/7). Vite serves the real drawing code, no account needed. The clock is stepped
// one tick at a time (24 a second), so a hand that is hidden for a single frame can't slip past between screenshots.
type Region = [name: string, part: 'skin' | 'sole' | 'ink', left: number, top: number, right: number, bottom: number]

async function sample(page: Page, move: string, ticks: number, regions: Region[], still = false) {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: '<canvas style="width:164px;height:94px"></canvas>',
  }))
  await page.goto('/mascot-test')
  await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' })
  return page.evaluate(async ({ path, move, ticks, regions }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const colours = { skin: [0xffbb81, 0xf19358], sole: [0xcfe5d9], ink: [0x0b1518] }
    const frames: Record<string, number>[] = []
    for (let tick = 0; tick <= ticks; tick++) {
      next!(1000 + tick * 1000 / 24)
      const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data
      const counts: Record<string, number> = { width: cv.width, height: cv.height }
      for (const [name, part, left, top, right, bottom] of regions) {
        let count = 0
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
          const i = (y * cv.width + x) * 4
          if (colours[part].includes(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2])) count++
        }
        counts[name] = count
      }
      frames.push(counts)
    }
    stop()
    return frames
  }, { path: '/src/components/player/play-it-right/pixel-art.ts', move, ticks, regions })
}

for (const topic of ['tec02', 'tac02']) {
  test(`${topic}: both arms and both boots stay visible through two dribbling strides`, async ({ page }) => {
    const frames = await sample(page, topic, 32, [
      ['left', 'skin', 33, 46, 58, 68], ['right', 'skin', 80, 46, 100, 68],
      ['rear', 'sole', 42, 68, 66, 86], ['front', 'sole', 66, 68, 85, 86],
    ])
    const missing = frames.flatMap(({ left, right, rear, front }, i) =>
      Math.min(left, right) < 6 || Math.min(rear, front) < 2 ? [i] : [])
    expect(missing).toEqual([])
    // A stride is 8 beats, 16 frames: the second matches the first, with no jump where they join.
    expect(frames.slice(16)).toEqual(frames.slice(0, 17))
    expect(new Set(frames.slice(0, 16).map(f => JSON.stringify(f))).size).toBeGreaterThan(8)
  })
}

test('the pitch mascot keeps both arms and fits its 46 × 78 canvas through its idle loop', async ({ page }) => {
  const frames = await sample(page, 'mini', 36, [
    ['left', 'skin', 0, 30, 14, 60], ['right', 'skin', 32, 30, 46, 60],
    ['topRow', 'ink', 0, 0, 46, 1], ['leftColumn', 'ink', 0, 0, 1, 78],
  ])
  expect(frames[0]).toMatchObject({ width: 46, height: 78 })
  for (const { left, right, topRow, leftColumn } of frames) {
    expect(Math.min(left, right)).toBeGreaterThan(5)
    expect(topRow + leftColumn).toBe(0)
  }
  // The idle loop is 18 beats, 36 frames, and comes back to where it began.
  expect(frames[36]).toEqual(frames[0])
})

test('with reduced motion the dribble holds one frame, with both arms', async ({ page }) => {
  const frames = await sample(page, 'tec02', 12, [
    ['left', 'skin', 33, 46, 58, 68], ['right', 'skin', 80, 46, 100, 68],
  ], true)
  expect(Math.min(frames[0].left, frames[0].right)).toBeGreaterThan(5)
  for (const frame of frames) expect(frame).toEqual(frames[0])
})
