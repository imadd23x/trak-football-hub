/* TRAK-1013 (Play It Right, new look 2/15, index TRAK-1011): Tarek's pixel players, drawn on a canvas, with the motion
   from the mockup signed off on 25 Dec. The drawing is Tarek's as it is: the colours, the pixel tools, the ball, the two
   heads, the cone and the ball-to-goal bar. The mockup adds how they move, below "Motion": a few held poses instead of
   waves, feet that stay on the ground, a wind-up before each action and a settle after it, a head that follows the body
   one frame later. Every colour here is the drawing's own and the same in every theme (hard-coded-colours.test.ts).

   This file loads only when a page shows the art (PixelArt.tsx). One clock drives every canvas on the page, and a canvas
   that is off screen or hidden stops drawing. With reduced motion a move holds the frame that says what it is.

   TRAK-1034 (mascots 1/7, TRAK-1033): every move shares one set of joints, and a timed sampler draws twice a beat. The
   dribble and the mascot use it now; the other moves keep their old cues (`seq`, `play`) until their own step. */

type Ctx = CanvasRenderingContext2D

/** Drawing in whole pixels. Everything the players are made of. */
interface Pixels {
  c: Ctx
  /** 0 or .5 between beats, for timed moves. Scenery uses whole beats. */
  phase: number
  box(colour: string, x: number, y: number, w?: number, h?: number): void
  /** A filled ellipse, rx either side of x and ry above and below y. */
  disc(colour: string, x: number, y: number, rx: number, ry?: number): void
  /** A line through the points, `thick` pixels either side of it. */
  stroke(colour: string, thick: number, ...xy: number[]): void
  poly(colour: string, ...xy: number[]): void
  /** Draws at x, y, mirrored when `flip`. */
  local(x: number, y: number, flip: unknown, draw: () => void): void
}

// Tarek's colours.
const INK = '#0b1518', CREAM = '#fffdf2', PALE = '#cfe5d9', ORANGE = '#ff6923', ORANGE_DARK = '#cd4417'
const GREEN = '#0d4834', GREEN_DARK = '#092d23', YELLOW = '#ffdf63', MINT = '#93d1a5'
const SKIN_LIGHT = '#ffbb81', SKIN = '#f19358', SKIN_SHADE = '#cc693f', BROWN = '#99502e', HAIR = '#202026', HAIR_LIGHT = '#383941'
/** The sky behind every move. */
const SKY = '#d4e9de'
const R0 = Math.round

function pixels(c: Ctx, phase = 0): Pixels {
  const box = (colour: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = colour; c.fillRect(R0(x), R0(y), R0(w), R0(h)) }
  const disc = (colour: string, x: number, y: number, rx: number, ry = rx) => {
    for (let row = -ry; row <= ry; row++) {
      const half = Math.floor(Math.sqrt(1 - row * row / (ry + .32) ** 2) * (rx + .32))
      box(colour, x - half, y + row, half * 2 + 1)
    }
  }
  const stroke = (colour: string, thick: number, ...xy: number[]) => {
    for (let k = 2; k < xy.length; k += 2) {
      const x0 = xy[k - 2], y0 = xy[k - 1], dx = xy[k] - x0, dy = xy[k + 1] - y0
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))))
      for (let i = 0; i <= steps; i++) box(colour, x0 + i / steps * dx - thick, y0 + i / steps * dy - thick, 2 * thick + 1, 2 * thick + 1)
    }
  }
  // Row by row: where each row crosses the edges, filled in pairs.
  const poly = (colour: string, ...xy: number[]) => {
    let top = Infinity, bottom = -Infinity
    for (let k = 1; k < xy.length; k += 2) { top = Math.min(top, xy[k]); bottom = Math.max(bottom, xy[k]) }
    for (let y = Math.floor(top); y < bottom; y++) {
      const cuts: number[] = []
      for (let k = 0; k < xy.length; k += 2) {
        const next = (k + 2) % xy.length, ya = xy[k + 1], yb = xy[next + 1]
        if ((ya <= y + .5) !== (yb <= y + .5)) cuts.push(xy[k] + (y + .5 - ya) / (yb - ya) * (xy[next] - xy[k]))
      }
      cuts.sort((a, b) => a - b)
      for (let k = 0; k < cuts.length; k += 2) box(colour, Math.round(cuts[k]), y, Math.round(cuts[k + 1]) - Math.round(cuts[k]))
    }
  }
  const local = (x: number, y: number, flip: unknown, draw: () => void) => {
    c.save(); c.translate(R0(x), R0(y))
    if (flip) { c.scale(-1, 1); c.translate(-1, 0) }
    draw(); c.restore()
  }
  return { c, phase, box, disc, stroke, poly, local }
}

/** The ball, r wide, its patches turned by `turn`. */
function drawBall(e: Pixels, x: number, y: number, r = 7, turn = 0) {
  const { disc, stroke } = e
  disc(INK, x, y, r); disc(PALE, x, y, r - 1); disc(CREAM, x, y - 1, r - 2)
  const patch = R0(r * .3)
  disc(INK, x, y, patch)
  for (let k = 0; k < 5; k++) {
    const a = turn + k * Math.PI * 2 / 5, cos = Math.cos(a), sin = Math.sin(a)
    stroke(INK, 0, x + cos * patch, y + sin * patch, x + cos * (r - 2), y + sin * (r - 2))
    disc(INK, x + cos * (r - 1), y + sin * (r - 1), Math.max(1, patch - 1))
  }
}

/** A head at 0, 0: the player's, or with `friend` the other player's. mouth: 0 worried, 1 a smile, 2 open. */
function drawHead(e: Pixels, friend = false, blink = 0, mouth = 1, look = 0) {
  const { disc, box, poly, stroke } = e
  // Face and ears.
  poly(INK, -15, -5, -11, -13, 7, -14, 14, -9, 16, -4, 16, 6, 12, 12, 6, 16, -4, 16, -12, 12, -15, 7)
  box(INK, -17, 0, 5, 8); box(INK, -16, 7, 6, 2); box(SKIN, -16, 2, 5, 5); box(SKIN_SHADE, -15, 4, 2, 2)
  poly(SKIN, -13, -3, -8, -11, 7, -12, 13, -7, 14, 5, 11, 10, 6, 14, -3, 14, -10, 11, -13, 6)
  poly(SKIN_LIGHT, -12, -4, 2, -11, 12, -7, 14, -3, 14, 5, 11, 10, 6, 14, -1, 14, -8, 10, -11, 6)
  // Hair.
  if (friend) {
    poly(INK, -15, 4, -17, -4, -16, -10, -13, -14, -9, -16, -5, -16, 0, -14, 4, -17, 9, -17, 14, -14, 16, -10, 16, -4, 13, -2, 10, -6, 3, -8, -4, -8, -9, -6, -11, 1)
    poly(HAIR, -14, -2, -15, -6, -12, -12, -8, -14, -4, -14, 0, -11, 6, -15, 10, -14, 14, -10, 15, -5, 10, -8, 3, -10, -7, -9, -12, -5)
    stroke(HAIR_LIGHT, 0, -13, -8, -9, -12, -5, -12, -2, -10); stroke(HAIR_LIGHT, 0, 2, -11, 6, -13, 10, -12, 13, -9)
    stroke(INK, 0, -8, -9, -7, -6, -6, -5, -4, -5, -3, -6); box(HAIR, -8, -9, 2, 3)
    stroke(INK, 0, 8, -9, 7, -6, 5, -5, 3, -5, 2, -6); box(HAIR, 7, -9, 2, 3); box(HAIR, -14, -4, 3, 4)
    disc(INK, -15, 8, 3); disc(CREAM, -15, 8, 2); disc(INK, -15, 8, 1); box(SKIN_LIGHT, -14, 5, 1, 2)
  } else {
    poly(INK, -15, 3, -16, -7, -14, -11, -10, -14, -4, -16, 7, -16, 13, -13, 15, -9, 15, -4, 13, -2, 11, -7, 5, -6, 3, -5, -2, -7, -8, -6, -11, -3, -12, 2)
    poly(HAIR, -14, -3, -14, -8, -9, -13, -3, -14, 7, -14, 11, -12, 13, -8, 9, -10, 3, -8, -4, -9, -10, -7)
    stroke(HAIR_LIGHT, 0, -12, -8, -8, -11, -2, -13, 5, -13); stroke(HAIR_LIGHT, 0, -9, -8, -4, -10, 1, -10)
  }
  // Brows and eyes: shut on a blink or a big smile, else looking `look` (1 to the front).
  for (const [x, y] of [[-5, 2], [8, 1]]) {
    if (!friend) stroke(INK, 0, x - 3, y - 5, x + 2, y - 6, x + 3, y - 5)
    box(INK, x - 2, y - (friend ? 4 : 5), 5, 1)
    if (friend) box(INK, x - 3, y - 4, 2, 1)
    if (blink || mouth === 2) { stroke(INK, 0, x - 3, y + 1, x - 1, y - 1, x + 1, y - 1, x + 3, y + 1); box(INK, x - 2, y, 4) }
    else {
      box(INK, x - 3, y - 1, 8, 5); box(INK, x - 2, y - 2, 6, 1); box(CREAM, x - 3, y, 7, 4)
      const eye = x + (look > 0 ? 1 : 0)
      box('#703e24', eye - 1, y - 1, 4, 5); box(INK, eye - 1, y - 1, 4, 4); box(CREAM, eye, y - 1, 1, 2); box(CREAM, eye + 1, y - 1)
    }
  }
  // Cheeks and nose, then the mouth.
  box(SKIN, -9, 6, 4, 1); box(SKIN, 9, 5, 3, 1); box(SKIN_SHADE, 2, 5, 2); box(SKIN, 3, 4)
  if (friend) {
    poly(INK, -6, 9, -3, 7, 1, 6, 3, 7, 5, 6, 9, 7, 11, 9, 5, 8, 2, 9, -1, 8); stroke(INK, 0, -4, 9, 7, 9)
    poly(BROWN, -3, 9, 9, 9, 6, 12, 1, 12); box(CREAM, -2, 9, 9, 1); box(CREAM, 1, 10, 5)
    poly(INK, -4, 12, -1, 13, 2, 12, 4, 13, 9, 12, 8, 16, 5, 18, -1, 18, -4, 16); box(HAIR_LIGHT, 0, 14, 5); box(SKIN, -2, 18, 7)
  } else if (mouth === 2) { poly(BROWN, -5, 8, 10, 8, 6, 12, -1, 12); box(CREAM, -3, 8, 11); box('#f4826a', 1, 11, 4) }
  else if (mouth) { stroke(BROWN, 0, -4, 8, -2, 10, 5, 10, 9, 8); box(BROWN, -2, 9, 8) }
  else stroke(BROWN, 0, -3, 10, 0, 8, 4, 8, 7, 10)
}

/** A training cone standing on x, y. */
function drawCone(e: Pixels, x: number, y: number) {
  const { box, poly } = e
  box(INK, x - 6, y - 1, 13, 3)
  poly(INK, x - 5, y, x - 2, y - 11, x + 2, y - 11, x + 5, y); poly(ORANGE, x - 4, y, x - 1, y - 10, x + 1, y - 10, x + 4, y)
  box(CREAM, x - 2, y - 6, 5, 2); box(ORANGE, x - 5, y, 11)
}

/** The ball bar: a strip of pitch `width` wide and 28 high, a mark for each of `of`, and the ball rolling from mark
 *  `from` to mark `at`, into the goal when at is of. `time` runs from 0; 2 or more is settled. */
