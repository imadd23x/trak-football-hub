import { expect, test, type Page } from '@playwright/test'

// TRAK-1037 (Play It Right mascots 4/7): the throw-in, the keeper, the header, the toss and the balance. Vite serves the
// real drawing code, no account needed. The clock is stepped one tick at a time (24 a second). Each frame is read as
// parts: every ball (a solid ink hub inside cream panels) and every boot (the pale sole line under the boot's own colour:
// green for one player, orange for the partner).
type Part = [kind: string, x: number, y: number]

async function sample(page: Page, topic: string, ticks: number, width: number): Promise<Part[][]> {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: `<canvas style="width:${width}px;height:94px"></canvas>`,
  }))
  await page.goto('/mascot-test')
  return page.evaluate(async ({ path, topic, ticks }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move: topic })
    const INK = 0x0b1518, CREAM = 0xfffdf2, SOLE = 0xcfe5d9, BOOTS = { green: 0x092d23, orange: 0xff6923 }
    // The ball's hub is an ink disc of radius 2; its panels are cream (or pale at the rim) just outside it.
    const HUB: number[][] = [], PANELS: number[][] = []
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const d = Math.hypot(i, j)
      if (d <= 2.3) HUB.push([i, j]); else if (d > 2.5 && d <= 3.6) PANELS.push([i, j])
    }
    const frames: [string, number, number][][] = []
    for (let tick = 0; tick <= ticks; tick++) {
      next!(1000 + tick * 1000 / 24)
      const { width, height } = cv, data = ctx.getImageData(0, 0, width, height).data
      const colour = (x: number, y: number) => x < 0 || y < 0 || x >= width || y >= height ? -1
        : data[(y * width + x) * 4] * 65536 + data[(y * width + x) * 4 + 1] * 256 + data[(y * width + x) * 4 + 2]
      // Touching pixels (within `reach`) that pass `hit`, as patches.
      const patches = (hit: (x: number, y: number) => boolean, reach: number) => {
        const seen = new Uint8Array(width * height), found: number[][][] = []
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
          if (seen[y * width + x] || !hit(x, y)) continue
          const open = [[x, y]], patch: number[][] = []
          seen[y * width + x] = 1
          while (open.length) {
            const [a, b] = open.pop()!
            patch.push([a, b])
            for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
              const u = a + i, v = b + j
              if (u >= 0 && v >= 0 && u < width && v < height && !seen[v * width + u] && hit(u, v)) { seen[v * width + u] = 1; open.push([u, v]) }
            }
          }
          found.push(patch)
        }
        return found
      }
      const centre = (patch: number[][]) => [0, 1].map(k => Math.round(patch.reduce((s, p) => s + p[k], 0) / patch.length * 10) / 10)
      const parts: [string, number, number][] = []
      const hub = (x: number, y: number) => HUB.every(([i, j]) => colour(x + i, y + j) === INK)
        && PANELS.filter(([i, j]) => [CREAM, SOLE].includes(colour(x + i, y + j))).length >= PANELS.length * .55
      for (const patch of patches(hub, 1)) parts.push(['ball', ...centre(patch)] as [string, number, number])
      // A tipped boot breaks the sole line, so pieces 3 px apart are one boot. Two boots that touch read as one.
      for (const [kind, top] of Object.entries(BOOTS))
        for (const patch of patches((x, y) => colour(x, y) === SOLE && colour(x, y - 1) === top, 3))
          parts.push([kind, ...centre(patch)] as [string, number, number])
      frames.push(parts.sort())
    }
    stop()
    return frames
  }, { path: '/src/components/player/play-it-right/pixel-art.ts', topic, ticks })
}

const distance = (a: Part, b: Part) => Math.hypot(a[1] - b[1], a[2] - b[2])
// The farthest any boot moves from one tick to the next.
const step = (from: Part[], to: Part[]) => Math.max(0, ...to.filter(part => part[0] !== 'ball').map(part => {
  const same = from.filter(p => p[0] === part[0])
  return same.length ? Math.min(...same.map(p => distance(p, part))) : 0
}))

