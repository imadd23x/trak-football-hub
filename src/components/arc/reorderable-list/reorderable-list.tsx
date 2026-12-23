"use client";

import { Button } from "../button/button";
import { useEffect, useRef, useState } from "react";
import { Check, GripVertical } from "lucide-react";
import { Reorder, useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import { motionTokens } from "../lib/motion-tokens";
import styles from "./reorderable-list.module.css";

/**
 * Arc's Reorderable list (free, MIT): rows put in order by dragging their handle, or with the up and down arrow keys on it.
 *
 * Adapted for Trak (TRAK-999): numbered rows in an `ol`, every word is the caller's, a row can carry a mark (`marked`),
 * a finished list has no handles (`locked`), the new place is said aloud after a key, and Lucide icons.
 */
export interface ReorderableListProps {
  /** Each row's key and words, in the order shown. */
  items: ReorderableItem[];
  onReorder: (items: ReorderableItem[]) => void;
  label: string;
  /** The handle's name: what it moves, where it is now, and how. */
  handleLabel: (item: ReorderableItem, place: number) => string;
  /** Said aloud after an arrow key moved a row. */
  placeLabel: (place: number) => string;
  /** The rows with a tick, and what the tick means. */
  marked?: ReadonlySet<string>;
  markLabel?: string;
  /** In its final order: nothing moves any more. */
  locked?: boolean;
}

export type ReorderableItem = { id: string; title: string };

const settle = { bounceStiffness: 1156, bounceDamping: 68 };

export function ReorderableList({ items, onReorder, label, handleLabel, placeLabel, marked, markLabel, locked = false }: ReorderableListProps) {
  const [moved, setMoved] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const handles = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (!moved) return;
    // Reordering moves DOM nodes, which can drop focus. Keep it on the handle that was moved.
    const handle = handles.current.get(moved);
    if (handle && document.activeElement !== handle) handle.focus();
    const timer = window.setTimeout(() => setMoved(null), 260);
    return () => window.clearTimeout(timer);
  }, [moved, items]);
  // The handles go when the list is final: the focus goes to the list, so it can be read in its order.
  useEffect(() => { if (locked) list.current?.focus({ preventScroll: true }); }, [locked]);
  function move(id: string, direction: -1 | 1) {
    const index = items.findIndex(item => item.id === id);
    const next = index + direction;
    if (next < 0 || next >= items.length) return;
    const copy = [...items];
    [copy[index], copy[next]] = [copy[next]!, copy[index]!];
    setMoved(id);
    setSaid(placeLabel(next + 1));
    onReorder(copy);
  }
  return <>
    <Reorder.Group as="ol" ref={list} tabIndex={-1} axis="y" values={items} onReorder={onReorder} className={styles.list} aria-label={label}>
      {items.map((item, index) => <Row key={item.id} item={item} place={index + 1} onMove={move} lifted={moved === item.id} locked={locked}
        mark={marked?.has(item.id) ? markLabel : undefined} handleLabel={handleLabel(item, index + 1)}
        handleRef={element => { if (element) handles.current.set(item.id, element); else handles.current.delete(item.id); }} />)}
    </Reorder.Group>
    <p className={styles.srOnly} aria-live="polite">{said}</p>
  </>;
}

function Row({ item, place, onMove, lifted, locked, mark, handleLabel, handleRef }: {
  item: ReorderableItem; place: number; onMove: (id: string, direction: -1 | 1) => void; lifted: boolean; locked: boolean;
  mark?: string; handleLabel: string; handleRef: (element: HTMLButtonElement | null) => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  // Show the active row before the drag threshold, even on a short press.
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => { window.removeEventListener("pointerup", release); window.removeEventListener("pointercancel", release); };
  }, [pressed]);
  const raised = dragging || lifted || pressed;
  // Reduced motion: the row still follows the pointer, but lands in its slot at once instead of gliding there.
  const y = useMotionValue(0);
  return <Reorder.Item value={item} dragControls={controls} dragListener={false} dragMomentum={false} dragTransition={settle} data-lifted={(raised && !locked) || undefined} data-marked={mark || locked ? "" : undefined}
    style={{ y }}
    onDragStart={() => setDragging(true)} onDragEnd={() => { setDragging(false); if (reduced) y.jump(0); }}
    transition={reduced ? { duration: 0 } : motionTokens.spring.smooth} className={styles.row}>
    <span className={styles.place}>{place}</span>
    <span className={styles.copy}>{item.title}</span>
    {mark && <span className={styles.mark}><Check size={18} aria-hidden="true" /><span className={styles.srOnly}>{mark}</span></span>}
    {!locked && <Button variant="ghost" size="sm" ref={handleRef} type="button" className={styles.handle} aria-label={handleLabel}
      onPointerDown={event => { if (event.button !== 0) return; setPressed(true); controls.start(event); }}
      onKeyDown={event => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); onMove(item.id, event.key === "ArrowUp" ? -1 : 1); } }}>
      <GripVertical size={18} aria-hidden="true" /></Button>}
  </Reorder.Item>;
}