function drawBallBar(e: Pixels, width: number, at: number, of: number, from: number, time: number) {
  const { box, stroke, disc } = e
  const goalLine = width - 19, start = 12, end = width - 15, step = (end - start) / of
  const rolled = Math.min(1, Math.max(0, (time - .15) / .85)), moved = at - from
  const where = from + moved * (1 - (1 - rolled) ** 2), full = at === of, scoring = full && moved > 0, scored = full && rolled >= .94
  const ballX = Math.round(start + where * step), shake = scored && time < 1.28 ? Math.round(Math.sin((time - .94) * 9) * 3) : 0
  // Grass, its stripes, the touchlines, the halfway line and the centre circle.
  box('#206343', 0, 0, width, 28)
  for (let x = 0; x < width; x += 24) box('#28704e', x, 0, 12, 28)
  box('#175237', 0, 22, width, 6); box('#6bac7c', 0, 3, width, 1); box('#6bac7c', 0, 23, width, 1); box('#74a883', Math.floor(width / 2), 4, 1, 19)
  for (let k = 0; k < 12; k++) {
    const dx = Math.round(Math.sqrt(121 - k * k)), mid = Math.floor(width / 2)
    box('#74a883', mid - dx, 13 - k / 1.3, 1); box('#74a883', mid + dx, 13 - k / 1.3, 1); box('#74a883', mid - dx, 13 + k / 1.3, 1); box('#74a883', mid + dx, 13 + k / 1.3, 1)
  }
  // The track, filled behind the ball, and the corner flag.
  box(INK, start - 3, 13, goalLine - start + 4, 4); box('#a1ccac', start, 14, goalLine - start, 2); box(ORANGE, start, 14, ballX - start, 3); box(YELLOW, start, 14, ballX - start)
  box(CREAM, 3, 4, 1, 16); box(ORANGE, 4, 4, 6, 5); box(YELLOW, 4, 4, 3, 3)
  // A mark for each round, at most ten, lit once passed.
  for (let k = 1; k < of; k += Math.max(1, Math.ceil(of / 10))) {
    const x = start + step * k
    if (x < goalLine - 2) { box(INK, x - 1, 12, 4, 7); box(k <= at ? YELLOW : CREAM, x, 13, 2, 5) }
  }
  // The goal, its net shaking when the ball goes in.
  box(INK, goalLine - 1, 20, 18, 2)
  const back = width - 6 + shake
  for (let k = 1; k <= 4; k++) { const y = 3 + 4 * k; stroke('#d1ecdb', 0, goalLine, y, back + (k - 1), y) }
  for (let k = 0; k < 4; k++) { const x = goalLine + k * (back - goalLine) / 4; stroke('#d1ecdb', 0, x, 4, x + 4, 20) }
  stroke(CREAM, 1, goalLine, 20, goalLine, 4, back - 2, 4); stroke(CREAM, 0, back - 2, 4, back + 3, 20)
  // The ball hops between marks and lifts into the goal, then confetti.
  const hop = scoring ? 5 * Math.sin(Math.PI * rolled) : 2 * Math.abs(Math.sin(2 * Math.PI * rolled))
  disc('#123a2c', ballX, 20, 6, 1)
  drawBall(e, ballX, 14 - Math.round(hop), 6, where * 3.6)
  if (scored && time < 1.78) for (let k = 0; k < 14; k++) {
    const u = (time - .92) * 1.15, x = goalLine + 6 + Math.cos(k * 4.6) * u * 26, y = 13 - (8 + k % 5 * 7) * u + 25 * u * u
    box([YELLOW, CREAM, ORANGE][k % 3], x, y, 2, 2)
  }
}

/** A pose. Feet: x, height (minus is up), tip. Hands are measured from the chest. b moves hips and chest. */
type Pose = {
  x: number; y: number; b: number[]; lean: number; h: number[]; L: number[]; R: number[]; l: number[]; r: number[]
  kL: number; kR: number
  blink?: number; mouth?: number; look?: number; turn?: number; top?: number
  hold?: number[]
  over?: (e: Pixels, cx: number, by: number) => void
  /** Old inputs the shared joints no longer read. Each move drops them in its own step; TRAK-1040 removes them. */
  eL?: number; eR?: number; long?: number; fl?: number; fr?: number; has?: number
}
/** [pose, frames, how it is reached] */
type Key = [Pose, number, string?]
type TimedKey = [Pose, number, (keyof typeof transitions)?]
type Seq = (f: number) => Pose
type ManOptions = { alt?: boolean; flip?: boolean; was?: Pose; f?: number; ghost?: unknown }
type RunOptions = Partial<Pose> & { amp?: number; lift?: number }
type Move = (e: Pixels, f: number, option?: boolean) => void

/* ---------- Motion ---------- */
const FPS = 12, SHADE = "#234b3d", lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/* Two bones from a to b that bend on side `dir`; b is pulled in when it is too far to reach. */
function ik(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, dir: number) {
  let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || .01;
  const max = l1 + l2 - .01;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return [ax + dx / d * a + dy / d * h * dir, ay + dy / d * a - dx / d * h * dir, ax + dx, ay + dy];
}
/** A boot turns about the ankle: tip > 0 lifts the toes, tip < 0 the heel. Turning, not shearing, keeps the sole its
 *  length on a back swing. `vertical` stands it on its toe, for the floor poses. */
function boot(e: Pixels, x: number, y: number, tip: number, alt: boolean, vertical = false) {
  const sin = vertical ? -1 : Math.sin(tip / 10), cos = vertical ? 0 : Math.cos(tip / 10)
  const at = (u: number, v: number): [number, number] => [R0(x + u * cos + v * sin), R0(y + v * cos - u * sin)]
  const shape = (colour: string, ...points: number[][]) => e.poly(colour, ...points.flat())
  shape(INK, at(-4, -3), at(3, -3), at(6, -1), at(8, 0), at(8, 4), at(-4, 4))
  shape(alt ? ORANGE : GREEN_DARK, at(-2, -2), at(2, -2), at(6, 1), at(6, 2), at(-2, 2))
  e.stroke(PALE, 0, ...at(-2, 2), ...at(6, 2))
  e.stroke(CREAM, 0, ...at(2, -1), ...at(1, 0))
  e.box(CREAM, ...at(4, 0))
}

/** Hip to knee now, behind the shirt. Returns the knee to boot, drawn after the shirt so a raised knee keeps its sock. */
function leg(e: Pixels, hx: number, hy: number, [fx, fy, tip = 0]: number[], bend: number, alt: boolean) {
  // A tipped toe or heel is still the contact point: solve the joint for it, so sock, ankle and boot share one end.
  const sole = 4 * Math.cos(tip / 10) + (tip < 0 ? -8 : 4) * Math.sin(tip / 10)
  const [kx, ky, ax, ay] = ik(hx, hy, fx, fy - sole, 10, 10, bend)
  e.stroke(INK, 4, hx, hy, kx, ky, ax, ay)
  e.stroke(SKIN, 2, hx, hy, kx, ky)
  e.stroke(SKIN_LIGHT, 1, hx + 1, hy, kx + 1, ky)
  return () => {
    e.stroke(INK, 3, kx, ky, ax, ay)
    e.stroke(CREAM, 2, kx, ky, ax, ay)
    const dx = (ay - ky) / 5, dy = (kx - ax) / 5
    for (const f of [.12, .4]) {
      const x = lerp(kx, ax, f), y = lerp(ky, ay, f)
      e.stroke(alt ? ORANGE : GREEN_DARK, 0, x - dx, y - dy, x + dx, y + dy)
    }
    boot(e, ax, ay, tip, alt)
  }
}

/** Shoulder to elbow now, behind the shirt; returns the forearm and hand, drawn in front. The elbow always points out
 *  from its own shoulder, so it never flips sides as the hand passes above or below it. */
function arm(e: Pixels, cx: number, by: number, side: number, [u, v]: number[]) {
  // Overhead, the shoulders rise beside the head and the elbows frame the face.
  const overhead = Math.min(1, Math.max(0, (-v - 47) / 19))
  const sx = cx + side * (11 + 3 * overhead), sy = by - 35 - 7 * overhead
  const length = 9 + 4 * overhead
  const [, , x, y] = ik(sx, sy, cx + u, by + v, length, length, side)
  const reach = (x - sx) * side, lift = sy - y
  const outward = Math.min(9, Math.max(3, reach * .5 + 2 + lift * .25))
  const guideX = sx + side * outward
  const guideY = sy + Math.min(9, Math.sqrt(81 - outward * outward), 8 - lift * .68)
  // The preferred elbow, pulled in to where both bones still reach it.
  const mx = (sx + x) / 2, my = (sy + y) / 2
  const radius = Math.sqrt(Math.max(0, length * length - (reach * reach + lift * lift) / 4))
  const bend = Math.min(1, radius / (Math.hypot(guideX - mx, guideY - my) || 1))
  const ex = lerp(lerp(mx, guideX, bend), cx + side * 18, overhead), ey = lerp(my, guideY, bend)
  e.stroke(INK, 3, sx, sy, ex, ey)
  e.stroke(SKIN, 2, sx, sy, ex, ey)
  e.stroke(SKIN_LIGHT, 1, sx, sy, ex, ey)
  return () => {
    e.stroke(INK, 3, ex, ey, x, y)
    e.disc(INK, x, y, 4)
    e.stroke(SKIN, 2, lerp(sx, ex, .65), lerp(sy, ey, .65), ex, ey, x, y)
    e.stroke(SKIN_LIGHT, 1, lerp(sx, ex, .65), lerp(sy, ey, .65), ex, ey - 1, x, y - 1)
    e.disc(SKIN_LIGHT, x, y, 3)
    e.box(SKIN, x - 1, y + 2, 3)
  }
}
/* Shirt and shorts, drawn once and then sheared row by row, so a lean stays crisp. */
let spareCanvas: Pixels | undefined;
const spare = () => { if (!spareCanvas) { const cv = document.createElement("canvas"); cv.width = 64; cv.height = 40; spareCanvas = pixels(cv.getContext("2d")!); } return spareCanvas; };
function torso(e: Pixels, x: number, y: number, lean: number, alt: boolean, flip: boolean) {
  const oe = spare(), off = oe.c.canvas;
  const C = alt ? GREEN : ORANGE, P = alt ? ORANGE : GREEN_DARK, S = alt ? GREEN_DARK : ORANGE_DARK;
  oe.c.clearRect(0, 0, 64, 40);
  oe.local(32, 46, false, () => {
    const u = oe.poly, h = oe.stroke, f = oe.box;
    u(INK, -10, -28, 10, -28, 14, -21, 9, -14, 1, -16, -1, -15, -11, -15, -12, -19); u(GREEN_DARK, -8, -26, 8, -26, 11, -21, 8, -16, 1, -19, -2, -17, -9, -17);
    h(CREAM, 0, -8, -22, -8, -18, -5, -18); h(CREAM, 0, 8, -22, 10, -20, 8, -18);
    u(INK, -15, -37, -10, -42, 0, -45, 10, -42, 15, -37, 11, -31, 10, -31, 10, -24, -10, -24, -10, -31, -12, -31);
    u(C, -13, -37, -9, -40, -4, -42, 6, -42, 12, -38, 10, -33, 8, -34, 8, -26, -8, -26, -8, -34, -11, -33);
    f(S, -8, -34, 2, 8); f(S, -7, -27, 15, 1); h(P, 0, -13, -36, -10, -33); h(P, 0, 10, -34, 13, -37); h(P, 1, -4, -41, -2, -39, 2, -39, 5, -41);
    f(SKIN_LIGHT, -2, -42, 6, 3); f(SKIN, -1, -40, 4);
    oe.local(0, 0, flip, () => { f(CREAM, -3, -36, 8, 2); h(CREAM, 0, 4, -34, 0, -28); h(CREAM, 0, 3, -34, -1, -28); });
  });
  for (let r = 0; r < 34; r++) e.c.drawImage(off, 0, r, 64, 1, R0(x) - 32 + R0(lean * Math.max(0, 26 - r) / 24), R0(y) - 46 + r, 64, 1);
}

