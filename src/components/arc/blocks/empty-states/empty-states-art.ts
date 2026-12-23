/**
 * Arc's free Empty states block (uiarc.dev, MIT), adapted for Trak: the geometry helpers are Arc's, unchanged; the
 * scenes are Trak's two, a pitch for Matches and a cone for Training (Imad, 23 Dec 2026). Every scene is drawn from the
 * same ten primitives, in the same paint order: two back tiles, one morphing body, four front tiles, two line accents
 * and one two-stroke mark. A scene only moves them, so the pitch can become the cone.
 */

export type SceneId = "match" | "training";
export type Kind = "tile" | "body" | "stroke" | "mark";
/** `geo` springs as one vector; `fx` holds opacity and how much of a stroke is drawn. */
export type Prim = { kind: Kind; geo: number[]; fx: [number, number]; tone: string };
export type Frame = { prims: Prim[] };

export const KINDS: Kind[] = ["tile", "tile", "body", "tile", "tile", "tile", "tile", "stroke", "stroke", "mark"];

type Pt = readonly [number, number];
type Seg = { len: number; at: (t: number) => Pt };

const N = 176, K = 40, M = 12;
const TAU = Math.PI * 2, RAD = Math.PI / 180;

const seg = (a: Pt, b: Pt): Seg => {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  return { len: Math.hypot(dx, dy), at: t => [a[0] + dx * t, a[1] + dy * t] };
};

/** Arcs always run clockwise on screen, from `from` to `to` in radians. */
function arc(c: Pt, r: number, from: number, to: number): Seg {
  let end = to;
  while (end < from - 1e-9) end += TAU;
  const span = end - from;
  return { len: span * r, at: t => [c[0] + r * Math.cos(from + span * t), c[1] + r * Math.sin(from + span * t)] };
}
const arcDeg = (c: Pt, r: number, from: number, to: number) => arc(c, r, from * RAD, to * RAD);
const polar = (c: Pt, r: number, deg: number): Pt => [c[0] + r * Math.cos(deg * RAD), c[1] + r * Math.sin(deg * RAD)];

/** Shares `n` points between segments by length. Every segment starts on a point, so sharp corners survive the resample. */
function allot(lens: number[], n: number) {
  const total = lens.reduce((sum, len) => sum + len, 0);
  if (total < 1e-6) return lens.map((_, i) => (i === 0 ? n : 0));
  const exact = lens.map(len => (len / total) * n);
  const counts = exact.map((value, i) => (lens[i]! > 1e-6 ? Math.max(1, Math.floor(value)) : 0));
  let sum = counts.reduce((a, b) => a + b, 0);
  while (sum < n) {
    let best = -1;
    for (let i = 0; i < counts.length; i++) if (lens[i]! > 1e-6 && (best < 0 || exact[i]! - counts[i]! > exact[best]! - counts[best]!)) best = i;
    counts[best]!++; sum++;
  }
  while (sum > n) {
    let best = -1;
    for (let i = 0; i < counts.length; i++) if (counts[i]! > 1 && (best < 0 || counts[i]! - exact[i]! > counts[best]! - exact[best]!)) best = i;
    counts[best]!--; sum--;
  }
  return counts;
}

function sample(segs: Seg[], n: number, open: boolean) {
  const counts = allot(segs.map(s => s.len), open ? n - 1 : n);
  const out: number[] = [];
  segs.forEach((s, i) => { for (let j = 0; j < counts[i]!; j++) { const [x, y] = s.at(j / counts[i]!); out.push(x, y); } });
  if (open) { const [x, y] = segs[segs.length - 1]!.at(1); out.push(x, y); }
  return out;
}

function rrect(x: number, y: number, w: number, h: number, r: number): Seg[] {
  return [
    seg([x + r, y], [x + w - r, y]), arcDeg([x + w - r, y + r], r, -90, 0),
    seg([x + w, y + r], [x + w, y + h - r]), arcDeg([x + w - r, y + h - r], r, 0, 90),
    seg([x + w - r, y + h], [x + r, y + h]), arcDeg([x + r, y + h - r], r, 90, 180),
    seg([x, y + h - r], [x, y + r]), arcDeg([x + r, y + r], r, 180, 270),
  ];
}

type TileOptions = { z?: number; o?: number };
const tile = (cx: number, cy: number, w: number, h: number, r: number, tone: string, { z = 1, o = 1 }: TileOptions = {}): Prim =>
  ({ kind: "tile", geo: [cx, cy, w, h, r, 0, 0, z], fx: [o, 1], tone });
const box = (x: number, y: number, w: number, h: number, r: number, tone: string, options?: TileOptions) => tile(x + w / 2, y + h / 2, w, h, r, tone, options);
const disc = (c: Pt, r: number, tone: string, options?: TileOptions) => tile(c[0], c[1], r * 2, r * 2, r, tone, options);
const body = (segs: Seg[], z: number): Prim => ({ kind: "body", geo: [...sample(segs, N, false), z], fx: [1, 1], tone: "outline" });
const line = (segs: Seg[], tone: string, { z = 1, o = 1, draw = 1 }: { z?: number; o?: number; draw?: number } = {}): Prim =>
  ({ kind: "stroke", geo: [...sample(segs, K, true), 0, z, z], fx: [o, draw], tone });
