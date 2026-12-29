import { expect, test, type Page } from '@playwright/test'

// TRAK-1038 (Play It Right mascots 5/7): the warm-up, the celebration, the high five, the squat and the stretch. Vite
// serves the real drawing code, no account needed. The clock is stepped one tick at a time (24 a second). Each frame is
// read as parts: every hand (a solid patch of light skin), every boot (the pale sole line under the boot's own colour:
// green for one player, orange for the partner), and the highest row of hair on each half of the canvas.
type Part = [kind: string, x: number, y: number]

async function sample(page: Page, move: string, ticks: number, width: number): Promise<Part[][]> {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: `<canvas style="width:${width}px;height:94px"></canvas>`,
  }))
  await page.goto('/mascot-test')
  return page.evaluate(async ({ path, move, ticks }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const LIGHT = 0xffbb81, SOLE = 0xcfe5d9, HAIR = 0x202026, BOOTS = { green: 0x092d23, orange: 0xff6923 }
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
      for (const half of [0, 1]) {
        let row = height
        for (let y = 0; y < height && row === height; y++)
          for (let x = half * width / 2; x < (half + 1) * width / 2; x++) if (colour(x, y) === HAIR) { row = y; break }
        parts.push(['hair', half, row])
      }
      frames.push(parts.sort())
    }
    stop()
    return frames
  }, { path: '/src/components/player/play-it-right/pixel-art.ts', move, ticks })
}

const distance = (a: Part, b: Part) => Math.hypot(a[1] - b[1], a[2] - b[2])
const of = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind)
// The farthest any part of `kind` moves from one tick to the next.
const travel = (from: Part[], to: Part[], kind: string) => Math.max(0, ...of(to, kind).map(part =>
  of(from, kind).length ? Math.min(...of(from, kind).map(p => distance(p, part))) : 0))
// Ticks where `test` holds, as [first, last] runs.
const runs = (count: number, test: (tick: number) => boolean) => {
  const found: number[][] = []
  for (let tick = 0; tick < count; tick++) if (test(tick)) {
    if (found.length && found.at(-1)![1] === tick - 1) found.at(-1)![1] = tick; else found.push([tick, tick])
  }
  return found
}

// Beats per loop (two ticks each). Each player: boot colour and canvas half (null: a lone player in the middle).
// `jumps`: beats between one player's jumps; `planted`: both boots stay put throughout; `meet`: the high five.
const TOPICS: Record<string, { beats: number, players: [string, number | null][], jumps?: number, stagger?: number, planted?: boolean, meet?: boolean, ready?: number[] }> = {
  // Four high knees each side, then two jumps that each end in the ready stance after 12 beats.
  phy01: { beats: 56, players: [['green', null]], jumps: 12, ready: [64, 88] },
  phy04: { beats: 30, players: [['green', null]], planted: true },
  phy07: { beats: 45, players: [['green', null]], planted: true },
  att10: { beats: 48, players: [['green', 0], ['orange', 1]], meet: true },
  // The celebration after a lesson: each player jumps every 18 beats, the partner 9 beats behind.
  cheer: { beats: 18, players: [['green', 0], ['orange', 1]], jumps: 18, stagger: 9 },
}