/* A pose. Feet: x, height (minus is up), tip. Hands are measured from the chest. b moves hips and chest: down bends the knees. */
const STAND: Pose = {
  x: 0, y: 0, b: [0, 0], lean: 0, h: [0, 0],
  L: [-7, 0, 0], R: [8, 0, 0], kL: -.55, kR: .55,
  l: [-15, -21], r: [16, -22],
}
const P = (o: Partial<Pose>, from: Pose = STAND): Pose => ({ ...from, ...o });

const wrist = (p: Pose, side: number) => p.hold ? [p.hold[0] + side * 7, p.hold[1] + 1] : side < 0 ? p.l : p.r

/** Grip and release follow the same wrist paths as a free swing. The ball, the face and the flags change on the cue. */
function mix(a: Pose, b: Pose, u: number): Pose {
  const pair = (p: number[], q: number[]) => q.map((v, i) => lerp(p[i] ?? 0, v, u))
  return {
    ...b, x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), lean: lerp(a.lean, b.lean, u),
    b: pair(a.b, b.b), h: pair(a.h, b.h), L: pair(a.L, b.L), R: pair(a.R, b.R),
    kL: lerp(a.kL, b.kL, u), kR: lerp(a.kR, b.kR, u),
    l: pair(wrist(a, -1), wrist(b, -1)), r: pair(wrist(a, 1), wrist(b, 1)),
    hold: a.hold && b.hold ? pair(a.hold, b.hold) : b.hold,
  }
}

/* Old cues, on whole beats: past the pose and back for a snap, slowly for a stretch. Each move leaves them for `timed`
   in its own step (TRAK-1035–1040), so a move keeps its timing until then. */
const EASE: Record<string, number[]> = { back: [.6, 1.16, 1], soft: [.22, .55, .84, 1], hit: [1], quick: [.6, 1], fall: [.3, 1.1, 1] };
/* keys: [pose, frames, how]. */
function seq(...keys: Key[]): Seq {
  const total = keys.reduce((n, k) => n + k[1], 0);
  const at = (f: number) => { f = ((f % total) + total) % total; let i = 0; while (f >= keys[i][1]) f -= keys[i++][1]; const e = EASE[keys[i][2] || "back"]; return mix(keys[(i || keys.length) - 1][0], keys[i][0], e[Math.min(f, e.length - 1)]); };
  return Object.assign(at, { total });
}

/** Timed cues: each takes a fixed number of 12 Hz beats, sampled half a beat apart, and always reaches its pose. A loop
 *  starts from its last pose, so pausing or resuming lands on the same joints. */
const transitions = { hit: 1, quick: 2, back: 4, fall: 3, soft: 7 }
function timed(...keys: TimedKey[]) {
  const total = keys.reduce((n, k) => n + k[1], 0)
  return (frame: number) => {
    let f = ((frame % total) + total) % total, i = 0
    while (f >= keys[i][1]) f -= keys[i++][1]
    const [pose, duration, how = 'back'] = keys[i]
    const t = Math.min(1, (f + .5) / Math.min(duration, transitions[how]))
    const u = how === 'fall' ? t * t : how === 'quick' ? t * (2 - t) : t * t * (3 - 2 * t)
    return mix(keys[(i || keys.length) - 1][0], pose, u)
  }
}

/* One player at x, standing on y. `was` is the pose a moment ago: the head follows it. */
function man(e: Pixels, x: number, y: number, p: Pose, { alt = false, flip = alt, was = p, f = 0, ghost }: ManOptions = {}) {
  const lift = -R0(p.y), [bx, by] = p.b, lx = p.lean
  if (!ghost) e.disc(SHADE, x + (flip ? -p.x : p.x), y, Math.max(10, 19 - lift * .5), 3)
  e.local(x + (flip ? -p.x : p.x), y + p.y, flip, () => {
    const hip = -22 + by, cx = bx + lx
    const leftSock = leg(e, bx - 5, hip, p.L, p.kL, alt)
    const rightSock = leg(e, bx + 5, hip, p.R, p.kR, alt)
    const left = arm(e, cx, by, -1, wrist(p, -1)), right = arm(e, cx, by, 1, wrist(p, 1))
    torso(e, bx, by, lx, alt, flip)
    leftSock()
    rightSock()
    const raised = p.hold ? p.hold[1] < -39 : p.l[1] < -51
    if (!raised) left()
    if (!raised && !p.top) right()
    const lag = Math.max(-2, Math.min(2, was.b[1] - by))
    const hx = was.b[0] + was.lean * 1.25 + p.h[0]
    const auto = (f + (alt ? 27 : 10)) % 41 < 2
    e.local(hx, -56 + by + lag + p.h[1], !!p.turn, () => {
      drawHead(e, alt, p.blink ?? +auto, p.mouth ?? 1, p.look ?? 1)
      if (alt && p.mouth === 0) {
        e.box(SKIN_LIGHT, -3, 9, 12, 3)
        e.stroke(BROWN, 0, -1, 11, 1, 10, 5, 10, 7, 11)
      }
    })
    if (raised) left()
    if (raised || p.top) right()
    if (p.hold) {
      const [u, v] = p.hold
      ball(e, cx + u, by + v, 0)
      for (const d of [-7, 7]) {
        e.disc(INK, cx + u + d, by + v + 1, 3)
        e.disc(SKIN_LIGHT, cx + u + d, by + v + 1, 2)
      }
    }
    p.over?.(e, cx, by)
  })
}
/* Old cues: a whole beat at a time, the head one beat behind. */
const play = (e: Pixels, x: number, y: number, s: Seq, f: number, o: ManOptions = {}) => man(e, x, y, s(f), { ...o, was: s(f - 1), f });
/* Timed cues: twice a beat, the head half a beat behind. */
function act(e: Pixels, x: number, y: number, s: (t: number) => Pose, f: number, o: ManOptions = {}) {
  const t = f + e.phase
  man(e, x, y, s(t), { ...o, was: s(t - .5), f })
}

/** Contact, compression, passing foot, flight; then the same on the other leg. The feet are staggered in depth so the
 *  boots never pass through each other, and the arms pump against the raised knee. */
const stride = [
  P({ L: [-13, -4, -5], R: [13, 0, 2], l: [-13, -30], r: [21, -24] }),
  P({ L: [-14, -8, -5], R: [10, 0, 0], l: [-13, -28], r: [20, -22], b: [0, 2] }),
  P({ L: [-11, -8, -3], R: [8, 0, 0], l: [-16, -23], r: [17, -24], b: [0, 1] }),
  P({ L: [-7, -6, 1], R: [7, 0, -3], l: [-20, -22], r: [15, -30], y: -2 }),
  P({ L: [-5, 0, 2], R: [8, -4, -5], l: [-22, -24], r: [14, -34] }),
  P({ L: [-7, 0, 0], R: [8, -8, -5], l: [-20, -22], r: [15, -32], b: [0, 2] }),
  P({ L: [-10, 0, 0], R: [8, -10, -3], l: [-17, -23], r: [17, -28], b: [0, 1] }),
  P({ L: [-12, 0, -3], R: [12, -5, 1], l: [-14, -27], r: [20, -24], y: -2 }),
]
function run(f: number, { lean = 2, amp = 1, lift = 1, ...o }: RunOptions = {}) {
  const t = ((f % stride.length) + stride.length) % stride.length, i = Math.floor(t)
  const p = mix(stride[i], stride[(i + 1) % stride.length], t - i)
  const step = ([x, y, tip]: number[], lane: number) => [lane + (x - lane) * amp, y * lift, tip]
  return P({ lean, L: step(p.L, -8), R: step(p.R, 9), kL: .3, kR: .85, ...o }, p)
}
function runAt(e: Pixels, x: number, y: number, f: number, o: RunOptions = {}, w: ManOptions = {}) {
  act(e, x, y, t => run(t, o), f, w)
}

