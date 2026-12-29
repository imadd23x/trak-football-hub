import { expect, test, type Page } from '@playwright/test'

// TRAK-1040 (Play It Right mascots 7/7): the gestures with props (drink, heat, no thanks, carry, bag), the paired ones
// (knock, shake, talk) and breathe and sleep, then every animation together. Vite serves the real drawing code, no
// account needed. The clock is stepped one tick at a time (24 a second, two a beat). A frame is read as parts: each
// hand (a solid patch of light skin) by its top and bottom rows; the bottle (its pale label beside its orange body);
// each boot (the pale sole touching the boot's colour on any side: green for the player, orange for the partner) with
// its size; and the highest row of hair on each half of the canvas, where there is any.
type Part = [kind: string, ...values: number[]]
const PATH = '/src/components/player/play-it-right/pixel-art.ts'
const ACTOR: Record<string, string> = { green: "the player's boot", orange: "the partner's boot", bottle: 'the bottle' }

async function open(page: Page, width: number, still = false) {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: `<canvas style="width:${width}px;height:94px"></canvas>`,
  }))
  await page.goto('/mascot-test')
  await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' })
}

async function parts(page: Page, move: string, ticks: number, width = 164, still = false): Promise<Part[][]> {
  await open(page, width, still)
  return page.evaluate(async ({ path, move, ticks }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const LIGHT = 0xffbb81, PALE = 0xcfe5d9, ORANGE = 0xff6923, HAIR = 0x202026, BOOTS = { green: 0x092d23, orange: ORANGE }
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
      const centre = (patch: number[][]) => [0, 1].map(k => round(patch.reduce((s, p) => s + p[k], 0) / patch.length))
      const touches = (x: number, y: number, c: number) => [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([i, j]) => colour(x + i, y + j) === c)
      const light = (x: number, y: number) => colour(x, y) === LIGHT
      const parts: Part[] = []
      // A hand is a solid disc: a face is far bigger, and a thigh, cheek or forearm never holds a 5 × 3 block. The
      // forearm joins the disc, so a hand is read by its rows: top and bottom.
      for (const patch of patches(light, 1)) {
        const solid = patch.some(([a, b]) => [0, 1, 2, 3, 4].every(i => [0, 1, 2].every(j => light(a + i, b + j))))
        if (!solid || patch.length >= 200) continue
        const ys = patch.map(p => p[1]), top = Math.min(...ys), bottom = Math.max(...ys)
        const middle = (y: number) => { const row = patch.filter(p => p[1] === y); return round(row.reduce((s, p) => s + p[0], 0) / row.length) }
        parts.push(['hand', middle(top), top, middle(bottom), bottom])
      }
      // The bottle's label is the same pale as a sole, but it holds a solid 3 × 3 block, upright or tipped to drink.
      const pale = (x: number, y: number) => colour(x, y) === PALE
      const label = new Set<number>()
      for (const patch of patches(pale, 1)) {
        if (!patch.some(([a, b]) => [0, 1, 2].every(i => [0, 1, 2].every(j => pale(a + i, b + j))))) continue
        if (!patch.some(([x, y]) => touches(x, y, ORANGE))) continue
        patch.forEach(([x, y]) => label.add(y * width + x))
        parts.push(['bottle', ...centre(patch)])
      }
      // A tipped boot breaks the sole line, so pieces 3 px apart are one boot.
      for (const [kind, boot] of Object.entries(BOOTS))
        for (const patch of patches((x, y) => pale(x, y) && !label.has(y * width + x) && touches(x, y, boot), 3))
          parts.push([kind, ...centre(patch), patch.length])
      for (const half of [0, 1]) {
        let row = height
        for (let y = 0; y < height && row === height; y++)
          for (let x = half * width / 2; x < (half + 1) * width / 2; x++) if (colour(x, y) === HAIR) { row = y; break }
        if (row < height) parts.push(['hair', half, row])
      }
      frames.push(parts.sort())
    }
    stop()
    return frames
  }, { path: PATH, move, ticks })
}

