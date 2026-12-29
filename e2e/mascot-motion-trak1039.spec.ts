import { expect, test, type Page } from '@playwright/test'

// TRAK-1039 (Play It Right mascots 6/7): the press-up and the plank on the floor, and the seated poses (rest, hurt,
// think, help-up). Vite serves the real drawing code, no account needed. The clock is stepped one tick at a time (24 a
// second, two a beat). A frame is read as parts: each hand (a solid patch of light skin) by its top and bottom rows,
// each boot (the pale sole touching the boot's colour on any side, so a boot stood on its toe counts: green for one
// player, orange for the partner) with its size, and the highest row of hair on each half of the canvas.
type Part = [kind: string, ...values: number[]]
type Box = [name: string, part: 'skin' | 'sole', left: number, top: number, right: number, bottom: number]
const PATH = '/src/components/player/play-it-right/pixel-art.ts'

async function open(page: Page, width: number, still = false) {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: `<canvas style="width:${width}px;height:94px"></canvas>`,
  }))
  await page.goto('/mascot-test')
  await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' })
}

// How many skin or sole pixels each box holds, tick by tick (the draft's check, #1261).
async function boxes(page: Page, move: string, ticks: number, regions: Box[], width = 164) {
  await open(page, width)
  return page.evaluate(async ({ path, move, ticks, regions }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const colours = { skin: [0xffbb81, 0xf19358], sole: [0xcfe5d9] }
    const frames: Record<string, number>[] = []
    for (let tick = 0; tick <= ticks; tick++) {
      next!(1000 + tick * 1000 / 24)
      const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data
      const counts: Record<string, number> = {}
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
  }, { path: PATH, move, ticks, regions })
}

async function parts(page: Page, move: string, ticks: number, width: number): Promise<Part[][]> {
  await open(page, width)
  return page.evaluate(async ({ path, move, ticks }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const LIGHT = 0xffbb81, SOLE = 0xcfe5d9, HAIR = 0x202026, BOOTS = { green: 0x092d23, orange: 0xff6923 }
    const frames: Part[][] = []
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
      const round = (n: number) => Math.round(n * 10) / 10
      const light = (x: number, y: number) => colour(x, y) === LIGHT
      const parts: Part[] = []
      // A hand is a solid disc: a face is far bigger, and a thigh, cheek or forearm never holds a 5 × 3 block. The
      // forearm joins the disc, so a hand is read by its rows: a planted hand by the bottom one, a lifted hand by the top.
      for (const patch of patches(light, 1)) {
        const solid = patch.some(([a, b]) => [0, 1, 2, 3, 4].every(i => [0, 1, 2].every(j => light(a + i, b + j))))
        if (!solid || patch.length >= 200) continue
        const ys = patch.map(p => p[1]), top = Math.min(...ys), bottom = Math.max(...ys)
        const middle = (y: number) => { const row = patch.filter(p => p[1] === y); return round(row.reduce((s, p) => s + p[0], 0) / row.length) }
        parts.push(['hand', middle(top), top, middle(bottom), bottom])
      }
      // A tipped boot breaks the sole line, so pieces 3 px apart are one boot.
      for (const [kind, boot] of Object.entries(BOOTS))
        for (const patch of patches((x, y) => colour(x, y) === SOLE
          && [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([i, j]) => colour(x + i, y + j) === boot), 3))
          parts.push([kind, ...[0, 1].map(k => round(patch.reduce((s, p) => s + p[k], 0) / patch.length)), patch.length])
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
  }, { path: PATH, move, ticks })
}

const of = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind)
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
// Where each hand meets the ground, left to right.
const contacts = (frame: Part[]) => of(frame, 'hand').map(p => [p[3], p[4]]).sort((a, b) => a[0] - b[0])
const planted = (frame: Part[], spot: number[]) => contacts(frame).some(c => distance(c, spot) <= 1)
const boots = (frame: Part[], kind: string) => of(frame, kind).map(p => [p[1], p[2]])
const head = (frame: Part[], half: number) => of(frame, 'hair').find(p => p[1] === half)![2]
// Ticks where `test` holds, as [first, last] runs.
const runs = (count: number, test: (tick: number) => boolean) => {
  const found: number[][] = []
  for (let tick = 0; tick < count; tick++) if (test(tick)) {
    if (found.length && found.at(-1)![1] === tick - 1) found.at(-1)![1] = tick; else found.push([tick, tick])
  }
  return found
}

// The draft's press-up check (#1261), as it was: skin and sole stay in all four contact boxes for one whole press-up.
test('both hands stay planted and the boots remain separate throughout a press-up', async ({ page }) => {
  const frames = await boxes(page, 'att01', 44, [
    ['nearHand', 'skin', 91, 79, 101, 85], ['farHand', 'skin', 111, 77, 121, 83],
    ['farBoot', 'sole', 39, 69, 49, 82], ['nearBoot', 'sole', 50, 73, 60, 86],
  ])
  for (const frame of frames) for (const count of Object.values(frame)) expect(count).toBeGreaterThan(3)
  expect(frames.at(-1)).toEqual(frames[0])
})