/* ---------- Places ---------- */
/* W is the canvas width; the drawing is 164 wide and sits in the middle, so the field runs past it on both sides. */
let W = 164;
const TREES = 24, LEFT = () => -Math.ceil((W - 164) / 2) - 1;
function field(e: Pixels, f: number, scroll = 0, { goal = !scroll, sun = 8 }: { goal?: boolean; sun?: number } = {}) {
  const { box: n, disc: o, stroke: s, poly: a } = e, x0 = LEFT(), w = W + 2, t = f / FPS;
  n(SKY, x0, 0, w, 94); o("#ffedaf", 151, 18, sun);
  for (let k = -1; k < 3; k++) for (const r of [3, 63, 111]) { const i = (r + Math.floor(t * 1.5)) % 210 - 22 + k * 210, c = r === 3 ? 18 : r === 63 ? 11 : 26; if (i > x0 - 24 && i < x0 + w) { n("#eff7e9", i, c, 23, 3); n("#eff7e9", i + 4, c - 2, 13, 2); n("#eff7e9", i + 8, c - 4, 6, 2); } }
  const m = ((scroll * .12) % 164 + 164) % 164;
  for (let k = -2; k < 4; k++) { const d = k * 164 - m; if (d > x0 + w || d < x0 - 164) continue; e.local(d, 0, false, () => a("#9ac5ad", 0, 35, 18, 28, 26, 29, 52, 45, 62, 41, 75, 38, 103, 28, 114, 32, 127, 40, 152, 31, 164, 35, 164, 60, 0, 60)); }
  const tr = Math.floor(scroll * .3), first = Math.floor((x0 + tr) / 8) - 1;
  for (let k = first; k < first + w / 8 + 4; k++) { const r = ((k % TREES) + TREES) % TREES, i = k * 8 - tr, c = 9 + r * 17 % 13; a(r % 3 === 1 ? "#47816c" : "#69a084", i - 8, 54, i - 4, 50, i - 6, 50, i - 2, 45, i - 4, 45, i, 52 - c, i + 4, 45, i + 2, 45, i + 7, 50, i + 5, 50, i + 8, 54); }
  n("#579875", x0, 54, w, 40); n("#417e64", x0, 61, w, 5); n("#417e64", x0, 74, w, 8); n("#78b587", x0, 54, w, 2); n("#b8dac1", x0, 50, w); n("#b8dac1", x0, 53, w);
  if (goal) {
    n("#254f44", 63, 60, 38, 2);
    for (let r = 0; r <= 10; r++) n("#cef0d1", 62 + r * 4, 46, 1, 15); for (let r = 0; r < 4; r++) n("#cef0d1", 62, 46 + r * 4, 41);
    n(CREAM, 61, 45, 42, 2); n(CREAM, 61, 46, 2, 16); n(CREAM, 102, 46, 2, 16);
    s("#bcdec0", 0, 26, 94, 64, 61); s("#bcdec0", 0, 138, 94, 100, 61); n("#bcdec0", x0, 70, w);
  } else n("#bcdec0", x0, 70, w);
  for (let r = 0; r < Math.ceil(w / 7); r++) { const c = 56 + r * 19 % 38, i = x0 + (((r * 53 - scroll * (c > 70 ? 1 : .7)) % w) + w) % w; n("#36795b", i, c, 2); n("#78b587", i + 2, c - 1); }
}
function room(e: Pixels, f: number, night: boolean) {
  const { box: n, disc: o, stroke: s } = e, x0 = LEFT(), w = W + 2;
  n(night ? "#1d3b46" : "#dbe9d6", x0, 0, w, 94); n(night ? "#17313b" : "#c3dac2", x0, 66, w, 3); n(night ? "#3b2f35" : "#c98f5e", x0, 69, w, 25); for (let i = x0; i < x0 + w; i += 22) n(night ? "#322830" : "#b67d4f", i, 69, 1, 25);
  n(INK, 14, 8, 38, 36); n(night ? "#0f2130" : "#a7d8e6", 16, 10, 34, 32);
  if (night) { o("#ffedaf", 38, 21, 6); o("#0f2130", 41, 19, 5); for (const [x, y, k] of [[21, 15, 0], [27, 30, 9], [45, 34, 5], [20, 37, 14]]) n((f + k * 3) % 30 < 4 ? "#5c7685" : CREAM, x, y); }
  else { o("#ffedaf", 41, 18, 5); n("#69a084", 16, 34, 34, 8); n("#eff7e9", 20 + Math.floor(f / 14) % 12, 20, 10, 2); }
  n(INK, 32, 8, 2, 36); n(INK, 14, 25, 38, 2);
}
const ball = (e: Pixels, x: number, y: number, rot: number, r = 7) => r > 4 ? drawBall(e, x, y, r, rot) : (e.disc(INK, x, y, r), e.disc(CREAM, x, y, r - 1), e.box(INK, x, y));
const roll = (e: Pixels, x: number, y = 78, r = 7) => { e.disc(SHADE, x, 84, 7, 1); ball(e, x, y, x / 7, r); };
const wall = (e: Pixels, x = 138) => { const { box } = e; box(INK, x - 2, 21, 28, 60); box("#507a68", x, 23, 26, 55); for (let k = 0; k < 6; k++) { box("#b1cbb2", x, 22 + k * 10, 26); box("#b1cbb2", x + 6 + k % 2 * 9, 23 + k * 10, 1, 10); } };
const cone = (e: Pixels, x: number, y = 82) => drawCone(e, x, y);
const puff = (e: Pixels, x: number, y: number, k: number) => { if (k < 0 || k > 5) return; for (let i = 0; i < 3; i++) e.disc("#cfe5d9", x - k * (2 + i), y - i * 2 - k * .6, Math.max(0, 2 - k * .4)); };
const arc = (u: number, h: number) => 4 * h * u * (1 - u);
const tri = (n: number, m: number) => { n = ((n % (2 * m)) + 2 * m) % (2 * m); return n < m ? n / m : 2 - n / m; };
const bubble = (e: Pixels, x: number, y: number, w: number, draw: (x: number, y: number) => void, flip?: boolean) => { e.poly(INK, x - 1, y + 14, x + 6, y + 14, flip ? x + 6 : x - 1, y + 21); e.box(INK, x - 8, y - 1, w + 2, 16); e.box(INK, x - 9, y, w + 4, 14); e.box(CREAM, x - 7, y, w, 14); e.box(CREAM, x - 8, y + 1, w + 2, 12); e.poly(CREAM, x, y + 13, x + 5, y + 13, flip ? x + 5 : x, y + 18); draw(x - 7, y); };
const tick = (e: Pixels, x: number, y: number, c = "#1f8a4c") => e.stroke(c, 1, x, y + 3, x + 3, y + 6, x + 9, y);
const bottle = (e: Pixels, x: number, y: number) => { e.box(INK, x - 4, y - 7, 9, 15); e.box(ORANGE, x - 3, y - 2, 7, 9); e.box(CREAM, x - 3, y + 1, 7, 2); e.box(PALE, x - 3, y - 6, 7, 4); e.box(INK, x - 2, y - 10, 5, 4); e.box(CREAM, x - 1, y - 9, 3, 2); };

/* ---------- Moves ---------- */
const ARMS = { l: [-19, -32], r: [21, -34] }, LOW = P({ b: [0, 5], L: [-10, 0, 0], R: [12, 0, 0], l: [-17, -26], r: [18, -28] });
const READY = P({ b: [0, 1] }), IDLE = timed([P({}), 9, "hit"], [P({ b: [0, 1] }), 9, "hit"]);
const SWING = P({ b: [-2, 2], lean: -3, L: [-5, 0, 0], R: [7, -10, -5], kR: 1, l: [-14, -33], r: [21, -24] })
const HIT = P({ b: [1, 1], lean: 2, L: [-5, 0, 0], R: [12, -4, 1], l: [-19, -29], r: [13, -25] })
const THRU = P({ b: [1, 0], lean: 1, L: [-5, 0, 0], R: [20, -10, 2], l: [-21, -33], r: [12, -28] })
const TRAP = P({ b: [0, 2], L: [-5, 0, 0], R: [10, -5, 2], ...ARMS })
const pass = timed([READY, 4], [SWING, 3, "quick"], [HIT, 1, "hit"], [THRU, 5, "back"], [READY, 7, "soft"], [TRAP, 6, "quick"]);