const of = (frame: Part[], kind: string) => frame.filter(p => p[0] === kind)
const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
const at = (p: Part) => [p[1], p[2]]
// Each step of `kinds` between two drawings over `limit`, when they hold as many of that kind (a part that hides
// or shows is a count, not a jump), as "tick, who, how far". A step onto a tick `skip` allows is not counted.
function jumps(frames: Part[][], kinds: string[], limit: number, skip = (tick: number) => false) {
  return frames.slice(1).flatMap((frame, i) => kinds.flatMap(kind => {
    const [before, after] = [of(frames[i], kind), of(frame, kind)]
    if (!before.length || before.length !== after.length || skip(i + 1)) return []
    return after.flatMap(p => {
      const step = Math.min(...before.map(q => distance(at(p), at(q))))
      return step > limit ? [`tick ${i + 1}, ${ACTOR[kind] ?? kind}: ${step.toFixed(1)} px`] : []
    })
  }))
}
// Ticks where `test` holds, as [first, last] runs.
const runs = (count: number, test: (tick: number) => boolean) => {
  const found: number[][] = []
  for (let tick = 0; tick < count; tick++) if (test(tick)) {
    if (found.length && found.at(-1)![1] === tick - 1) found.at(-1)![1] = tick; else found.push([tick, tick])
  }
  return found
}

for (const width of [164, 150]) {
  // Everything sits 7 px further left on the narrower canvas.
  const dx = Math.ceil((width - 164) / 2)

  test(`att19 at ${width} px: both hands hold the stack of cones, one on each side, in every frame`, async ({ page }) => {
    const frames = await parts(page, 'att19', 32, width)
    const loose = frames.flatMap((frame, i) => {
      const hands = of(frame, 'hand').map(p => p[3]).sort((a, b) => a - b)
      return hands.length !== 2 || hands[1] - hands[0] < 14 ? [`tick ${i}: hands at x ${JSON.stringify(hands)}`] : []
    })
    expect(loose).toEqual([])
    expect(frames[16]).toEqual(frames[0])
  })

  // The bottle drawn in the hand. Drink and heat hold it all loop and tip it to the mouth from beat 16 to beat 34:
  // those two are cues, where it turns at once. The bag's bottle goes in the bag after 16 beats.
  for (const [topic, loop, held, tips] of [['phy09', 112, 112, [32, 68]], ['phy15', 112, 112, [32, 68]], ['att11', 120, 32, []]] as const) {
    test(`${topic} at ${width} px: the bottle glides with the hand, no more than 5 px between drawings but where it tips`, async ({ page }) => {
      const frames = await parts(page, topic, loop + 2, width)
      const shown = frames.slice(0, loop).map(frame => of(frame, 'bottle').length)
      expect(shown).toEqual(Array.from({ length: loop }, (_, i) => +(i < held)))
      expect(jumps(frames, ['bottle'], 5, tick => (tips as readonly number[]).includes(tick % loop))).toEqual([])
    })
  }

  // Each hand glides through the gesture instead of snapping from pose to pose.
  for (const [topic, loop] of [['att13', 96], ['tac03', 144], ['phy10', 120]] as const) {
    test(`${topic} at ${width} px: no hand moves more than 6 px between drawings, and the next loop starts alike`, async ({ page }) => {
      const frames = await parts(page, topic, loop + 2, width)
      expect(jumps(frames, ['hand'], 6)).toEqual([])
      expect(frames[loop]).toEqual(frames[0])
    })
  }

  test(`att13 at ${width} px: the two hands meet once a loop and stay joined through the shake`, async ({ page }) => {
    const frames = await parts(page, 'att13', 96, width)
    // Joined hands are one patch in the middle, between the players: three hands in all.
    const joined = runs(96, tick => {
      const hands = of(frames[tick], 'hand')
      return hands.length === 3 && hands.some(p => Math.abs((p[1] + p[3]) / 2 - (82 + dx)) < 12)
    })
    expect(joined).toHaveLength(1)
    // They join before the shake starts (beat 13) and stay joined until it ends (beat 22).
    expect(joined[0][0]).toBeLessThanOrEqual(26)
    expect(joined[0][1]).toBeGreaterThanOrEqual(44)
  })
}

// Every animation: the player's parts at the end of one loop are the ones it started with, no boot jumps more than
// 9 px on the way or across the join, and with reduced motion it holds one drawing that shows a player.
// A loop is in ticks: the lowest common loop of everyone in the scene.
const LOOPS: Record<string, number> = {
  juggle: 56, taps: 16, dribble: 16, feint: 80, wallpass: 52, firsttouch: 116, turn: 120, shoot: 108, shield: 48,
  cross: 96, header: 80, jockey: 96, keeper: 72, scan: 108, throwin: 92, warmup: 112, toss: 96, balance: 80,
  plank: 128, pressup: 44, squat: 60, sprint: 104, runpair: 16, stretch: 90, sleep: 52, drink: 112, heat: 1008,
  nothanks: 120, rest: 64, hurt: 40, knock: 240, talk: 144, highfive: 96, breathe: 128, think: 144, helpup: 120,
  carry: 16, bag: 120, shake: 96, cheer: 36, receive: 116, press: 96, mini: 36,
}