// Beats per loop (two ticks each), each player's boot colour, and whether the ball is always in view. The throw-in's
// ball rolls off the canvas and comes back in the next gather.
const TOPICS: Record<string, { move: string, beats: number, boots: string[], ballAlways: boolean }> = {
  tac16: { move: 'throwin', beats: 46, boots: ['green'], ballAlways: false },
  tec13: { move: 'keeper', beats: 36, boots: ['green'], ballAlways: true },
  tec11: { move: 'header', beats: 40, boots: ['green', 'orange'], ballAlways: true },
  // Two kits, and the partner is mirrored: both stand on one leg while they hold the ball.
  phy02: { move: 'toss', beats: 48, boots: ['green', 'orange'], ballAlways: true },
  phy12: { move: 'balance', beats: 40, boots: ['green'], ballAlways: true },
}

for (const width of [164, 150]) {
  for (const [topic, { move, beats, boots, ballAlways }] of Object.entries(TOPICS)) {
    test(`${topic} ${move} at ${width} px: one ball that leaves and meets the hands without jumping, both boots in view, and the next loop starts alike`, async ({ page }) => {
      const loop = beats * 2
      const frames = await sample(page, topic, loop * 2, width)
      const count = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind).length
      const missing = frames.flatMap((frame, i) =>
        count(frame, 'ball') > 1 || (ballAlways && count(frame, 'ball') < 1) || boots.some(kind => count(frame, kind) < 2)
          ? [`tick ${i}: ${count(frame, 'ball')} balls, ${boots.map(kind => count(frame, kind)).join(' + ')} boots`] : [])
      expect(missing).toEqual([])
      // A ball that is let go or caught on the wrong beat jumps between the grip and its flight: 31–42 px in a tick
      // before this step. The fastest throw here moves it 15.6 px.
      const flying = frames.slice(1).flatMap((frame, i) => {
        const [a, b] = [frames[i], frame].map(f => f.filter(p => p[0] === 'ball'))
        return a.length === 1 && b.length === 1 && distance(a[0], b[0]) > 16
          ? [`tick ${i + 1}: the ball jumps ${distance(a[0], b[0]).toFixed(1)} px`] : []
      })
      expect(flying).toEqual([])
      const jumps = frames.slice(1).flatMap((frame, i) => step(frames[i], frame) > 9
        ? [`tick ${i + 1}: a boot jumps ${step(frames[i], frame).toFixed(1)} px`] : [])
      expect(jumps).toEqual([])
      expect(frames[loop]).toEqual(frames[0])
      expect(frames[loop * 2]).toEqual(frames[0])
    })
  }
}

// From draft #1261: with reduced motion the throw-in holds the ball overhead, and both arms show beside the head.
test('the reduced-motion throw-in keeps both arms visible alongside the head', async ({ page }) => {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: '<canvas style="width:164px;height:94px"></canvas>',
  }))
  await page.goto('/mascot-test')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const frames = await page.evaluate(async path => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move: 'tac16' })
    const SKIN = [0xffbb81, 0xf19358], frames: Record<string, number>[] = []
    for (let tick = 0; tick <= 24; tick++) {
      next!(1000 + tick * 1000 / 24)
      const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data
      const counts: Record<string, number> = {}
      for (const [name, left, top, right, bottom] of [['left', 17, 24, 26, 42], ['right', 57, 24, 66, 42]] as const) {
        let count = 0
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
          const i = (y * cv.width + x) * 4
          if (SKIN.includes(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2])) count++
        }
        counts[name] = count
      }
      frames.push(counts)
    }
    stop()
    return frames
  }, '/src/components/player/play-it-right/pixel-art.ts')
  expect(Math.min(frames[0].left, frames[0].right)).toBeGreaterThan(12)
  for (const frame of frames) expect(frame).toEqual(frames[0])
})