const S: Record<string, Move> = {
  /* technical */
  juggle(e, f) { field(e, f); const c = 14, i = (f + e.phase) % c, k = Math.floor(f / c) % 2, up = P({ L: [-5, 0, 0], R: [16, -10, 3], b: [0, 0], lean: -1, l: [-20, -31], r: [13, -29] }), s = timed([P({ b: [0, 2], L: [-5, 0, 0], R: [10, 0, 0], l: [-18, -32], r: [12, -29] }), 3, "quick"], [up, 3, "quick"], [READY, 8, "soft"]);
    act(e, 74, 84, s, f + 3); ball(e, 93 + k, 64 - arc(i / c, 44), f * .35); },
  taps(e, f) { field(e, f); const q = tri(f + e.phase + 1, 4), s = timed([P({ b: [-2, 2], y: 0, L: [-12, -1, 1], R: [11, 0, 0], ...ARMS }), 2, "quick"], [P({ b: [0, -1], y: -2, L: [-12, 0, 0], R: [12, 0, 0], ...ARMS }), 2, "hit"], [P({ b: [2, 2], L: [-11, 0, 0], R: [13, -1, 1], ...ARMS }), 2, "quick"], [P({ b: [0, -1], y: -2, L: [-12, 0, 0], R: [12, 0, 0], ...ARMS }), 2, "hit"]);
    act(e, 82, 82, s, f); const x = 76 + 14 * q; e.disc(SHADE, x, 85, 6, 1); ball(e, x, 80, x / 7, 6); },
  dribble(e, f) { field(e, f, f * 4, { goal: false }); const c = 96; for (let k = 0; k < 4; k++) { const x = 190 - ((f * 4 + k * c / 1) % (c * 4)) + 40; cone(e, x, 66); } const u = ((f + e.phase) % 8) / 8; runAt(e, 66, 84, f); roll(e, 86 + arc(u, 12)); },
  feint(e, f) { const n = f % 40, a = n < 14, g = n >= 14 && n < 20, scroll = Math.floor(f / 40) * 188 + (a ? n * 4 : g ? 56 + (n - 14) : 62 + (n - 20) * 6.3), cx = 176 - (scroll - Math.floor(f / 40) * 188);
    field(e, f, scroll, { goal: false }); if (cx > 84) cone(e, cx, 78);
    const dip = P({ b: [-6, 6], lean: -5, L: [-17, 0, 0], R: [7, -1, 0], l: [-24, -28], r: [13, -34], look: 0 })
    act(e, 62, 84, t => {
      const go = Math.min(1, Math.max(0, (t - 18) / 3))
      const step = run(t, { lean: 2 + 3 * go * Math.min(1, (40 - t) / 4) })
      step.x = Math.max(0, Math.min(6, (t - 20) * 2, 30 - t))
      const weight = Math.max(0, Math.min(1, (t - 13) / 3, 1 - go))
      return mix(step, dip, weight)
    }, n)
    roll(e, a ? 82 + arc((n % 8) / 8, 9) : g ? 80 : 84 + Math.min(20, (n - 20) * 5) - Math.max(0, n - 26) * 1.6, 78); if (cx <= 84) cone(e, cx, 90); },
  wallpass(e, f, zone) { field(e, f); wall(e); if (zone) e.stroke(CREAM, 0, 70, 83, 80, 76, 104, 76, 94, 83, 70, 83); const n = f % 26, u = (n + e.phase - 7) / 14, x = n < 7 ? 74 : u <= 1 ? 74 + 53 * tri(u * 100, 50) : 74; act(e, 54, 84, pass, f); roll(e, x + (n === 21 ? 3 : n === 22 ? 1 : 0), 78 - Math.abs(R0(arc(tri(u * 100, 50), u > 0 && u < 1 ? 2 : 0)))); },
  firsttouch(e, f, gate = true) {
    field(e, f); wall(e)
    if (gate) cone(e, 14, 74)
    const n = f % 58, t = n + e.phase
    // Roll the ball behind the planted foot on the two changes of direction.
    if (n < 21) {
      act(e, 72, 84, pass, n)
      roll(e, n < 7 ? 92 : 92 + 35 * tri(t - 7, 7))
    } else if (n < 25) {
      roll(e, lerp(92, 52, (t - 21) / 4))
      const plant = P({ b: [-2, 4], lean: -3, L: [-10, 0, 0], R: [9, -7, 2], ...ARMS })
      act(e, 72, 84, u => mix(TRAP, plant, Math.max(0, Math.min(1, u / 2))), n - 21)
    } else if (n < 37) {
      const x = 72 - (t - 25) * 3
      runAt(e, x, 84, n, { lean: 3 }, { flip: true })
      roll(e, x - 20 - arc(((t - 25) % 8) / 8, 9))
    } else if (n < 42) {
      roll(e, lerp(17, 56, (t - 37) / 5))
      const pivot = P({ b: [0, 5], lean: -3, L: [-10, 0, 0], R: [12, -7, 2], ...ARMS })
      act(e, 36, 84, u => mix(run(5), pivot, Math.max(0, Math.min(1, u / 2))), n - 37, { flip: true })
    } else {
      const x = 36 + (t - 42) * 2.25
      // Ease back into the same stance the next pass starts from.
      act(e, x, 84, u => mix(run(u), TRAP, Math.max(0, (u - 55) / 3)), n)
      roll(e, x + 20 + arc(((t - 42) % 8) / 8, 6))
    }
    if (gate) cone(e, 24, 91)
  },
  turn(e, f) {
    field(e, f)
    cone(e, 20, 74); cone(e, 144, 74)
    const flip = f % 60 >= 30, m = f % 30, t = m + e.phase
    const d = flip ? -1 : 1, x = (flip ? 112 : 52) + d * Math.min(60, 3 * t)
    if (m < 20) {
      runAt(e, x, 84, m, {}, { flip })
      roll(e, x + d * (19 + arc((t % 8) / 8, 9)))
    } else {
      const stop = P({ b: [0, 3], lean: -3, L: [-8, 0, 0], R: [16, -13, 0], ...ARMS })
      const pull = P({ b: [-2, 5], lean: -3, L: [-10, 0, 0], R: [5, -6, -3], ...ARMS })
      roll(e, x + d * (19 - Math.max(0, t - 24) * 38 / 6))
      act(e, x, 84, k => k < 2 ? mix(run(4), stop, Math.max(0, k / 2))
        : mix(stop, pull, Math.max(0, Math.min(1, (k - 4) / 4))), m - 20, { flip })
    }
  },
  shoot(e, f) { field(e, f, 0, { goal: true }); const { box } = e, n = f % 54, hi = Math.floor(f / 54) % 2, ty = hi ? 34 : 64; wall(e, 134); for (const y of [34, 64]) { const on = n >= 20 && n < 34 && y === ty; box(CREAM, 137, y - 8, 17, 17); box(on ? YELLOW : ORANGE, 139, y - 6, 13, 13); box(CREAM, 142, y - 3, 7, 7); box(on ? YELLOW : ORANGE, 144, y - 1, 3, 3); }
    let bx = 62, by = 78, x;
    if (n < 9) {
      x = 31 + (n + e.phase) * 1.33
      act(e, x, 84, t => mix(READY, run(t, { lean: 3 }), Math.max(0, Math.min(1, t / 2, (9 - t) / 2))), n)
    } else if (n < 36) { x = 43; const s = timed([P({ b: [-2, 2], lean: -5, L: [-5, 0, 0], R: [6, -12, -6], kR: 1, l: [-15, -36], r: [21, -30] }), 4, "quick"], [P({ b: [2, 1], lean: 4, L: [-5, 0, 0], R: [12, -5, -1], l: [-20, -30], r: [6, -28] }), 1, "hit"], [P({ y: -3, b: [2, -1], lean: 1, L: [-5, -1, -3], R: [22, -15, 3], l: [-21, -33], r: [5, -27] }), 4, "back"], [P({ b: [2, 3], lean: 2, L: [-3, 0, 0], R: [10, 0, 0], ...ARMS }), 6, "fall"], [P({ b: [1, 0], lean: 0, mouth: 2, L: [-4, 0, 0], R: [10, 0, 0] }), 14, "soft"]); act(e, x, 84, s, n - 9);
      if (n >= 13) { const u = Math.min(1, (n + e.phase - 13) / 6), v = n + e.phase - 19; bx = v < 0 ? lerp(62, 128, u) : 128 - v * 4.4; by = v < 0 ? lerp(78, ty, u) : Math.min(78, ty + v * v * 1.3); if (v > 5 && bx < 62) bx = 62; } }
    else {
      x = 43 - (n + e.phase - 36) * 2 / 3
      act(e, x, 84, t => mix(READY, run(t, { amp: .6, lift: .6, lean: 0 }), Math.max(0, Math.min(1, (t - 36) / 2, (54 - t) / 2))), n, { flip: true })
    }
    e.disc(SHADE, bx, 84, 7, 1); ball(e, bx, by, bx / 6); },
  shield(e, f) { field(e, f); const s = timed([P({ b: [-3, 5], lean: 2, L: [-13, 0, 0], R: [10, 0, 0], l: [-22, -31], r: [15, -26] }), 12, "back"], [P({ b: [1, 6], lean: 1, L: [-13, 0, 0], R: [13, -6, 2], l: [-22, -29], r: [18, -31] }), 12, "back"]), o = timed([P({ x: 0, b: [3, 3], lean: 3, L: [-10, 0, 0], R: [9, 0, 0], r: [15, -28], mouth: 0 }), 12, "back"], [P({ x: 4, b: [2, 5], lean: 4, L: [-12, 0, 0], R: [12, -3, 2], r: [17, -33], mouth: 0 }), 12, "back"]);
    act(e, 42, 82, o, f + 4, { alt: true, flip: false }); act(e, 88, 84, s, f); roll(e, 108 + 5 * tri(f + 6, 12)); },
  cross(e, f) { field(e, f); const n = f % 48, c = timed([READY, 4], [SWING, 3, "quick"], [HIT, 1, "hit"], [THRU, 6], [READY, 34, "soft"]), s = timed([P({ b: [0, 2] }), 12], [SWING, 5, "quick"], [HIT, 1, "hit"], [THRU, 6], [P({ mouth: 2, y: 0, l: [-21, -46], r: [23, -47] }), 14], [READY, 10, "soft"]);
    let x, y = 78, r = 7; if (n < 8) x = 52; else if (n < 17) x = lerp(52, 108, (n - 8) / 9); else if (n < 25) { const u = (n - 17) / 8; x = lerp(108, 88, u); y = lerp(78, 54, u) - arc(u, 5); r = R0(lerp(7, 3, u)); } else { x = 88; y = Math.min(59, 54 + (n - 25)); r = 3; }
    if (r > 4) { act(e, 32, 84, c, f, { alt: true, flip: false }); act(e, 128, 84, s, f, { flip: true }); roll(e, x, y); } else { ball(e, x, y, n, r); if (n < 28) for (let i = 0; i < 3; i++) e.box(CREAM, 82 + i * 5, 50 + (i % 2) * 2, 2, 6); act(e, 32, 84, c, f, { alt: true, flip: false }); act(e, 128, 84, s, f, { flip: true }); } },
  header(e, f) { field(e, f); const n = f % 40, t = seq([P({ b: [0, 5], hold: [8, -20], has: 1 }), 5, "quick"], [P({ b: [0, -1], l: [-15, -30], r: [21, -47], eR: 1 }), 7, "hit"], [P({ b: [0, 1] }), 10, "soft"], [P({ l: [4, -36], r: [20, -38], fl: 1, eR: 1 }), 10, "soft"], [P({ b: [0, 4], hold: [8, -22], has: 1 }), 8, "back"]), s = seq([READY, 8], [P({ b: [0, 7], lean: -2, l: [-19, -24], r: [17, -22] }), 4, "quick"], [P({ y: -7, b: [0, -1], lean: -4, L: [-8, 2, -5], R: [5, 1, -5], l: [-19, -40], r: [21, -42] }), 2, "hit"], [P({ y: -11, b: [0, 0], lean: 4, h: [3, 2], L: [-10, 0, -5], R: [4, 0, -5], l: [-21, -28], r: [15, -24], blink: 1 }), 3, "hit"], [P({ y: -4, lean: 2, L: [-7, 2, -2], R: [8, 2, 0], ...ARMS }), 1, "hit"], [P({ b: [0, 6], L: [-9, 0, 0], R: [11, 0, 0], ...ARMS }), 3, "hit"], [READY, 19, "soft"]);
    play(e, 40, 84, t, f, { alt: true, flip: false }); play(e, 116, 84, s, f, { flip: true });
    if (n >= 5 && n < 32) { let x, y; if (n < 15) { const u = (n - 5) / 10; x = lerp(60, 92, u); y = lerp(38, 26, u) - arc(u, 12); } else { const u = (n - 15) / 17; x = lerp(92, 50, u); y = lerp(26, 62, u) - arc(u, 8); } ball(e, x, y, f * .3); } },
  jockey(e, f, foe) { field(e, f); const n = f % 48, u = tri(n + e.phase, 24), wide = P({ b: [0, 7], lean: 2, L: [-14, 0, 0], R: [13, 0, 0], ...ARMS }), near = P({ b: [0, 5], lean: 2, L: [-7, -2, 1], R: [9, -1, 0], ...ARMS }), s = timed([wide, 3, "quick"], [near, 3, "quick"]);
    const x = foe ? 104 + 16 * u : 100 - 40 * u; cone(e, 14, 74); cone(e, 150, 74);
    if (foe) { runAt(e, x - 66, 84, f, { amp: .7 }, { alt: true, flip: false }); roll(e, x - 47 + arc((f % 8) / 8, 6)); act(e, x, 84, s, f, { flip: true }); } else act(e, x, 84, s, f); },
  keeper(e, f) { field(e, f); wall(e); const n = f % 36, s = seq([P({ b: [0, 2], hold: [9, -26], has: 1 }), 5], [P({ b: [-2, 4], lean: -2, hold: [5, -28], has: 1 }), 4, "quick"], [P({ b: [3, 0], lean: 4, l: [17, -40], r: [24, -39], fl: 1, fr: 1, eR: 1 }), 5, "hit"], [P({ b: [0, 5], lean: 1, L: [-10, 0, 0], R: [11, 0, 0], l: [13, -36], r: [23, -38], fl: 1, fr: 1, eR: 1 }), 9, "soft"], [P({ b: [-3, 7], lean: -2, L: [-10, 0, 0], R: [11, 0, 0], hold: [8, -27], has: 1, mouth: 2 }), 5, "hit"], [P({ b: [0, 1], hold: [8, -27], has: 1, mouth: 2 }), 8, "back"]);
    play(e, 54, 84, s, f); if (n >= 9 && n < 23) { const u = (n - 9) / 14, v = tri(u * 100, 50); ball(e, lerp(82, 127, v), 45 - arc(v, u < .5 ? 3 : 7) + (u > .5 ? (1 - v) * 7 : 0), f * .3); } },
  /* tactical */
  scan(e, f) { field(e, f); const n = f % 54, B = { b: [0, 2], L: [-8, 0, -1], R: [9, 0, -1], ...ARMS }, s = timed([P({ ...B, turn: 1 }), 9, "back"], [P(B), 7, "back"], [P({ ...B, b: [0, 3], turn: 1 }), 8, "back"], [P({ ...B, look: 1 }), 6, "back"], [TRAP, 7, "quick"], [P({ b: [0, 1], L: [-6, 0, 0], R: [12, -10, 0], mouth: 2, ...ARMS }), 17, "back"]);
    act(e, 74, 84, s, f); const x = n < 12 ? 190 : n < 31 ? lerp(180, 93, (n - 12) / 19) : 93 - (n === 31 ? 2 : 0); if (n >= 12) roll(e, x);
    if (n < 30) { const lft = n < 9 || (n >= 16 && n < 24); for (let i = 0; i < 3; i++) e.box(CREAM, 74 + (lft ? -1 : 1) * (24 + i * 5), 27, 3, 2); } },
  throwin(e, f) { field(e, f, 0, { goal: false }); const n = f % 46, s = seq([P({ b: [0, 1], hold: [9, -26], has: 1 }), 9, "soft"], [P({ b: [-2, 3], lean: -4, L: [-7, 0, 0], R: [8, 0, 0], l: [-8, -74], r: [8, -75], eL: -1, eR: 1, long: 2.3 }), 8, "soft"], [P({ b: [3, 0], lean: 6, L: [-7, 0, -3], R: [8, 0, -2], l: [17, -50], r: [27, -49], fl: 1, fr: 1, eL: -1, eR: 1, long: 1.3 }), 3, "hit"], [P({ b: [2, 4], lean: 5, L: [-7, 0, -2], R: [8, 0, 0], l: [16, -27], r: [24, -29], fl: 1, fr: 1 }), 10, "back"], [P({ b: [0, 1] }), 16, "soft"]);
    e.box(CREAM, LEFT(), 87, W + 2, 2); const p = s(n); if (n >= 9 && n < 17) ball(e, 46 + p.b[0] + p.lean, 84 + p.b[1] - 78 + Math.max(0, 11 - n) * 6, 0); play(e, 46, 84, s, f);
    if (n >= 17) { const u = (n - 17) / 14; if (u < 1.5) { const x = 76 + 70 * u, y = u < 1 ? 30 + 48 * u * u - arc(u, 8) : 78; roll(e, x, y); } } },
  /* physical */
  warmup(e, f) { field(e, f); cone(e, 22, 80); cone(e, 142, 80); const n = f % 56; if (n < 32) { const i = n % 8, up = i < 4, k = i % 4, h = [-8, -13, -9, -2][k], d = [0, -2, 0, 2][k], a = up ? 1 : -1;
      man(e, 82, 84, P({ y: k === 1 ? -2 : 0, b: [0, d < 0 ? -1 : d], R: up ? [11, h, -1] : [6, 0, 0], L: up ? [-5, 0, 0] : [3, h, -1], l: [-10 + 7 * a, -29 - 5 * a], r: [13 - 5 * a, -29 + 5 * a] }), { f }); }
    else { const s = seq([P({ b: [0, 7], l: [-17, -21], r: [17, -22] }), 3, "quick"], [P({ y: -7, b: [0, -2], L: [-6, 1, -5], R: [7, 1, -5], l: [-20, -47], r: [22, -48], eL: -1, eR: 1 }), 1, "hit"], [P({ y: -11, b: [0, -1], L: [-6, 0, -5], R: [7, 0, -5], l: [-21, -47], r: [23, -48], eL: -1, eR: 1, mouth: 2 }), 2, "hit"], [P({ y: -7, L: [-7, 1, -2], R: [8, 1, -2], ...ARMS }), 1, "hit"], [P({ b: [0, 7], L: [-8, 0, 0], R: [10, 0, 0], l: [-19, -24], r: [20, -25] }), 2, "hit"], [P({ b: [0, 2], L: [-8, 0, 0], R: [10, 0, 0] }), 3, "soft"]); play(e, 82, 84, s, n - 32); } },
  toss(e, f) { field(e, f); cone(e, 10, 82); cone(e, 154, 82); const n = f % 48, U = { L: [-3, 0, 0], R: [13, -11, 1], l: [-19, -33], r: [18, -31] };
    // Catch and give, hold, dip, push it up, wobble while it is away, reach for it. The other player is half a turn behind.
    const s = seq([P({ ...U, b: [0, 4], hold: [7, -21], has: 1 }), 3, "hit"], [P({ ...U, hold: [7, -25], has: 1 }), 5, "back"], [P({ ...U, b: [-1, 5], hold: [7, -18], has: 1 }), 3, "quick"], [P({ ...U, b: [1, -1], l: [-17, -34], r: [22, -47], eR: 1, mouth: 2 }), 5, "hit"], [P(U), 8, "soft"], [P({ ...U, b: [-1, 1], lean: -3, l: [-20, -42], r: [19, -26], R: [15, -14, 2] }), 6, "soft"], [P({ ...U, b: [1, 1], lean: 2, l: [-19, -27], r: [20, -39], R: [12, -10, 1] }), 6, "soft"], [P(U), 6, "soft"], [P({ ...U, b: [0, 0], l: [6, -40], r: [21, -41], eR: 1, fl: 1 }), 6, "soft"]);
    play(e, 40, 84, s, f); play(e, 124, 84, s, f + 24, { alt: true });
    const m = n % 24, k = n >= 11 && n < 24 ? 1 : n >= 35 ? -1 : 0; if (k) { const u = (m - 11) / 13, X = (v: number) => 82 - k * 21 + k * 56 * v - (k > 0 ? 0 : 0), Y = (v: number) => lerp(35, 45, v) - arc(v, 22); for (let i = 1; i <= 6; i++) e.box(GREEN, X(i / 7), Y(i / 7), 2, 2); ball(e, X(u), Y(u), f * .3); } },
  balance(e, f) { field(e, f); cone(e, 22, 80); cone(e, 142, 80); const U = { L: [-2, 0, 0], R: [14, -12, 1], has: 1 }, s = seq([P({ ...U, hold: [6, -24] }), 14, "soft"], [P({ ...U, b: [-1, 1], lean: -2, hold: [6, -26], R: [15, -14, 2] }), 6, "soft"], [P({ ...U, b: [1, 1], lean: 1, hold: [6, -24], R: [13, -10, 1] }), 6, "soft"], [P({ ...U, hold: [6, -31], mouth: 2 }), 14, "back"]); play(e, 82, 84, s, f); },
  plank(e, f) { field(e, f); cone(e, 18, 80); cone(e, 148, 80); const n = f % 64; // hold, tap one shoulder, hold, tap the other
    const near = n >= 16 && n < 28, far = n >= 44 && n < 56, k = near ? n - 16 : far ? n - 44 : 0, up = near || far ? [.4, .8, 1.1, 1, 1, 1, 1, 1, .8, .5, .2, 0][k] : 0;
    floor(e, { y: (Math.floor(n / 8) % 2) + (up > .3 ? -1 : 0), hip: up > .3 ? -1 : 0, near: near ? up : 0, far: far ? up : 0, blink: +(f % 41 < 2), mouth: up > .9 ? 2 : 1 }); },
  pressup(e, f) { field(e, f); cone(e, 18, 80); cone(e, 148, 80); const D = [0, 0, 0, 0, 0, 4, 9, 13, 15, 15, 15, 14, 7, 1, -1, 0, 0, 0, 0, 0, 0, 0], n = f % 22; floor(e, { drop: D[n], head: D[(n + 21) % 22], blink: +(f % 41 < 2), mouth: n > 12 ? 2 : 1 }); },
  squat(e, f) { field(e, f); cone(e, 22, 80); cone(e, 142, 80); const B = { L: [-9, 0, 0], R: [11, 0, 0] }, s = seq([P({ ...B, l: [-14, -24], r: [17, -25] }), 6, "back"], [P({ ...B, b: [-3, 11], lean: 5, l: [14, -36], r: [22, -34], eL: -1, eR: 1, fl: 0 }), 12, "soft"], [P({ ...B, b: [0, -1], l: [-14, -24], r: [17, -25] }), 3, "back"], [P({ L: [-9, -3, -4], R: [11, -3, -4], b: [0, -4], l: [-22, -44], r: [24, -45], eL: -1, eR: 1, mouth: 2 }), 9, "back"]); play(e, 82, 84, s, f); },
  sprint(e, f) { const n = f % 52, go = n < 24, base = Math.floor(f / 52) * 177; let sc = 0; for (let i = 0; i < n; i++) sc += i < 24 ? Math.min(7, 3 + i) : Math.max(0, 7 - (i - 23) * 2); field(e, f, base + sc, { goal: false }); const cx = 176 + 20 - sc; for (const d of [-150, 0]) cone(e, cx + d, 66);
    if (go) { act(e, 70, 84, t => mix(READY, run(t, { lean: 6, amp: 1.15 }), Math.max(0, Math.min(1, t / 3, (24 - t) / 2))), n); if (n > 6) for (let i = 0; i < 3; i++) e.box("#eff7e9", 28 - (n * 5 + i * 13) % 22, 46 + i * 11, 10 - i * 2); }
    else { const s = timed([P({ b: [-3, 6], lean: -5, L: [-3, 0, 1], R: [17, 0, 3], l: [-19, -36], r: [18, -39] }), 6, "back"], [P({ b: [0, 5], lean: 5, L: [-9, 0, 0], R: [10, 0, 0], l: [-5, -20], r: [12, -20], mouth: 2 }), 6, "soft"], [P({ b: [0, 6], lean: 5, L: [-9, 0, 0], R: [10, 0, 0], l: [-5, -20], r: [12, -20], mouth: 2 }), 6, "soft"], [P({ b: [0, 0] }), 10, "back"]); act(e, 70, 84, s, n - 24); puff(e, 84, 84, n - 24); puff(e, 92, 85, n - 25); } },
  runpair(e, f) {
    field(e, f, f * 4, { goal: false })
    const t = f + e.phase, m = t % 48, tap = arc((t % 8) / 8, 7)
    // The pass goes across the far player's stride, behind the boots.
    const x = m < 16 ? 72 + tap : m < 24 ? lerp(72, 135, (m - 16) / 8)
      : m < 40 ? 135 + tap : lerp(135, 72, (m - 40) / 8)
    roll(e, x)
    runAt(e, 116, 81, f + 3, {}, { alt: true, flip: false })
    runAt(e, 52, 85, f)
  },
  stretch(e, f) { field(e, f); cone(e, 18, 80); cone(e, 148, 80); const B = { b: [2, 9], L: [-22, -2, -5], R: [17, 0, 0], kL: .4 }, s = seq([P({ ...B, lean: 3, l: [9, -20], r: [17, -21], fl: 1, fr: 1 }), 9, "soft"], [P({ ...B, b: [2, 11], lean: 8, h: [2, 3], l: [6, -16], r: [15, -14], fl: 1, fr: 1, blink: 1 }), 14, "soft"], [P({ ...B, lean: -1, l: [-20, -50], r: [14, -16], eL: -1, fr: 1, h: [-1, -1], turn: 1 }), 16, "soft"], [P({ ...B, lean: 1, l: [-12, -26], r: [16, -22] }), 6, "soft"]); play(e, 78, 84, s, f); },
  sleep(e, f) { room(e, f, true); const { box, disc, poly, local } = e, up = Math.floor(f / 13) % 2, x = 52; box(INK, x + 2, 86, 5, 6); box(INK, x + 90, 86, 5, 6); box(INK, x - 4, 44, 6, 42); box("#99502e", x - 3, 45, 4, 40); box(INK, x - 2, 72, 100, 15); box("#99502e", x, 80, 97, 6); box(CREAM, x, 73, 97, 7); box(INK, x + 1, 60, 32, 15); box("#e8efe5", x + 2, 61, 30, 13); box(CREAM, x + 2, 61, 30, 3);
    local(x + 24, 57 + up, false, () => drawHead(e, false, 1, 1, 0)); poly(INK, x + 24, 88, x + 26, 66 - up, x + 40, 61 - up, x + 84, 63 - up, x + 97, 68, x + 98, 88); poly(ORANGE, x + 26, 86, x + 28, 68 - up, x + 41, 63 - up, x + 83, 65 - up, x + 95, 70, x + 96, 86); poly(CREAM, x + 26, 78, x + 28, 68 - up, x + 41, 63 - up, x + 47, 63 - up, x + 38, 70 - up, x + 34, 80); box(ORANGE_DARK, x + 34, 82, 62, 3);
    const zz = (X: number, Y: number, n: number) => { box(CREAM, X, Y, n, 1); box(CREAM, X, Y + n - 1, n, 1); for (let i = 1; i < n - 1; i++) box(CREAM, X + n - 1 - i, Y + i); }; const k = f % 48; for (let i = 0; i < 3; i++) { const q = k - i * 9; if (q > 0 && q < 34) zz(x + 44 + i * 9 + Math.floor(q / 9) % 2, 50 - i * 9 - Math.floor(q / 4), 5 + i); } },
  drink(e, f) { const n = f % 56; field(e, f); cone(e, 22, 80); const D = { fr: 1 }, s = seq([P({ ...D, l: [-14, -23], r: [15, -26] }), 10, "back"], [P({ ...D, b: [0, 1], lean: -3, h: [-1, -1], r: [16, -43], eR: 1, blink: 1 }), 24, "soft"], [P({ ...D, b: [0, 1], r: [16, -28], mouth: 2 }), 22, "back"]), p = s(n), g = n > 15 && n < 34; p.over = (q, cx, by) => { if (g) { q.c.save(); q.c.transform(0, -1, 1, 0, R0(cx + p.r[0] + 1), R0(by + p.r[1] - 5)); bottle(q, 0, -4); q.c.restore(); } else bottle(q, cx + p.r[0] + 1, by + p.r[1] - 7); }; if (g && Math.floor(n / 4) % 2) p.h = [-1, 0]; man(e, 82, 84, p, { was: s(n - 1), f }); },
  heat(e, f) { field(e, f, 0, { sun: 15 + (Math.floor(f / 8) % 2) }); const { box, poly } = e; box(INK, 74, 14, 4, 72); box("#99502e", 75, 14, 2, 72); poly(INK, 34, 26, 44, 12, 76, 3, 108, 12, 118, 26); poly(ORANGE, 37, 24, 46, 13, 76, 5, 106, 13, 115, 24); poly(CREAM, 57, 24, 64, 9, 76, 5, 88, 9, 95, 24); box(SHADE, 40, 82, 74, 6);
    const n = f % 56, s = seq([P({ b: [0, 1], fr: 1, r: [15, -26] }), 10], [P({ b: [0, 1], lean: -3, h: [-1, -1], fr: 1, r: [16, -43], eR: 1, blink: 1 }), 24, "soft"], [P({ fr: 1, r: [16, -28], mouth: 2 }), 22]), p = s(n), g = n > 15 && n < 34; p.over = (q, cx, by) => { if (g) { q.c.save(); q.c.transform(0, -1, 1, 0, R0(cx + p.r[0] + 1), R0(by + p.r[1] - 5)); bottle(q, 0, -4); q.c.restore(); } else bottle(q, cx + p.r[0] + 1, by + p.r[1] - 7); }; man(e, 56, 86, p, { was: s(n - 1), f }); play(e, 98, 86, IDLE, f, { alt: true }); },
  nothanks(e, f) { field(e, f); const n = f % 60, o = seq([P({ r: [14, -26], fr: 1 }), 8], [P({ b: [2, 1], lean: 3, r: [22, -34], fr: 1, mouth: 2 }), 26, "back"], [P({ b: [-1, 1], r: [12, -25], fr: 1, mouth: 0 }), 26, "soft"]), sh = n > 18 && n < 32 && Math.floor((n - 18) / 3) % 2, s = seq([P({}), 14], [P({ b: [-1, 1], lean: -2, r: [20, -38], eR: 1, fr: 1, mouth: 0 }), 22, "back"], [P({ mouth: 1, b: [0, 0] }), 24, "soft"]), p = s(n), q0 = o(n);
    p.turn = sh ? 1 : 0; q0.over = (q, cx, by) => { const X = cx + q0.r[0] + 1, Y = by + q0.r[1] - 8; q.box(INK, X - 4, Y - 5, 9, 12); q.box(CREAM, X - 3, Y - 4, 7, 10); q.box("#c9c4b0", X - 3, Y - 1, 7, 4); q.box(INK, X - 3, Y - 7, 7, 3); }; man(e, 118, 84, q0, { alt: true, was: o(n - 1), f }); man(e, 46, 84, p, { was: s(n - 1), f }); },
  rest(e, f) { field(e, f, 0, { goal: true }); const s = seq([P({ b: [0, 17], lean: -5, L: [19, 0, 5], R: [25, 0, 5], l: [-18, -19], r: [2, -22], eL: -1, mouth: 1 }), 16, "soft"], [P({ b: [0, 17], lean: -5, h: [-1, 1], L: [19, 0, 5], R: [25, 0, 3], l: [-18, -19], r: [2, -22], eL: -1, blink: 1, mouth: 1 }), 16, "soft"]); play(e, 74, 86, s, f); ball(e, 116, 79, 0); bottle(e, 44, 78); },
  hurt(e, f) { field(e, f); const s = seq([P({ b: [0, 17], lean: 3, L: [22, 0, 5], R: [17, -1, 0], l: [8, -18], r: [16, -20], fl: 1, fr: 1, mouth: 0 }), 12, "soft"], [P({ b: [0, 17], lean: 5, h: [1, 1], L: [22, 0, 5], R: [17, -2, 0], l: [8, -17], r: [16, -19], fl: 1, fr: 1, mouth: 0, blink: 1 }), 8, "soft"]), h = seq([P({ l: [-19, -49], r: [15, -26], eL: -1, mouth: 0 }), 5, "quick"], [P({ l: [-24, -44], r: [15, -26], eL: -1, mouth: 0 }), 5, "quick"]); play(e, 58, 86, s, f); play(e, 118, 84, h, f, { alt: true }); },
  knock(e, f) { field(e, f); const s = seq([P({ b: [-1, 3], lean: -2, h: [-1, 1], l: [-14, -23], r: [16, -51], eR: 1, mouth: 0, blink: 1, top: 1 }), 12, "soft"], [P({ b: [1, 3], lean: 0, h: [0, 2], l: [-14, -23], r: [16, -50], eR: 1, mouth: 0, top: 1 }), 12, "soft"]), h = seq([P({ b: [0, 0], l: [-19, -50], r: [18, -31], eL: -1, mouth: 0 }), 5, "quick"], [P({ b: [0, 0], l: [-24, -45], r: [18, -31], eL: -1, mouth: 0 }), 5, "quick"]); play(e, 50, 84, s, f); play(e, 112, 84, h, f, { alt: true }); },
  /* attitude */
  talk(e, f, two = true) { field(e, f); const n = f % 72, a = n < 36, A = seq([P({ r: [20, -34] }), 6], [P({ b: [0, 1], r: [16, -28] }), 6]), B = seq([P({ b: [0, 0] }), 12, "soft"], [P({ b: [0, 1], h: [0, 1] }), 6, "back"]); play(e, 42, 84, a ? A : B, f); play(e, 122, 84, a ? B : A, f, { alt: true }); const k = n % 36; if (k > 3 && k < 34) bubble(e, a ? 66 : 84, 12, 24, (X, Y) => { for (let i = 0; i < 3; i++) if (k > 6 + i * 5) e.box(i === 1 ? ORANGE : GREEN_DARK, X + 4 + i * 7, Y + 5, 4, 4); }, !a); },
  highfive(e, f) { field(e, f); const n = f % 48, w = P({ b: [-2, 4], lean: -4, r: [21, -46], eR: 1 }), s = seq([READY, 8], [w, 4, "quick"], [P({ y: 0, b: [4, -1], lean: 4, L: [-9, 0, -4], R: [11, 0, 0], r: [24, -45], eR: 1, mouth: 2 }), 7, "hit"], [P({ b: [0, 2], r: [17, -34], mouth: 2 }), 5, "fall"], [P({ y: -6, L: [-7, 1, -4], R: [8, 1, -4], l: [-21, -47], r: [23, -48], eL: -1, eR: 1, mouth: 2 }), 3, "back"], [P({ b: [0, 5], mouth: 2, ...ARMS }), 2, "hit"], [READY, 19, "soft"]); play(e, 50, 84, s, f); play(e, 112, 84, s, f, { alt: true }); if (n >= 12 && n < 17) { const k = n - 11; for (const [dx, dy] of [[0, -1], [1, -.6], [-1, -.6], [.8, .6], [-.8, .6]]) e.box(k % 2 ? YELLOW : CREAM, 81 + dx * (4 + k * 2), 40 + dy * (4 + k * 2), 2, 2); } },
  breathe(e, f) { field(e, f, 0, { goal: true }); const n = f % 64, s = seq([P({ b: [0, 1], l: [-12, -20], r: [14, -21], blink: 1 }), 6, "soft"], [P({ b: [0, -1], h: [0, -1], l: [-19, -36], r: [21, -37], blink: 1 }), 22, "soft"], [P({ b: [0, 2], h: [0, 1], l: [-13, -21], r: [15, -22], blink: 1, mouth: 1 }), 28, "soft"], [P({ mouth: 2 }), 8, "back"]); play(e, 82, 84, s, f); if (n > 28 && n < 54) for (let i = 0; i < 3; i++) { const k = n - 28 - i * 5; if (k > 0 && k < 16) e.box("#eff7e9", 102 + k * 1.6, 36 - i * 3, 7 - Math.floor(k / 4), 2); } },
  think(e, f) { room(e, f, false); const { box } = e, n = f % 72, w = Math.floor(n / 3) % 2, s = seq([P({ b: [0, 15], lean: 3, h: [1, 1], L: [16, 0, 0], R: [21, 0, 0], l: [14, -21], r: [23, -23], fl: 1, fr: 1 }), 40, "soft"], [P({ b: [0, 14], lean: 0, L: [16, 0, 0], R: [21, 0, 0], l: [14, -20], r: [22, -45], eR: 1, fl: 1, mouth: 2 }), 32, "back"]), p = s(n); if (n < 40) p.r = [22 + w * 2, -23 + w]; box(INK, 52, 74, 26, 4); box("#99502e", 53, 75, 24, 2); box(INK, 54, 78, 3, 12); box(INK, 73, 78, 3, 12); man(e, 66, 88, p, { was: s(n - 1), f, ghost: 1 }); box(INK, 84, 66, 66, 5); box("#99502e", 85, 67, 64, 3); box(INK, 90, 71, 4, 19); box(INK, 141, 71, 4, 19); box(INK, 88, 61, 20, 5); box(CREAM, 89, 62, 18, 3); for (let i = 0; i < Math.min(14, n / 2.6); i++) box(ORANGE, 91 + i, 63);
    if (n >= 42) bubble(e, 96, 14, 22, (X, Y) => tick(e, X + 7, Y + 4, ORANGE)); },
  helpup(e, f) { field(e, f); const n = f % 60, d = P({ b: [0, 17], lean: -3, L: [18, 0, 4], R: [24, 0, 4], l: [-17, -19], r: [16, -30], eL: -1, mouth: 0 }), a = seq([d, 14], [P({ ...d, r: [19, -35], mouth: 1 }), 8, "back"], [P({ b: [2, 8], lean: 5, L: [4, 0, 0], R: [14, 0, 0], r: [20, -38], eR: 1 }), 3, "soft"], [P({ y: 0, b: [1, -1], r: [22, -34], mouth: 2 }), 21, "back"], [P({ b: [0, 1], r: [16, -26] }), 14, "soft"]), h = seq([P({ b: [2, 4], lean: 6, r: [18, -27] }), 14, "soft"], [P({ b: [2, 5], lean: 6, r: [20, -26] }), 8, "back"], [P({ b: [-5, 5], lean: -5, L: [-11, 0, 0], R: [9, 0, 0], r: [21, -33] }), 5, "back"], [P({ b: [0, 0], r: [21, -34], mouth: 2 }), 19, "back"], [READY, 14, "soft"]); play(e, n < 22 ? 100 : 104, 85, a, n, { alt: true, flip: true }); play(e, 56, 84, h, n); },
  carry(e, f) { field(e, f, f * 3, { goal: false }); const p = run(f, { lean: -1, amp: .7, lift: .7, fl: 1, fr: 1 }), q = run(f - 1, { lean: -1 }); p.l = [8, -23]; p.r = [17, -23]; p.over = (u, cx, by) => { for (let i = 0; i < 4; i++) { const Y = by - 22 - i * 5; u.box(INK, cx + 6, Y - 2, 15, 6); u.box(i % 2 ? CREAM : ORANGE, cx + 7, Y - 1, 13, 4); } }; p.h = [-3, 0]; man(e, 74, 84, p, { was: q, f }); },
  bag(e, f) { room(e, f, false); const n = f % 60, { box } = e, put = P({ b: [3, 9], lean: 7, L: [-10, 0, 0], R: [11, 0, 0], l: [14, -20], r: [23, -20], fl: 1, fr: 1 }), hold = P({ l: [5, -30], r: [14, -30], fl: 1, fr: 1 }), s = seq([hold, 12, "back"], [put, 12, "soft"], [P({ b: [0, 0], mouth: 2, r: [22, -46], eR: 1 }), 24, "back"], [READY, 12, "soft"]), p = s(n); if (n < 16) p.over = (q, cx, by) => bottle(q, cx + 10, by - 37 + (n > 11 ? 4 : 0)); man(e, 60, 88, p, { was: s(n - 1), f }); box(INK, 88, 70, 38, 20); box(GREEN, 89, 71, 36, 18); box(ORANGE, 89, 77, 36, 3); box(INK, 98, 65, 18, 2); box(INK, 97, 66, 2, 5); box(INK, 115, 66, 2, 5); if (n >= 26 && n < 54) bubble(e, 96, 36, 22, (X, Y) => tick(e, X + 7, Y + 4)); },
  shake(e, f) { field(e, f); const s = seq([READY, 8], [P({ b: [3, 1], lean: 3, r: [22, -31] }), 5, "back"], [P({ b: [3, 2], lean: 3, r: [22, -28], mouth: 2 }), 3, "quick"], [P({ b: [3, 1], lean: 3, r: [22, -33], mouth: 2 }), 3, "quick"], [P({ b: [3, 2], lean: 3, r: [22, -28], mouth: 2 }), 3, "quick"], [P({ b: [3, 1], lean: 3, h: [0, 1], r: [22, -31], mouth: 2 }), 12, "back"], [READY, 14, "soft"]); play(e, 52, 84, s, f); play(e, 112, 84, s, f, { alt: true }); },
  cheer(e, f) { field(e, f); const { box, stroke } = e; for (let k = 0; k < 26; k++) { const X = LEFT() + (k * 139 + R0(Math.sin(f / 4 + k) * 3)) % (W + 4), Y = (k * 71 + Math.floor(f * 1.7)) % 104 - 13; box([YELLOW, ORANGE, CREAM, MINT][k % 4], X, Y, 2, 3); }
    const s = seq([P({ b: [0, 7], l: [-17, -22], r: [18, -22], mouth: 2 }), 3, "quick"], [P({ y: -7, b: [0, -2], L: [-7, 1, -5], R: [8, 1, -5], l: [-20, -48], r: [22, -49], eL: -1, eR: 1, mouth: 2 }), 1, "hit"], [P({ y: -12, b: [0, -1], L: [-10, -1, -5], R: [11, -3, -4], l: [-22, -48], r: [24, -49], eL: -1, eR: 1, mouth: 2 }), 3, "hit"], [P({ y: -6, L: [-8, 1, -2], R: [9, 1, -2], l: [-18, -45], r: [21, -46], eL: -1, eR: 1, mouth: 2 }), 1, "hit"], [P({ b: [0, 7], L: [-9, 0, 0], R: [10, 0, 0], l: [-19, -30], r: [20, -31], mouth: 2 }), 2, "hit"], [P({ b: [0, 1], l: [-21, -46], r: [23, -47], eL: -1, eR: 1, mouth: 2 }), 8, "back"]);
    play(e, 56, 85, s, f); play(e, 108, 85, s, f + 9, { alt: true }); ball(e, 20, 78, .4); cone(e, 148, 82); },
};
/* On the floor: a straight body from the toes to the shoulders, hands under them. */
function floor(e: Pixels, { drop = 0, head = drop, y = 0, hip = 0, near = 0, far = 0, blink = 0, mouth = 1 }: Record<string, number>) {
  const sx = 104, sy = 50 + drop + y, ax = 40, ay = 76, at = (u: number) => [lerp(ax, sx, u), lerp(ay, sy, u) + (u > .3 && u < .8 ? hip : 0)], [hx, hy] = at(.52), [wx, wy] = at(.66), [kx, ky] = at(.24);
  e.disc(SHADE, 76, 84, 46, 3);
  const hand = (x: number, u: number) => u ? [lerp(x, 92, u), lerp(80, sy + 3, u)] : [x, 80], A = (x: number, u: number, dx: number) => { const [px_, py] = hand(x, u); const [ex, ey] = ik(sx + dx, sy, px_, py, 16, 15.5, u ? 1 : drop ? 1 : .2); e.stroke(INK, 3, sx + dx, sy, ex, ey, px_, py); e.disc(INK, px_, py, 4); e.stroke(SKIN, 2, sx + dx, sy, ex, ey, px_, py); e.stroke(SKIN_LIGHT, 1, sx + dx - 1, sy, ex - 1, ey, px_ - 1, py); e.disc(SKIN_LIGHT, px_, py, 3); };
  A(110, far, 3);
  for (const d of [-3, 2]) { e.stroke(INK, 4, hx, hy, kx + d, ky + 1, ax + d, ay); e.stroke(SKIN, 2, hx, hy, kx + d, ky + 1); e.stroke(CREAM, 2, kx + d, ky + 1, ax + d, ay); e.stroke(GREEN_DARK, 0, kx + d - 6, ky + 1, kx + d - 4, ky + 6); boot(e, ax + d - 1, ay + 1, 0, false, true); }
  e.stroke(INK, 9, hx, hy, sx, sy); e.stroke(GREEN_DARK, 7, hx, hy, lerp(hx, wx, .8), lerp(hy, wy, .8)); e.stroke(ORANGE, 7, wx, wy, sx, sy); e.stroke(ORANGE_DARK, 0, wx + 1, wy + 7, sx - 1, sy + 7); e.stroke(CREAM, 0, hx - 2, hy - 3, hx + 2, hy + 4);
  e.local(sx + 20, sy - 9 + (head - drop) * .5, false, () => drawHead(e, false, blink, mouth, 1));
  A(104, near, 0); e.disc(INK, sx, sy, 6); e.disc(ORANGE, sx, sy, 5); e.stroke(GREEN_DARK, 0, sx - 4, sy + 3, sx - 1, sy + 5);
}