test('the 43 animations are the ones LOOPS lists, and all 63 topics map to one of them', async ({ page }) => {
  await open(page, 164)
  const { moves, topics } = await page.evaluate(async path => {
    const { MOVES, TOPIC_MOVES } = await import(path)
    return { moves: [...MOVES] as string[], topics: TOPIC_MOVES as Record<string, string> }
  }, PATH)
  expect(moves.sort()).toEqual(Object.keys(LOOPS).sort())
  expect(Object.keys(topics)).toHaveLength(63)
  expect(Object.values(topics).filter(move => !moves.includes(move))).toEqual([])
  // Only the celebration and the small mascot have no topic of their own.
  expect(moves.filter(move => !Object.values(topics).includes(move)).sort()).toEqual(['cheer', 'mini'])
})

// The clock on the page: a hidden tab gets no frames, and a canvas scrolled out of view stops drawing. Either way the
// drawing carries on from the pose it stopped at, one half-beat at a time, instead of fast-forwarding.
test('after a five-second pause in frames, a drink carries on from the next drawing it would have shown', async ({ page }) => {
  await open(page, 164)
  const { steady, paused } = await page.evaluate(async path => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!, ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const look = () => ctx.getImageData(0, 0, cv.width, cv.height).data.join()
    const run = (gap: number) => {
      const stop = animate(cv, { move: 'phy09' }), shown: string[] = []
      for (let tick = 0; tick <= 24; tick++) { next!(1000 + tick * 1000 / 24 + (tick > 12 ? gap : 0)); shown.push(look()) }
      stop()
      return shown
    }
    return { steady: run(0), paused: run(5000) }
  }, PATH)
  expect(paused.map((shown, tick) => shown === steady[tick] ? 'same' : `tick ${tick} differs`)).toEqual(steady.map(() => 'same'))
})

test('a drink scrolled out of view stops drawing, and carries on from the same pose when it is back', async ({ page }) => {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: '<canvas style="width:164px;height:94px"></canvas><div style="height:4000px"></div>',
  }))
  await page.goto('/mascot-test')
  const { steady, before, away, back } = await page.evaluate(async path => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!, ctx = cv.getContext('2d')!
    let next: FrameRequestCallback | undefined
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const look = () => ctx.getImageData(0, 0, cv.width, cv.height).data.join()
    const settle = () => new Promise(resolve => setTimeout(resolve, 300))
    let time = 1000
    const tick = () => { const call = next; next = undefined; call?.(time += 1000 / 24); return look() }
    let stop = animate(cv, { move: 'phy09' })
    await settle()
    const steady = Array.from({ length: 16 }, tick)
    stop()
    stop = animate(cv, { move: 'phy09' })
    await settle()
    const before = Array.from({ length: 8 }, tick)
    scrollTo(0, 3000)
    await settle()
    const away = Array.from({ length: 8 }, tick)
    scrollTo(0, 0)
    await settle()
    const back = Array.from({ length: 8 }, tick)
    stop()
    return { steady, before, away, back }
  }, PATH)
  expect(before).toEqual(steady.slice(0, 8))
  // While away nothing is drawn: the canvas keeps the drawing it had when it went.
  expect(away.filter(shown => shown !== before[7])).toHaveLength(0)
  // Back in view it starts from that drawing and goes on as if it had never left.
  expect(back.map((shown, tick) => shown === steady[tick + 7] ? 'same' : `tick ${tick} back differs`)).toEqual(back.map(() => 'same'))
})

for (const [move, loop] of Object.entries(LOOPS)) {
  test(`${move}: a whole loop and its join, and its still`, async ({ page }) => {
    const frames = await parts(page, move, loop + 4)
    expect(jumps(frames, ['green', 'orange'], 9)).toEqual([])
    const restart = [0, 1, 2, 3, 4].filter(k => JSON.stringify(frames[loop + k]) !== JSON.stringify(frames[k]))
    expect(restart.map(k => `tick ${loop + k} differs from tick ${k}`)).toEqual([])
    const still = await parts(page, move, 12, 164, true)
    expect(still.filter(frame => JSON.stringify(frame) !== JSON.stringify(still[0])).length).toBe(0)
    expect(of(still[0], 'hair').length).toBeGreaterThan(0)
  })
}