const rest = (p: Pt, z: number) => line([seg(p, p)], "outline", { z, o: 0, draw: 0 });
const mark = ([a, b]: [Seg[], Seg[]], tone: string, z: number): Prim =>
  ({ kind: "mark", geo: [...sample(a, M, true), ...sample(b, M, true), 0, z, z], fx: [1, 1], tone });

const plus = (c: Pt, h: number): [Seg[], Seg[]] => [[seg([c[0] - h, c[1]], [c[0] + h, c[1]])], [seg([c[0], c[1] - h], [c[0], c[1] + h])]];

/** A pitch from above: goals behind its ends, both penalty boxes, the centre circle and halfway line, and a plus. */
function match(): Frame {
  const badge: Pt = [258, 50];
  return {
    prims: [
      box(50, 96, 14, 32, 3, "outline", { z: .6 }), box(256, 96, 14, 32, 3, "outline", { z: .6 }),
      body(rrect(60, 48, 200, 128, 10), .6),
      box(60, 82, 34, 60, 3, "outline", { z: .6 }), box(226, 82, 34, 60, 3, "outline", { z: .6 }),
      disc([160, 112], 22, "outline", { z: .6 }),
      disc(badge, 16, "shade", { z: 1.5 }),
      line([seg([160, 48], [160, 176])], "outline", { z: .6 }),
      rest([160, 112], .6),
      mark(plus(badge, 6), "accent", 1.5),
    ],
  };
}

/** A training cone on its base, a flat marker either side, two bands across it, and a plus. */
function training(): Frame {
  const tip: Pt = [160, 58], r = 9, base = 152, half = 38;
  const left = polar(tip, r, 197), right = polar(tip, r, 343);
  const start: Pt = [left[0] + (tip[0] - half - left[0]) / 3, left[1] + (base - left[1]) / 3];
  /** Half the cone's width at height `y`, for the bands. */
  const across = (y: number) => right[0] - tip[0] + ((y - right[1]) / (base - right[1])) * (half - (right[0] - tip[0]));
  const band = (y: number) => [seg([tip[0] - across(y), y], [tip[0] + across(y), y])];
  const badge: Pt = [208, 70];
  return {
    prims: [
      // The pitch's goals tuck in behind the cone and fade, so the cone's body never shows them while it fades in.
      tile(160, 110, 30, 50, 10, "tuck", { z: .3, o: 0 }), tile(160, 110, 30, 50, 10, "tuck", { z: .3, o: 0 }),
      // The outline starts a third of the way down the left side, so the pitch's top edge lands on the tip, its right
      // edge on the right side and its bottom on the base: the morph turns into the cone instead of twisting.
      body([seg(start, left), arcDeg(tip, r, 197, 343), seg(right, [tip[0] + half, base]), seg([tip[0] + half, base], [tip[0] - half, base]), seg([tip[0] - half, base], start)], .7),
      box(102, 148, 116, 14, 7, "outline", { z: .7 }),
      box(58, 154, 28, 8, 4, "subtle", { z: .5 }), box(234, 154, 28, 8, 4, "subtle", { z: .5 }),
      disc(badge, 16, "shade", { z: 1.5 }),
      line(band(92), "outline", { z: .7 }),
      line(band(122), "outline", { z: .7 }),
      mark(plus(badge, 6), "accent", 1.5),
    ],
  };
}

/** Moves every point of a frame; used to center each scene in the view box. */
function move(frame: Frame, dx: number, dy: number): Frame {
  return {
    prims: frame.prims.map(p => {
      const geo = [...p.geo];
      if (p.kind === "tile") { geo[0]! += dx; geo[1]! += dy; }
      else for (let i = 0; i < geo.length - (p.kind === "body" ? 1 : 3); i += 2) { geo[i]! += dx; geo[i + 1]! += dy; }
      return { ...p, geo };
    }),
  };
}

function center(frame: Frame) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const p of frame.prims) {
    if (p.fx[0] < .01) continue;
    if (p.kind === "tile") { const [cx, cy, w, h] = p.geo as [number, number, number, number]; add(cx - w / 2, cy - h / 2); add(cx + w / 2, cy + h / 2); continue; }
    if (p.kind !== "body" && p.fx[1] < .01) continue;
    for (let i = 0; i < p.geo.length - (p.kind === "body" ? 1 : 3); i += 2) add(p.geo[i]!, p.geo[i + 1]!);
  }
  return [VIEW.width / 2 - (x0 + x1) / 2, VIEW.height / 2 - (y0 + y1) / 2] as const;
}

export const VIEW = { width: 320, height: 216 };