/* Which move goes with which topic. */
export const TOPIC_MOVES: Readonly<Record<string, string>> = { tec01: "taps", tec02: "dribble", tec03: "feint", tec04: "wallpass", tec05: "firsttouch", tec06: "turn", tec07: "receive", tec08: "shoot", tec09: "shield", tec10: "cross", tec11: "header", tec12: "jockey", tec13: "keeper",
  tac01: "scan", tac02: "dribble", tac03: "talk", tac04: "sprint", tac05: "scan", tac06: "runpair", tac07: "press", tac08: "press", tac09: "scan", tac10: "press", tac11: "jockey", tac12: "sprint", tac13: "wallpass", tac14: "press", tac15: "wallpass", tac16: "throwin",
  phy01: "warmup", phy02: "toss", phy03: "plank", phy04: "squat", phy05: "sprint", phy06: "runpair", phy07: "stretch", phy08: "sleep", phy09: "drink", phy10: "nothanks", phy11: "rest", phy12: "balance", phy13: "hurt", phy14: "knock", phy15: "heat",
  att01: "pressup", att02: "think", att03: "talk", att04: "breathe", att05: "breathe", att06: "juggle", att07: "think", att08: "think", att09: "talk", att10: "highfive", att11: "bag", att12: "helpup", att13: "shake", att14: "highfive", att15: "rest", att16: "think", att17: "talk", att18: "talk", att19: "carry" };
