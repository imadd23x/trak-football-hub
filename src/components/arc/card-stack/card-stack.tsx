"use client";

import { Button } from "../button/button";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./card-stack.module.css";

export type CardDecision = "left" | "right";

/**
 * Arc's Card stack (free, MIT): a deck sorted one card at a time. Drag or flick the top card left or right, or use the
 * buttons and the arrow keys.
 *
 * Adapted for Trak (TRAK-999): no Undo and no Start over (a card can come back: add it to the end of `items` under a new
 * key), every word is the caller's, the caller says aloud what a decision did, a card knows whether it is on top
 * (`renderCard`'s second argument), a `note` between the deck and the buttons, and no `inert` (React 18 doesn't know it; nothing in a card takes focus).
 * The sides are two answers, neither of them the good one: the buttons carry an arrow each, not a tick and a cross, and
 * the stamps look alike (TRAK-1012). The deck fills the height it is given, and the caller may show the buttons somewhere
 * else (`placeButtons`), where the arrow keys still work (TRAK-1016).
 */
export interface CardStackProps<T> {
  /** The deck, top first. It may grow while it is being sorted; what was sorted stays in it. */
  items: T[];
  getKey: (item: T) => string;
  /** A short name for the card, for its accessible label. */
  getLabel: (item: T) => string;
  /** `up` is false while the card waits behind the top one. */
  renderCard: (item: T, up: boolean) => ReactNode;
  onDecide: (item: T, decision: CardDecision) => void;
  /** The name of each side, on the buttons and on the stamps that appear while dragging. */
  labels: { left: string; right: string };
  /** What the deck is and how to sort it. */
  label: string;
  /** In the deck's place once every card is sorted and the last one has gone. */
  empty?: ReactNode;
  /** Between the deck and the buttons: what the last decision did. It stays when the deck is done. */
  note?: ReactNode;
  /** Shows the two buttons in another place, such as a pinned row (a portal). They stay under the deck without it. */
  placeButtons?: (buttons: ReactNode) => ReactNode;
  className?: string;
}

type Point = { x: number; y: number };

/** Cards rendered in the stack. The last one waits invisibly one step behind and fades in as it rises. */
const VISIBLE = 4;
/** How far each card behind peeks out below the one in front, and how much smaller it is. */
const PEEK = 8;
const SHRINK = .05;
/** How far the cards behind rise while the top card is dragged away, in stack steps. */
const LIFT = .4;
/** Drag distance at which the cards behind have fully risen. */
const LIFT_DISTANCE = 160;
/** Degrees of rotation per pixel of horizontal travel. */
const ROTATE = .065;
/** A release faster than this (px/s) throws the card even when it has only moved a little. */
const FLICK = 500;

/** Vertical travel is not a decision, so past a small free zone it resists like a rubber band. */
const FREE_Y = 48;
const STRETCH_Y = 140;

const resistY = (raw: number) => {
  const distance = Math.abs(raw);
  return distance <= FREE_Y ? raw : Math.sign(raw) * (FREE_Y + (1 - 1 / ((distance - FREE_Y) * .55 / STRETCH_Y + 1)) * STRETCH_Y);
};
const unresistY = (shown: number) => {
  const distance = Math.abs(shown);
  if (distance <= FREE_Y) return shown;
  const stretch = Math.min(distance - FREE_Y, STRETCH_Y - 1);
  return Math.sign(shown) * (FREE_Y + (1 / (1 - stretch / STRETCH_Y) - 1) * STRETCH_Y / .55);
};
const clampUnit = (value: number) => Math.min(1, Math.max(0, value));
// motion: a thrown card's follow-through carries the gesture's velocity off screen, a physical effect
const throwSpring = motionTokens.spring.smooth;
const fadeOut = { duration: motionTokens.duration.standard, delay: motionTokens.duration.instant, ease: [...motionTokens.ease.standard] } as const;
const reducedFade = { duration: 0, ease: "linear" } as const;

function velocityOf(samples: { t: number; x: number; y: number }[], now: number): Point {
  const recent = samples.filter(sample => now - sample.t <= 80);
  const first = recent[0], last = recent[recent.length - 1];
  if (!first || !last || first === last || now - last.t > 60) return { x: 0, y: 0 };
  const seconds = (last.t - first.t) / 1000;
  return { x: (last.x - first.x) / seconds, y: (last.y - first.y) / seconds };
}

interface CardProps {
  id: string;
  depth: number;
  decision: CardDecision | null;
  interactive: boolean;
  zIndex: number;
  label: string;
  labels: { left: string; right: string };
  lift: MotionValue<number>;
  reduced: boolean;
  fling: (id: string) => Point | undefined;
  onRelease: (id: string, offset: Point, velocity: Point, width: number) => boolean;
  onGone: (id: string) => void;
  children: ReactNode;
}

