"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { motionTokens } from "../../lib/motion-tokens";
import { FRAMES, KINDS, VIEW, entering, shapePath } from "./empty-states-art";
import type { Frame, SceneId } from "./empty-states-art";
import styles from "./empty-states.module.css";

/**
 * Arc's free Empty states block (uiarc.dev, MIT), adapted for Trak (Imad, 23 Dec 2026: Matches and Training show their
 * empty pages the same way). The spring engine is Arc's, unchanged. Trak's changes: one scene per page instead of Arc's
 * tabs, so Trak's own tabs do the switching: going from an empty Matches to an empty Training morphs the pitch into the
 * cone, as Arc's tabs morph one scene into the next, and a first visit grows the scene in. The title and the action come
 * from the page; Arc's simulated actions and its second line are left out (no helper lines, Imad 11 Nov).
 */

const DRIFT = 2.5;

const enter = [...motionTokens.ease.enter] as [number, number, number, number];

/** Motion's visualDuration and bounce, turned into stiffness and damping for the vector springs below. */
function springOf({ visualDuration, bounce }: { visualDuration: number; bounce: number }) {
  const root = (2 * Math.PI) / (visualDuration * 1.2);
  return { k: root * root, c: 2 * Math.min(1, Math.max(.05, 1 - bounce)) * root };
}
const MORPH = springOf(motionTokens.spring.morph), SMOOTH = springOf(motionTokens.spring.smooth), SWAY = { k: 90, c: 19 };

type Channel = { pos: Float64Array; vel: Float64Array; target: Float64Array; k: number; c: number; still: boolean };
const channel = (values: number[], spring: { k: number; c: number }): Channel =>
  ({ pos: Float64Array.from(values), vel: new Float64Array(values.length), target: Float64Array.from(values), ...spring, still: true });

/** Integrates one spring vector. A new target keeps the current velocity, so shapes retarget mid-flight without a hitch. */
function advance(ch: Channel, dt: number) {
  if (!ch.still) {
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps, { pos, vel, target, k, c } = ch;
    for (let s = 0; s < steps; s++) for (let i = 0; i < pos.length; i++) { vel[i]! += (-k * (pos[i]! - target[i]!) - c * vel[i]!) * h; pos[i]! += vel[i]! * h; }
    let settled = true;
    for (let i = 0; i < pos.length; i++) if (Math.abs(pos[i]! - target[i]!) > .004 || Math.abs(vel[i]!) > .02) { settled = false; break; }
    if (settled) { pos.set(target); vel.fill(0); ch.still = true; }
  }
  return !ch.still;
}

const pathsOf = (frame: Frame) => frame.prims.map((p, i) => ({ ...shapePath(KINDS[i]!, p.geo, p.fx[1], 0, 0), o: String(p.fx[0]) }));

/** One animation frame loop drives every shape through refs. It sleeps once everything has settled. */
function createEngine(nodes: SVGPathElement[], start: Frame) {
  const geo = start.prims.map(p => channel(p.geo, MORPH));
  const fx = start.prims.map(p => channel(p.fx, SMOOTH));
  const sway = channel([0, 0], SWAY);
  const written = pathsOf(start);
  let raf = 0, last = 0, parallax = false;

  const paint = () => {
    const ox = sway.pos[0]! * DRIFT, oy = sway.pos[1]! * DRIFT;
    nodes.forEach((node, i) => {
      const g = geo[i]!.pos, f = fx[i]!.pos, w = written[i]!;
      const { d, dash } = shapePath(KINDS[i]!, g, f[1]!, ox, oy);
      const o = String(Math.round(Math.min(1, Math.max(0, f[0]!)) * 1000) / 1000);
      if (d !== w.d) { node.setAttribute("d", d); w.d = d; }
      if (o !== w.o) { node.setAttribute("opacity", o); w.o = o; }
      if (dash !== w.dash) { node.setAttribute("stroke-dasharray", dash); w.dash = dash; }
    });
  };
  const tick = (time: number) => {
    raf = 0;
    const now = time / 1000, dt = last ? Math.min(.034, Math.max(0, now - last)) : 1 / 60;
    last = now;
    let busy = advance(sway, dt);
    for (let i = 0; i < geo.length; i++) busy = advance(geo[i]!, dt) || busy;
    for (let i = 0; i < fx.length; i++) busy = advance(fx[i]!, dt) || busy;
    paint();
    if (busy) raf = requestAnimationFrame(tick); else last = 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  const pointer = (x: number, y: number) => {
    sway.target.set(parallax ? [x, y] : [0, 0]);
    sway.still = false;
    kick();
  };

  return {
    pointer,
    go(next: Frame, reduced: boolean) {
      next.prims.forEach((p, i) => {
        for (const [ch, values] of [[geo[i]!, p.geo], [fx[i]!, p.fx]] as const) {
          ch.target.set(values);
          ch.still = reduced;
          if (reduced) { ch.pos.set(values); ch.vel.fill(0); }
        }
      });
      if (reduced) paint(); else kick();
    },
    setParallax(on: boolean) { parallax = on; if (!on) pointer(0, 0); },
    destroy() { if (raf) cancelAnimationFrame(raf); raf = 0; },
  };
}

/** Trak: the scene last shown, so the next empty page morphs out of it. */
let lastScene: SceneId | null = null;

export function EmptyScene({ scene, title, action }: { scene: SceneId; title: string; action?: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const [start] = useState(() => reduced ? FRAMES[scene] : lastScene && lastScene !== scene ? FRAMES[lastScene] : entering(FRAMES[scene]));
  const [initial] = useState(() => pathsOf(start));
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const engine = useRef<ReturnType<typeof createEngine> | null>(null);

  useEffect(() => {
    const nodes = paths.current.filter(Boolean) as SVGPathElement[];
    if (nodes.length !== KINDS.length) return;
    const instance = createEngine(nodes, start);
    engine.current = instance;
    return () => { instance.destroy(); engine.current = null; };
  }, [start]);

  useEffect(() => {
    const fine = typeof window !== "undefined" && window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
    engine.current?.setParallax(!!fine && !reduced);
  }, [reduced]);

  useEffect(() => {
    lastScene = scene;
    engine.current?.go(FRAMES[scene], reduced);
  }, [scene, reduced]);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    engine.current?.pointer(((event.clientX - rect.left) / rect.width - .5) * 2, ((event.clientY - rect.top) / rect.height - .5) * 2);
  }

  const frame = FRAMES[scene];
  const rise = (delay: number) => reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: motionTokens.duration.fast } }
    : { initial: { opacity: 0, y: 8, filter: `blur(${motionTokens.blur.soft}px)` }, animate: { opacity: 1, y: 0, filter: "blur(0px)" },
      transition: { duration: motionTokens.duration.standard, ease: enter, delay } };

  return (
    <div className={styles.root}>
      <div className={styles.panel}>
        <div className={styles.stage} onPointerMove={onPointerMove} onPointerLeave={() => engine.current?.pointer(0, 0)}>
          <svg className={styles.art} viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
            {initial.map((item, i) => (
              <path key={i} ref={node => { paths.current[i] = node; }} className={styles.shape} data-kind={KINDS[i]} data-tone={frame.prims[i]!.tone} d={item.d} opacity={item.o} strokeDasharray={item.dash} />
            ))}
          </svg>
        </div>
        <div className={styles.copy}>
          <motion.h2 key={title} className={styles.title} {...rise(.12)}>{title}</motion.h2>
          {action && <motion.div {...rise(.18)}>{action}</motion.div>}
        </div>
      </div>
    </div>
  );
}