for (const width of [164, 150]) {
  // Everything sits 7 px further left on the narrower canvas.
  const dx = Math.ceil((width - 164) / 2)

  test(`att01 at ${width} px: two hands and two toes, apart and in place, for all 44 samples of a press-up`, async ({ page }) => {
    const frames = await parts(page, 'att01', 44 * 2, width)
    const [hands, toes] = [contacts(frames[0]), boots(frames[0], 'green')]
    expect(hands).toHaveLength(2)
    expect(toes).toHaveLength(2)
    expect(distance(hands[0], hands[1])).toBeGreaterThan(8)
    expect(distance(toes[0], toes[1])).toBeGreaterThan(8)
    const moved = frames.flatMap((frame, i) => of(frame, 'hand').length !== 2 || hands.some(spot => !planted(frame, spot))
      || boots(frame, 'green').length !== 2 || toes.some(toe => !boots(frame, 'green').some(b => distance(b, toe) <= 1))
      ? [`tick ${i}: hands ${JSON.stringify(contacts(frame))}, toes ${JSON.stringify(boots(frame, 'green'))}`] : [])
    expect(moved).toEqual([])
    // The samples reach the bottom: the head goes down at least 10 px and comes back up.
    const rows = frames.slice(0, 44).map(frame => Math.min(head(frame, 0), head(frame, 1)))
    expect(Math.max(...rows) - Math.min(...rows)).toBeGreaterThanOrEqual(10)
    expect(frames[44]).toEqual(frames[0])
  })

  test(`phy03 at ${width} px: one hand at a time lifts to the opposite shoulder and returns; the other hand and the toes stay put`, async ({ page }) => {
    const loop = 128
    const frames = await parts(page, 'phy03', loop + 8, width)
    const [hands, toes] = [contacts(frames[0]), boots(frames[0], 'green')]
    expect(hands).toHaveLength(2)
    expect(toes).toHaveLength(2)
    const both = frames.flatMap((frame, i) => hands.every(spot => !planted(frame, spot)) ? [i] : [])
    expect(both).toEqual([])
    const slid = frames.flatMap((frame, i) => toes.some(toe => !boots(frame, 'green').some(b => distance(b, toe) <= 1)) ? [i] : [])
    expect(slid).toEqual([])
    // Each hand leaves its spot once a loop, and both are down again before the other goes.
    const [near, far] = hands.map(spot => runs(loop, tick => !planted(frames[tick], spot)))
    expect(near).toHaveLength(1)
    expect(far).toHaveLength(1)
    expect(far[0][0] - near[0][1]).toBeGreaterThan(1)
    // The top of the raised hand reaches the other arm's shoulder: the near (left) hand goes to the far shoulder, the
    // far hand to the near one. The shoulders sit at (104, 53) and (94, 57) on a 164-px canvas while a hand is up.
    for (const [[from, to], shoulder] of [[near[0], [104 + dx, 53]], [far[0], [94 + dx, 57]]] as [number[], number[]][]) {
      const reach = Math.min(...frames.slice(from, to + 1).map(frame => {
        const top = of(frame, 'hand').sort((a, b) => a[2] - b[2])[0]
        return distance([top[1], top[2]], shoulder)
      }))
      expect(reach).toBeLessThanOrEqual(4)
    }
    expect(frames[loop]).toEqual(frames[0])
  })

  // Seated players: each player's two boots stay readable, apart and big enough to see, in every frame. phy11's other
  // orange sole is the water bottle, so only the green player is read there.
  const SEATED: Record<string, { beats: number, players: string[] }> = {
    phy11: { beats: 32, players: ['green'] },
    phy13: { beats: 20, players: ['green', 'orange'] },
    att02: { beats: 72, players: ['green'] },
    att12: { beats: 60, players: ['green', 'orange'] },
  }
  for (const [topic, { beats, players }] of Object.entries(SEATED)) {
    test(`${topic} at ${width} px: both legs of every player stay readable, and the next loop starts alike`, async ({ page }) => {
      const loop = beats * 2
      const frames = await parts(page, topic, loop + 4, width)
      const hidden = frames.flatMap((frame, i) => players.flatMap(kind => {
        const found = of(frame, kind)
        return found.length !== 2 || found.some(p => p[3] < 4) || distance(boots(frame, kind)[0], boots(frame, kind)[1]) < 8
          ? [`tick ${i}: ${kind} boots ${JSON.stringify(found.map(p => p.slice(1)))}`] : []
      }))
      expect(hidden).toEqual([])
      expect(frames[loop]).toEqual(frames[0])
    })
  }

  test(`att02 at ${width} px: while writing, the hand is on the desk beside the paper`, async ({ page }) => {
    // The paper lies on the desk from x 88; the strip of desk left of it, above the desk's front edge (row 66).
    const frames = await boxes(page, 'att02', 80, [['desk', 'skin', 80 + dx, 61, 88 + dx, 66]], width)
    // Writing runs from beat 7 to beat 40.
    const away = frames.flatMap((frame, i) => i >= 14 && i < 80 && frame.desk < 8 ? [`tick ${i}: ${frame.desk} skin pixels`] : [])
    expect(away).toEqual([])
  })

  test(`att12 at ${width} px: the helping hands are joined when the seated player starts to rise`, async ({ page }) => {
    const frames = await parts(page, 'att12', 120, width)
    // The seated player is on the right half. The rise starts on the first tick that head goes up and keeps going, at
    // least 10 px within 12 ticks; a settle of a pixel or two after sitting down is not a rise.
    const rows = frames.map(frame => head(frame, 1))
    const rise = rows.findIndex((row, i) => i > 0 && row < rows[i - 1] && Math.min(...rows.slice(i, i + 13)) <= rows[i - 1] - 10)
    expect(rise).toBeGreaterThanOrEqual(8)
    // Four hands, two of them joined into one patch between the players, for the 8 ticks up to the rise.
    const apart = frames.slice(rise - 8, rise + 1).flatMap((frame, i) => {
      const hands = of(frame, 'hand')
      return hands.length !== 3 || !hands.some(p => Math.abs((p[1] + p[3]) / 2 - width / 2) < 12)
        ? [`tick ${rise - 8 + i}: ${hands.length} hands at ${JSON.stringify(hands.map(p => p.slice(1)))}`] : []
    })
    expect(apart).toEqual([])
  })
}
