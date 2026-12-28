import { expect, test, type Page } from '@playwright/test'

// TRAK-1035 (Play It Right mascots 2/7): runs, stops and turns. Vite serves the real drawing code, no account needed.
// The clock is stepped one tick at a time (24 a second). Each frame is read as parts: every hand (a solid patch of
// light skin) and every boot (the pale sole line under the boot's own colour: green for one player, orange for the
// partner). Parts are found wherever the players are, so a mirrored or moving player is checked like a still one.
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
      // A tipped boot or a ball rolling across it breaks the sole line, so pieces 3 px apart are one boot.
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

// Beats per loop (two ticks each), and how many players.
const TOPICS: Record<string, { move: string, beats: number, players: number }> = {
  tec03: { move: 'feint', beats: 40, players: 1 },
  tec05: { move: 'firsttouch', beats: 58, players: 1 },
  tec06: { move: 'turn', beats: 60, players: 1 },
  tec07: { move: 'receive', beats: 58, players: 1 }, // the first touch without its gate cones
  tec09: { move: 'shield', beats: 24, players: 2 },
  tec12: { move: 'jockey', beats: 48, players: 1 },
  tac04: { move: 'sprint', beats: 52, players: 1 },
  tac06: { move: 'runpair', beats: 48, players: 2 },
  tac07: { move: 'press', beats: 48, players: 2 },
}

for (const width of [164, 150]) {
  for (const [topic, { move, beats, players }] of Object.entries(TOPICS)) {
    test(`${topic} ${move} at ${width} px: hands and boots stay in view, nothing jumps, and the next loop starts alike`, async ({ page }) => {
      const loop = beats * 2
      const frames = await sample(page, topic, loop * 2, width)
      // In the shield the partner's hand rests on the shielding player's back, against that player's own hand.
      const hands = topic === 'tec09' ? 3 : players * 2
      // The first touch opens with a pass. The kick poses are TRAK-1036's, so here it is checked from the trap (beat
      // 21) through the turns and back into the next pass.
      const from = move === 'firsttouch' || move === 'receive' ? 42 : 0
      const checked = (i: number) => i % loop >= from || i % loop === 0
      const count = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind).length
      const missing = frames.flatMap((frame, i) => checked(i) &&
        (count(frame, 'hand') !== hands || count(frame, 'green') < 2 || (players === 2 && count(frame, 'orange') < 2))
          ? [`tick ${i}: ${count(frame, 'hand')} hands, ${count(frame, 'green')} + ${count(frame, 'orange')} boots`] : [])
      expect(missing).toEqual([])
      const jumps = frames.slice(1).flatMap((frame, i) => checked(i + 1) && step(frames[i], frame) > 9
        ? [`tick ${i + 1}: ${step(frames[i], frame).toFixed(1)} px`] : [])
      expect(jumps).toEqual([])
      // A restart lands on the same foot, with the same hands, as the first loop.
      expect(frames[loop]).toEqual(frames[0])
      expect(frames[loop * 2]).toEqual(frames[0])
    })
  }
}