function StackCard({ id, depth, decision, interactive, zIndex, label, labels, lift, reduced, fling, onRelease, onGone, children }: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const tilt = useMotionValue(1);
  const opacity = useMotionValue(1);
  const rotate = useTransform([x, tilt], ([offset = 0, sign = 0]: number[]) => offset * ROTATE * sign);
  // Depth springs toward its slot; while the top card is dragged away, the cards behind already start to rise.
  const depthTarget = useTransform(lift, value => depth - (depth > 0 ? value * LIFT : 0));
  const depthSpring = useSpring(depthTarget, motionTokens.spring.smooth);
  const shown = reduced ? depthTarget : depthSpring;
  const scale = useTransform(shown, value => 1 - value * SHRINK);
  const lower = useTransform(shown, value => value * PEEK);
  const presence = useTransform(shown, [VISIBLE - 2, VISIBLE - 1], [1, 0]);
  const shade = useTransform(shown, [0, 2], [0, 1]);
  const keep = useTransform(x, [16, 96], [0, 1]);
  const pass = useTransform(x, [-96, -16], [1, 0]);
  const drag = useRef<{ ox: number; oy: number; samples: { t: number; x: number; y: number }[] } | null>(null);

  // The top card reports how far it has travelled, so the stack behind responds to the drag and the throw.
  useEffect(() => {
    if (!interactive) return;
    const update = () => lift.set(clampUnit(Math.hypot(x.get(), y.get() * .5) / LIFT_DISTANCE));
    const offX = x.on("change", update), offY = y.on("change", update);
    return () => { offX(); offY(); };
  }, [interactive, lift, x, y]);

  useLayoutEffect(() => {
    if (!decision) return;
    // A key or button can decide the card mid-drag; the throw takes over from the finger.
    drag.current = null;
    cardRef.current?.removeAttribute("data-dragging");
    const direction = decision === "right" ? 1 : -1;
    const width = cardRef.current?.offsetWidth ?? 320;
    const cx = x.get(), cy = y.get();
    // Buttons and keys throw with a default flick; a drag keeps the finger's velocity.
    const velocity = fling(id) ?? { x: direction * 900, y: -120 };
    const speed = Math.hypot(velocity.x, velocity.y);
    // Leave along the flick when it heads the chosen way, otherwise along the drag, otherwise straight out.
    let ux = velocity.x, uy = velocity.y;
    if (speed < 200 || Math.sign(ux) !== direction) { ux = Math.abs(cx) > 8 ? cx : direction; uy = Math.abs(cx) > 8 ? cy * .5 : -.12; }
    const length = Math.hypot(ux, uy) || 1;
    ux /= length; uy /= length;
    if (Math.abs(ux) < .45) { ux = direction * .45; uy = Math.sign(uy || -1) * Math.sqrt(1 - .45 * .45); }
    // Far enough to clear a typical preview or card column; the fade finishes before the spring does.
    const reach = width * 1.6;
    if (reduced) { animate(opacity, 0, { ...reducedFade, onComplete: () => onGone(id) }); return; }
    animate(x, cx + ux * reach, { ...throwSpring, velocity: velocity.x });
    animate(y, cy + uy * reach, { ...throwSpring, velocity: velocity.y });
    animate(opacity, 0, { ...fadeOut, onComplete: () => onGone(id) });
    // Only the decision drives this effect; the rest is read once at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decision]);

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (!interactive || event.button !== 0 || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest("button, a, input, select, textarea, [role='button']")) return;
    x.stop(); y.stop();
    // Grabbing the top half tips the card the way the hand moves; grabbing the bottom half tips it the other way.
    if (Math.abs(x.get()) < 2) {
      const rect = event.currentTarget.getBoundingClientRect();
      tilt.set(event.clientY < rect.top + rect.height / 2 ? 1 : -1);
    }
    drag.current = { ox: event.clientX - x.get(), oy: event.clientY - unresistY(y.get()), samples: [{ t: event.timeStamp, x: event.clientX, y: event.clientY }] };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.setAttribute("data-dragging", "");
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || !interactive) return;
    x.set(event.clientX - state.ox);
    y.set(resistY(event.clientY - state.oy));
    state.samples.push({ t: event.timeStamp, x: event.clientX, y: event.clientY });
    if (state.samples.length > 12) state.samples.shift();
  }
  function up(event: ReactPointerEvent<HTMLDivElement>) {
    const state = drag.current;
    drag.current = null;
    event.currentTarget.removeAttribute("data-dragging");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!state || !interactive) return;
    const velocity = event.type === "pointercancel" ? { x: 0, y: 0 } : velocityOf(state.samples, event.timeStamp);
    if (onRelease(id, { x: x.get(), y: y.get() }, velocity, event.currentTarget.offsetWidth)) return;
    // Below the threshold the card springs home, keeping the release velocity so it settles instead of stopping dead.
    if (reduced) { x.jump(0); y.jump(0); return; }
    animate(x, 0, { ...motionTokens.spring.morph, velocity: velocity.x });
    animate(y, 0, { ...motionTokens.spring.morph, velocity: velocity.y });
  }

  const flying = decision !== null;
  return <motion.div className={styles.slot} style={{ zIndex, scale, y: lower, opacity: presence }} aria-hidden={interactive ? undefined : true}>
    <motion.div
      ref={cardRef}
      className={styles.card}
      style={{ x, y, rotate, opacity }}
      data-top={interactive ? "" : undefined}
      data-flying={flying ? "" : undefined}
      role={interactive ? "group" : undefined}
      aria-label={interactive ? label : undefined}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div className={styles.face}>
        {children}
        <motion.span className={styles.shade} style={{ opacity: shade }} aria-hidden="true" />
      </div>
      <motion.span className={styles.stamp} data-side="right" style={{ opacity: keep }} aria-hidden="true">{labels.right}</motion.span>
      <motion.span className={styles.stamp} data-side="left" style={{ opacity: pass }} aria-hidden="true">{labels.left}</motion.span>
    </motion.div>
  </motion.div>;
}