/** Every frame is computed once at load. */
export const FRAMES = Object.fromEntries((["match", "training"] as const).map(id => {
  const frame = id === "match" ? match() : training();
  return [id, move(frame, ...center(frame))];
})) as Record<SceneId, Frame>;

/** Trak: where a scene grows from when it is the first one seen. Each tile starts as a point at its own centre, the body a
 *  little smaller and clear, and the lines undrawn; then they spring into the scene as Arc's scenes do into each other. */
export function entering(frame: Frame): Frame {
  const [cx, cy] = [VIEW.width / 2, VIEW.height / 2];
  return {
    prims: frame.prims.map(p => {
      if (p.kind === "tile") return { ...p, geo: [p.geo[0]!, p.geo[1]!, 4, 4, 2, ...p.geo.slice(5)], fx: [0, 1] };
      if (p.kind === "body") return { ...p, geo: p.geo.map((v, i) => (i === p.geo.length - 1 ? v : (i % 2 ? cy : cx) + (v - (i % 2 ? cy : cx)) * .86)), fx: [0, 1] };
      return { ...p, fx: [p.fx[0], 0] };
    }),
  };
}

const fmt = (v: number) => String(Math.round(v * 100) / 100);

function tilePath(g: ArrayLike<number>, ox: number, oy: number) {
  const w = Math.max(0, g[2]!), h = Math.max(0, g[3]!);
  if (w < .05 || h < .05) return "";
  const r = Math.min(Math.max(0, g[4]!), w / 2, h / 2), tan = Math.tan(g[6]! * RAD), cos = Math.cos(g[5]! * RAD), sin = Math.sin(g[5]! * RAD);
  const px = g[0]! + ox * g[7]!, py = g[1]! + oy * g[7]!, hw = w / 2, hh = h / 2;
  const corners: [number, number, number][] = [[hw - r, -hh + r, -90], [hw - r, hh - r, 0], [-hw + r, hh - r, 90], [-hw + r, -hh + r, 180]];
  let d = "";
  for (const [cx, cy, start] of corners) {
    for (let s = 0; s <= 6; s++) {
      const a = (start + s * 15) * RAD, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a) + (cx + r * Math.cos(a)) * tan;
      d += `${d ? "L" : "M"}${fmt(x * cos - y * sin + px)} ${fmt(x * sin + y * cos + py)}`;
    }
  }
  return `${d}Z`;
}

function span(g: ArrayLike<number>, from: number, count: number) {
  let len = 0;
  for (let i = from + 1; i < from + count; i++) len += Math.hypot(g[2 * i]! - g[2 * i - 2]!, g[2 * i + 1]! - g[2 * i - 1]!);
  return len;
}

/** Draws the first `budget` units of a polyline. Each point drifts by its own depth, so a line can stretch between two layers. */
function trace(g: ArrayLike<number>, from: number, count: number, budget: number, ox: number, oy: number, z0: number, z1: number, total: number) {
  if (budget <= .05) return "";
  const at = (i: number): Pt => {
    const z = z0 + (z1 - z0) * (total > 1 ? (from + i) / (total - 1) : 0);
    return [g[2 * (from + i)]! + ox * z, g[2 * (from + i) + 1]! + oy * z];
  };
  let [px, py] = at(0), left = budget, d = `M${fmt(px)} ${fmt(py)}`;
  for (let i = 1; i < count; i++) {
    const [x, y] = at(i), len = Math.hypot(x - px, y - py);
    if (len >= left) { const u = len ? left / len : 0; return `${d}L${fmt(px + (x - px) * u)} ${fmt(py + (y - py) * u)}`; }
    left -= len; d += `L${fmt(x)} ${fmt(y)}`; px = x; py = y;
  }
  return d;
}

/** Turns a primitive's current vector into path data, plus a dash pattern for strokes. */
export function shapePath(kind: Kind, g: ArrayLike<number>, drawn: number, ox: number, oy: number): { d: string; dash: string } {
  if (kind === "tile") return { d: tilePath(g, ox, oy), dash: "none" };
  if (kind === "body") {
    const z = g[2 * N]!, dx = ox * z, dy = oy * z;
    let d = "";
    for (let i = 0; i < N; i++) d += `${i ? "L" : "M"}${fmt(g[2 * i]! + dx)} ${fmt(g[2 * i + 1]! + dy)}`;
    return { d: `${d}Z`, dash: "none" };
  }
  const draw = Math.min(1, Math.max(0, drawn)), count = (g.length - 3) / 2, gap = g[g.length - 3]!, z0 = g[g.length - 2]!, z1 = g[g.length - 1]!;
  const dash = gap > .2 ? `3 ${fmt(gap)}` : "none";
  if (kind === "stroke") return { d: trace(g, 0, count, draw * span(g, 0, count), ox, oy, z0, z1, count), dash };
  const first = span(g, 0, M), budget = draw * (first + span(g, M, M));
  return { d: trace(g, 0, M, Math.min(budget, first), ox, oy, z0, z1, 1) + trace(g, M, M, budget - first, ox, oy, z0, z1, 1), dash };
}