S.receive = (e, f) => S.firsttouch(e, f, false); S.press = (e, f) => S.jockey(e, f, true);



/* ---------- On the page ---------- */
/** What a canvas shows: a move (a topic's id, a name in MOVES, or "mini" for the small mascot), or the ball bar at mark
 *  `at` of `of`, rolling there from `from`. */
export type Art = { move: string } | { bar: { at: number; of: number; from: number } }

/** Every move there is, for a test. */
export const MOVES: ReadonlySet<string> = new Set([...Object.keys(S), 'mini'])

/** The frame that says what a move is, shown when motion is off. */
const STILL: Record<string, number> = { feint: 16, shoot: 18, cross: 14, header: 15, keeper: 24, scan: 3, throwin: 13, warmup: 10, toss: 15, plank: 20, squat: 14, sprint: 12, stretch: 34, drink: 24, heat: 24, nothanks: 22, highfive: 13, breathe: 20, think: 50, helpup: 30, bag: 34, shake: 16, cheer: 6, turn: 22, receive: 30, firsttouch: 30, juggle: 7, pressup: 9, sleep: 30 }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function paint(cv: HTMLCanvasElement, art: Art, f: number) {
  const c = cv.getContext('2d')
  if (!c) return
  const e = pixels(c, f % 1)
  f = Math.floor(f)
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height)
  if ('bar' in art) {
    const { at, of, from } = art.bar
    drawBallBar(e, cv.width, at, Math.max(1, of), from, from !== at && !calm() ? f / 25 : 2)
    return
  }
  if (art.move === 'mini') { c.translate(-51, -9); act(e, 74, 84, IDLE, f); ball(e, 91, 78, 0); return }
  // The drawing is 164 by 94 and sits at the foot, in the middle; the field and the sky run on past it.
  W = cv.width; c.translate(Math.ceil((W - 164) / 2), cv.height - 94)
  if (cv.height > 94) { c.fillStyle = SKY; c.fillRect(-W, -200, W * 3, 201) }
  S[art.move](e, f)
}