for (const width of [164, 150]) {
  for (const [move, { beats, players, jumps, stagger, planted, meet, ready }] of Object.entries(TOPICS)) {
    test(`${move} at ${width} px: every hand and boot in view, hair inside the canvas, and the next loop starts alike`, async ({ page }) => {
      const loop = beats * 2
      const frames = await sample(page, move, loop * 2 + 12, width)
      const middle = (p: Part) => Math.abs(p[1] - width / 2) < 12
      // Two players' hands that touch read as one patch in the middle: the high five, or the celebration's raised hands.
      const missing = frames.flatMap((frame, i) => {
        const hands = of(frame, 'hand').length, joined = players.length === 2 && hands === 3 && of(frame, 'hand').some(middle)
        return hands !== players.length * 2 && !joined || players.some(([kind]) => of(frame, kind).length !== 2)
          || of(frame, 'hair').some(p => p[2] < 2)
          ? [`tick ${i}: ${hands} hands, ${players.map(([kind]) => of(frame, kind).length).join(' + ')} boots, hair from row ${Math.min(...of(frame, 'hair').map(p => p[2]))}`] : []
      })
      expect(missing).toEqual([])
      const jumping = frames.slice(1).flatMap((frame, i) => players.flatMap(([kind]) =>
        travel(frames[i], frame, kind) > 9 ? [`tick ${i + 1}: a ${kind} boot jumps ${travel(frames[i], frame, kind).toFixed(1)} px`] : []))
      expect(jumping).toEqual([])
      if (planted) {
        const sliding = frames.slice(1).flatMap((frame, i) => travel(frames[i], frame, 'green') > 2
          ? [`tick ${i + 1}: a boot moves ${travel(frames[i], frame, 'green').toFixed(1)} px`] : [])
        expect(sliding).toEqual([])
      }
      if (jumps) {
        for (const [index, [kind, half]] of players.entries()) {
          const ground = Math.max(...frames.flatMap(frame => of(frame, kind).map(p => p[2])))
          const hands = (tick: number) => of(frames[tick], 'hand').filter(p => half === null || (half ? p[1] >= width / 2 : p[1] < width / 2))
          const handsY = (tick: number) => hands(tick).reduce((s, p) => s + p[2], 0) / hands(tick).length
          const head = (tick: number) => Math.min(...of(frames[tick], 'hair').filter(p => half === null || p[1] === half).map(p => p[2]))
          // In the air: both boots at least 2 px off the ground.
          const flying = (boot: string) => runs(frames.length, tick => of(frames[tick], boot).every(p => p[2] <= ground - 2))
            .filter(([, last]) => last < frames.length - 6)
          const flights = flying(kind)
          expect(flights.length).toBeGreaterThanOrEqual(2)
          expect(flights[1][0] - flights[0][0]).toBe(jumps * 2)
          if (stagger && index === 1) expect(flights[0][0] - flying(players[0][0])[0][0]).toBe(stagger * 2)
          for (const [takeoff, last] of flights) {
            // The arms rise with the takeoff: the hands are at least 10 px higher than at the bottom of the crouch.
            const crouch = Math.max(...[1, 2, 3, 4, 5, 6].map(k => handsY(Math.max(0, takeoff - k))))
            expect(crouch - handsY(takeoff), `${kind} jump at tick ${takeoff}: arms`).toBeGreaterThanOrEqual(10)
            // The feet land first, then the knees absorb it: the head keeps dropping after the boots are down.
            const land = last + 1
            expect(of(frames[land], kind).every(p => p[2] >= ground - 1), `${kind} jump at tick ${takeoff}: landing`).toBe(true)
            expect(Math.max(...[1, 2, 3, 4].map(k => head(land + k))), `${kind} jump at tick ${takeoff}: knees`).toBeGreaterThan(head(land))
          }
        }
      }
      if (meet) {
        // The hands meet once a loop, for at least 4 beats, within a drawing of the sparks at beat 12 (tick 24).
        const contact = runs(frames.length, tick => of(frames[tick], 'hand').length === 3 && of(frames[tick], 'hand').some(middle))
        expect(contact).toHaveLength(2)
        for (const [first] of contact) expect([24, 25]).toContain(first % loop)
        for (const [first, last] of contact) expect(last - first + 1).toBeGreaterThanOrEqual(8)
      }
      if (ready) expect(frames[ready[1]]).toEqual(frames[ready[0]])
      // The move ends in the stance it started from. Confetti isn't a part, so the celebration compares too.
      expect(frames[loop]).toEqual(frames[0])
      expect(frames[loop * 2]).toEqual(frames[0])
    })
  }
}