export function CardStack<T>({ items, getKey, getLabel, renderCard, onDecide, labels, label, empty, note, placeButtons, className }: CardStackProps<T>) {
  const reduced = !!useReducedMotion();
  const [position, setPosition] = useState(0);
  const [decided, setDecided] = useState<Record<string, CardDecision>>({});
  const [flying, setFlying] = useState<string[]>([]);
  const lift = useMotionValue(0);
  const flings = useRef(new Map<string, Point>());
  const top = items[position];

  function decide(decision: CardDecision) {
    if (!top) return;
    const key = getKey(top);
    lift.set(0);
    setPosition(position + 1);
    setDecided({ ...decided, [key]: decision });
    setFlying(current => [...current, key]);
    onDecide(top, decision);
  }

  function release(key: string, offset: Point, velocity: Point, width: number) {
    const direction = Math.sign(offset.x);
    if (!direction || !top || getKey(top) !== key) return false;
    const flick = Math.abs(velocity.x) > FLICK && Math.sign(velocity.x) === direction && Math.abs(offset.x) > 12;
    const far = Math.abs(offset.x) > Math.min(width * .35, 140) && !(Math.sign(velocity.x) === -direction && Math.abs(velocity.x) > 300);
    if (!flick && !far) return false;
    flings.current.set(key, velocity);
    decide(direction > 0 ? "right" : "left");
    return true;
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    // A key held down would sort the whole deck.
    if (!event.repeat) decide(event.key === "ArrowRight" ? "right" : "left");
  }

  const windowKeys = new Set(items.slice(position, position + VISIBLE).map(getKey));
  const rendered = items.filter(item => windowKeys.has(getKey(item)) || flying.includes(getKey(item)));

  const buttons = top && <div className={styles.controls}>
    <Button variant="secondary" size="lg" wrap type="button" onClick={() => decide("left")}><ArrowLeft size={16} aria-hidden="true" />{labels.left}</Button>
    <Button variant="secondary" size="lg" wrap type="button" onClick={() => decide("right")}>{labels.right}<ArrowRight size={16} aria-hidden="true" /></Button>
  </div>;

  // The arrow keys work from the deck and from the buttons.
  return <div className={[styles.root, className].filter(Boolean).join(" ")} onKeyDown={key}>
    <div className={styles.stage} role="group" aria-label={label} tabIndex={top ? 0 : undefined}>
      {rendered.map(item => {
        const id = getKey(item), decision = decided[id] ?? null;
        const depth = decision ? 0 : items.indexOf(item) - position;
        return <StackCard
          key={id}
          id={id}
          depth={depth}
          decision={decision}
          interactive={!decision && depth === 0}
          zIndex={decision ? 20 + flying.indexOf(id) : VISIBLE - depth}
          label={getLabel(item)}
          labels={labels}
          lift={lift}
          reduced={reduced}
          fling={cardKey => { const velocity = flings.current.get(cardKey); flings.current.delete(cardKey); return velocity; }}
          onRelease={release}
          onGone={cardKey => setFlying(current => current.filter(entry => entry !== cardKey))}
        >{renderCard(item, depth === 0)}</StackCard>;
      })}
      {!top && flying.length === 0 && empty}
    </div>
    {note}
    {buttons && (placeButtons ? placeButtons(buttons) : buttons)}
  </div>;
}