/** A canvas as many art pixels as fit, each a whole number of the screen's pixels, so the art stays sharp. */
function fit(cv: HTMLCanvasElement, art: Art) {
  const w = cv.clientWidth, h = cv.clientHeight
  if (!w) return
  let width: number, height: number
  if ('bar' in art) { width = Math.max(75, R0(28 * w / Math.max(1, h))); height = 28 }
  else if (art.move === 'mini') { width = 46; height = 78 }
  else {
    const d = devicePixelRatio || 1, k = Math.max(1, Math.floor((Math.min(w / 148, h / 90) + .02) * d) / d || 1)
    width = Math.ceil(w / k); height = Math.max(94, Math.ceil(h / k))
  }
  if (cv.width !== width) cv.width = width
  if (cv.height !== height) cv.height = height
}

interface Live { art: Art; f: number; on: boolean; fps: number; last: number; end: number }
const live = new Map<HTMLCanvasElement, Live>()
let seen: IntersectionObserver | undefined, sized: ResizeObserver | undefined, clock = 0

// One clock for every canvas. It sleeps while nothing on screen moves, and a hidden browser tab gets no frames at all.
function beat(t: number) {
  clock = 0
  const still = calm()
  let moving = false
  for (const [cv, l] of live) {
    if (!l.on || l.f >= l.end || (still && !('bar' in l.art))) continue
    moving = true
    const step = 1000 / l.fps
    if ('bar' in l.art) {
      if (t - l.last < step - 2) continue
      l.last = t
      l.f++
    } else {
      // Half a beat a step. Keep the fraction across refreshes, but never skip a pose after a slow frame or a pause.
      if (!l.last) l.last = t
      if (t - l.last < step - .01) continue
      l.last = Math.max(l.last + step, t - step / 2)
      l.f += .5
    }
    paint(cv, l.art, l.f)
  }
  if (moving) wake()
}
const wake = () => { clock ||= requestAnimationFrame(beat) }

/** Draws `art` on the canvas and keeps it moving until the returned function is called. */
export function animate(cv: HTMLCanvasElement, art: Art): () => void {
  if ('move' in art) art = { move: TOPIC_MOVES[art.move] ?? art.move }
  const bar = 'bar' in art, still = calm()
  const f = 'bar' in art ? 0 : still ? STILL[art.move] ?? 4 : 0
  // The bar rolls for two seconds at 25 frames a second, then stays where it is.
  const rolls = 'bar' in art && art.bar.from !== art.bar.at && !still
  live.set(cv, { art, f, on: true, fps: bar ? 25 : FPS * 2, last: 0, end: bar ? (rolls ? 48 : 0) : Infinity })
  seen ??= new IntersectionObserver(list => {
    for (const { target, isIntersecting } of list) {
      const l = live.get(target as HTMLCanvasElement)
      if (l) {
        l.on = isIntersecting
        if (!isIntersecting && 'move' in l.art) l.last = 0
      }
    }
    wake()
  })
  sized ??= new ResizeObserver(list => {
    for (const { target } of list) {
      const cv = target as HTMLCanvasElement, l = live.get(cv)
      if (l) { fit(cv, l.art); paint(cv, l.art, l.f) }
    }
  })
  fit(cv, art); paint(cv, art, f)
  seen.observe(cv); sized.observe(cv); wake()
  return () => { live.delete(cv); seen?.unobserve(cv); sized?.unobserve(cv) }
}
