import { expect, test, type Page } from '@playwright/test'

// TRAK-1036 (Play It Right mascots 3/7): kicks, taps, juggles and the scan. Vite serves the real drawing code, no
// account needed. The clock is stepped one tick at a time (24 a second). Each frame is read as parts: every hand (a
// solid patch of light skin) and every boot (the pale sole line under the boot's own colour: green for one player,
// orange for the partner).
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
    const LIGHT = 0xffbb81, SOLE = 0xcfe5d9, BOOTS = { green: 0x092d23, orange: 0xff6923 }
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
      const light = (x: number, y: number) => colour(x, y) === LIGHT
      const parts: [string, number, number][] = []
      // A hand is a solid disc. A face is far bigger; a thigh or a cheek never holds a 5 × 3 block.
      for (const patch of patches(light, 1)) {
        const solid = patch.some(([a, b]) => [0, 1, 2, 3, 4].every(i => [0, 1, 2].every(j => light(a + i, b + j))))
        if (solid && patch.length < 200) parts.push(['hand', ...centre(patch)] as [string, number, number])
      }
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
// The farthest any hand or boot moves from one tick to the next.
const step = (from: Part[], to: Part[]) => Math.max(0, ...to.map(part => {
  const same = from.filter(p => p[0] === part[0])
  return same.length ? Math.min(...same.map(p => distance(p, part))) : 0
}))
// How far the stiller of a player's two boots moves from one tick to the next: the support boot, during a kick.
const support = (from: Part[], to: Part[], kind: string) => {
  const [a, b] = [from, to].map(frame => frame.filter(p => p[0] === kind).sort((p, q) => p[1] - q[1]))
  return a.length === 2 && b.length === 2 ? Math.min(distance(a[0], b[0]), distance(a[1], b[1])) : 0
}

// Beats per loop (two ticks each), each player's boot colour, hands in view, and the ticks of the loop in which the
// support boot stays planted (the wind-up, contact and follow-through of each kick; the whole loop when the player
// stands throughout).
const TOPICS: Record<string, { move: string, beats: number, boots: string[], hands: number | null, planted: (tick: number) => boolean }> = {
  tec01: { move: 'taps', beats: 8, boots: ['green'], hands: 2, planted: () => true },
  // The ball rises in front of the raised hand, so only the boots are counted.
  att06: { move: 'juggle', beats: 28, boots: ['green'], hands: null, planted: () => true },
  tec04: { move: 'wallpass', beats: 26, boots: ['green'], hands: 2, planted: () => true },
  // Two shots a loop, one at each target. The run-up and the jog back move both feet.
  tec08: { move: 'shoot', beats: 108, boots: ['green'], hands: 2, planted: t => t % 108 >= 18 && t % 108 <= 36 },
  tec10: { move: 'cross', beats: 48, boots: ['green', 'orange'], hands: 4, planted: () => true },
  tac01: { move: 'scan', beats: 54, boots: ['green'], hands: 2, planted: () => true },
  // The first touch opens with the same pass as the wall pass, then turns and runs.
  tec05: { move: 'firsttouch', beats: 58, boots: ['green'], hands: 2, planted: t => t % 116 >= 8 && t % 116 <= 26 },
}

for (const width of [164, 150]) {
  for (const [topic, { move, beats, boots, hands, planted }] of Object.entries(TOPICS)) {
    test(`${topic} ${move} at ${width} px: the support boot stays planted, nothing is hidden or jumps, and the next loop starts alike`, async ({ page }) => {
      const loop = beats * 2
      const sampled = await sample(page, topic, loop * 2, width)
      const frames = hands === null ? sampled.map(frame => frame.filter(p => p[0] !== 'hand')) : sampled
      const count = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind).length
      const missing = frames.flatMap((frame, i) =>
        (hands !== null && count(frame, 'hand') !== hands) || boots.some(kind => count(frame, kind) < 2)
          ? [`tick ${i}: ${count(frame, 'hand')} hands, ${boots.map(kind => count(frame, kind)).join(' + ')} boots`] : [])
      expect(missing).toEqual([])
      const sliding = frames.slice(1).flatMap((frame, i) => boots.flatMap(kind =>
        planted(i) && planted(i + 1) && support(frames[i], frame, kind) > 2
          ? [`tick ${i + 1}: ${kind} support boot moves ${support(frames[i], frame, kind).toFixed(1)} px`] : []))
      expect(sliding).toEqual([])
      const jumps = frames.slice(1).flatMap((frame, i) => step(frames[i], frame) > 9
        ? [`tick ${i + 1}: ${step(frames[i], frame).toFixed(1)} px`] : [])
      expect(jumps).toEqual([])
      // Each tap, juggle, kick and scan ends in the stance it started from.
      expect(frames[loop]).toEqual(frames[0])
      expect(frames[loop * 2]).toEqual(frames[0])
    })
  }
}
