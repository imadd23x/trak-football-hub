"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FocusEvent, KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject, WheelEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, usePresence, useReducedMotion, useTransform } from "motion/react";
import { X } from "lucide-react";
import { motionTokens } from "../lib/motion-tokens";
import { useSideMenuScreen } from "@/lib/side-menu-screen";
import { useTranslation } from "@/lib/i18n";
import styles from "./bottom-sheet.module.css";

/**
 * A sheet that rises from the bottom edge and rests at one or more heights (detents).
 * Use it for secondary tasks where a peek is useful before committing to the full view: trip details, share options, filters.
 * Use a dialog when the decision must interrupt, and a drawer for side panels on wide layouts.
 */
export interface BottomSheetProps {
  /** The control that opens the sheet, usually a button. Focus returns to it when the sheet closes. */
  trigger?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description?: string;
  /** Trak (TRAK-182): a short line at the top right, before Close (an event's date). */
  aside?: ReactNode;
  /** Resting heights as fractions of the viewport height. The sheet opens at `initialDetent` and never grows past the largest. */
  detents?: number[];
  /** Index into the sorted detents the sheet opens at. Defaults to the smallest. */
  initialDetent?: number;
  onDetentChange?: (index: number) => void;
  closeLabel?: string;
  className?: string;
  /** Trak (TRAK-404, Kostas 10 Nov): up to 64rem wide instead of 36rem (42rem as a laptop card), for a sheet with a picture beside its text. */
  wide?: boolean;
  /** Trak (TRAK-881, Imad 17 Dec): a 520 px card on a laptop, for a short list or form; a phone's sheet doesn't change. */
  narrow?: boolean;
  /** Trak (TRAK-1070, Imad 29 Dec): a card in the middle of the screen on a phone too, for a moment to stop at (a badge
   *  earned), not a list or a form. Its detents don't apply. */
  centred?: boolean;
  /** Trak (TRAK-650): where focus goes back when a sheet opened without a `trigger` closes. Radix only returns it to a Trigger. */
  returnFocusTo?: RefObject<HTMLElement | null>;
  /** Trak (TRAK-696): focus goes to the title when it opens, as a detail at its own link does (R6), not to the whole sheet. */
  focusTitle?: boolean;
  /** Trak (TRAK-712): for a short form with a date or time picker. On a laptop the card sits near the top of the screen,
   *  still centred across, and clips nothing, so a picker opens below its field, over the card's edge. A phone's sheet
   *  doesn't change. */
  roomForPickers?: boolean;
  /** Trak (TRAK-1083): opened over a layer that fills the screen (a report's story), so it sits on that layer's level. */
  overScreen?: boolean;
  children: ReactNode;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** Trak (TRAK-1070, Imad 29 Dec): true where every pop-up is the centred card, as on a laptop: a player's tablet held
 *  upright (PlayerFrame). There it is as wide as the page, 640 px. */
export const CentredPopUps = createContext(false);

/** Trak (TRAK-650): on close, focus goes to `returnFocusTo` instead of the page's body. */
const giveFocusBack = (returnFocusTo?: RefObject<HTMLElement | null>) =>
  returnFocusTo ? (event: Event) => { event.preventDefault(); returnFocusTo.current?.focus({ preventScroll: true }); } : undefined;

/** On open, focus goes to the sheet or card itself, or with `focusTitle` (TRAK-696) to its title. */
const takeFocus = (box: RefObject<HTMLElement | null>, title: RefObject<HTMLElement | null>, focusTitle?: boolean) =>
  (event: Event) => { event.preventDefault(); (focusTitle ? title : box).current?.focus({ preventScroll: true }); };

/** Trak (TRAK-712): Escape inside a date or time picker's panel closes that panel only, not the pop-up around it. */
const pickerTakesEscape = (event: globalThis.KeyboardEvent) => {
  if ((event.target as Element | null)?.closest?.('[role="listbox"], [role="dialog"]:not([data-card]), [aria-haspopup][aria-expanded="true"]')) event.preventDefault();
};

/** Trak (TRAK-717): Radix gives Escape only to the top layer, and a pop-up becomes a layer one render after it opens.
 *  An Escape in that moment reached nobody and left the pop-up open. One that no layer took (none prevented it, as a
 *  layer does when it closes, and a picker's panel does when it keeps Escape) closes this pop-up. */
const escapeNobodyTook = (dismiss: () => void) => (event: KeyboardEvent) => {
  if (event.key !== "Escape" || event.defaultPrevented) return;
  event.preventDefault();
  dismiss();
};

type Stop = number | "closed";
type Drag = { startY: number; origin: number; from: number; moved: boolean; samples: { t: number; y: number }[] };

/** Extra surface below the viewport, so an upward stretch never shows a gap under the sheet. */
const EXTENSION = 160;
/** Enough travel below the edge to hide the floating shadow as well as the sheet. */
const CLOSED_GAP = 40;
/** How far a release coasts, in seconds of its velocity, before the nearest detent is chosen. */
const PROJECTION = .2;
/** A release faster than this (px/s) always moves at least one detent in its direction. */
const FLICK = 320;
/** The limit an upward stretch approaches past the tallest detent. */
const STRETCH = 120;
/** How much of the full dim remains at the smallest detent. */
const LOW_DIM = .78;

const settle = motionTokens.spring.smooth;
/** Leaving is shorter than arriving; a flick keeps its velocity through the same spring. */
const leave = { ...motionTokens.spring.smooth, visualDuration: .3 };
const fade = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] as [number, number, number, number] };

/** iOS-style resistance: follows the finger at first, then approaches STRETCH. */
const rubber = (distance: number) => (1 - 1 / (distance * .55 / STRETCH + 1)) * STRETCH;
const unrubber = (stretch: number) => (1 / (1 - Math.min(stretch, STRETCH - 1) / STRETCH) - 1) * STRETCH / .55;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function velocityOf(samples: Drag["samples"], now: number) {
  const recent = samples.filter(sample => now - sample.t <= 80);
  const first = recent[0], last = recent[recent.length - 1];
  // A pause before letting go drops the momentum, so a slow, deliberate release settles where it is.
  if (!first || !last || last === first || now - last.t > 60) return 0;
  return (last.y - first.y) / ((last.t - first.t) / 1000);
}

export function BottomSheet({ trigger, open: openProp, defaultOpen = false, onOpenChange, centred = false, closeLabel, ...rest }: BottomSheetProps) {
  // Trak (TRAK-1101): the × is named in the language showing unless the screen passes its own name.
  const { t } = useTranslation();
  const props = { ...rest, closeLabel: closeLabel ?? t("coachSchedule:close") };
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  }, [openProp, onOpenChange]);
  const dismiss = useCallback(() => setOpen(false), [setOpen]);
  // Trak (TRAK-450, 11 Nov walk-through): on a laptop a pop-up is a card in the middle of the screen, one width and
  // one set of margins for all of them, that grows open in place instead of rising from the bottom edge. Phones keep the sheet.
  // TRAK-1027: it keeps the shape it opened with until it closes. A tablet turned would swap one for the other and build
  // the contents again, losing a reason picked or words typed.
  const laptop = useSideMenuScreen(), tablet = useContext(CentredPopUps);
  const middle = laptop || tablet || centred;
  const [shape, setShape] = useState({ open, card: middle });
  if (shape.open !== open) setShape({ open, card: middle });
  const card = shape.card;
  return <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
    {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
    {/* The sheet stays mounted while it leaves, so a close can be caught and reversed mid-flight. */}
    <AnimatePresence>{open && <DialogPrimitive.Portal key="sheet" forceMount>
      {card ? <Card {...props} onDismiss={dismiss} /> : <Sheet {...props} onDismiss={dismiss} />}
    </DialogPrimitive.Portal>}</AnimatePresence>
  </DialogPrimitive.Root>;
}

type CardProps = Omit<BottomSheetProps, "trigger" | "open" | "defaultOpen" | "onOpenChange" | "centred" | "detents" | "initialDetent" | "onDetentChange"> & { onDismiss: () => void };

/** Trak (TRAK-450): the laptop's pop-up. Escape and Close shut it; focus goes back to whatever opened it (Radix). */
function Card({ title, description, aside, closeLabel, className, wide = false, narrow = false, returnFocusTo, focusTitle, roomForPickers = false, overScreen = false, children, onDismiss }: CardProps) {
  const reduced = useReducedMotion() ?? false;
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // As the sheet: a hairline under the header once the content scrolls under it.
  useEffect(() => {
    const body = bodyRef.current, card = cardRef.current;
    if (!body || !card) return;
    const update = () => card.toggleAttribute("data-scrolled", body.scrollTop > 1);
    body.addEventListener("scroll", update, { passive: true });
    return () => body.removeEventListener("scroll", update);
  }, []);
  // Trak (TRAK-807): a short form keeps room for its pickers (nothing clips, so a calendar opens over the card's edge).
  // Once it is taller than the screen (New event with Repeats weekly on a short laptop) it would run off the bottom with
  // nothing to scroll, as the dialog keeps the wheel inside the card: it then scrolls inside, as a tall form does, and
  // its pickers fit within that scroll area (side-with-room). Measured from the content, so the switch doesn't flicker.
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const body = bodyRef.current, card = cardRef.current;
    if (!roomForPickers || !body || !card) return;
    const check = () => {
      const header = card.firstElementChild as HTMLElement | null;
      const top = Math.min(96, Math.max(32, window.innerHeight * .1));
      setFits((header?.offsetHeight ?? 0) + body.scrollHeight + 2 + top + 32 <= window.innerHeight);
    };
    check();
    const resized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    for (const child of Array.from(body.children)) resized?.observe(child);
    window.addEventListener("resize", check);
    return () => { resized?.disconnect(); window.removeEventListener("resize", check); };
  }, [roomForPickers, children]);
  const grow = reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 };
  const small = reduced ? { opacity: 0 } : { opacity: 0, scale: .96, y: 8 };
  return <>
    <DialogPrimitive.Overlay asChild forceMount>
      <motion.div className={cx(styles.overlay, overScreen && styles.overScreen)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade} />
    </DialogPrimitive.Overlay>
    <div className={cx(styles.cardFrame, overScreen && styles.overScreen)} data-room-for-pickers={(roomForPickers && fits) || undefined}>
      <DialogPrimitive.Content
        asChild
        forceMount
        {...(description ? {} : { "aria-describedby": undefined })}
        onOpenAutoFocus={takeFocus(cardRef, titleRef, focusTitle)}
        onCloseAutoFocus={giveFocusBack(returnFocusTo)}
        onEscapeKeyDown={pickerTakesEscape}
        onKeyDown={escapeNobodyTook(onDismiss)}
      >
        <motion.div ref={cardRef} className={[styles.card, wide ? styles.wide : narrow ? styles.narrow : undefined, className].filter(Boolean).join(" ")}
          initial={small} animate={grow} exit={small} transition={reduced ? fade : settle} data-card="">
          <div className={styles.cardHeader}>
            <div className={styles.headRow}>
              <div className={styles.headText}>
                <DialogPrimitive.Title ref={titleRef} tabIndex={focusTitle ? -1 : undefined} className={styles.title}>{title}</DialogPrimitive.Title>
                {description ? <DialogPrimitive.Description className={styles.description}>{description}</DialogPrimitive.Description> : null}
              </div>
              {aside ? <div className={styles.aside}>{aside}</div> : null}
              <DialogPrimitive.Close className={styles.close} aria-label={closeLabel}>
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>
          <div ref={bodyRef} className={styles.cardBody}>{children}</div>
        </motion.div>
      </DialogPrimitive.Content>
    </div>
  </>;
}

function Sheet({ title, description, aside, detents = [.45, .92], initialDetent = 0, onDetentChange, closeLabel, className, wide = false, returnFocusTo, focusTitle, overScreen = false, children, onDismiss }: Omit<BottomSheetProps, "trigger" | "open" | "defaultOpen" | "onOpenChange"> & { onDismiss: () => void }) {
  const [isPresent, safeToRemove] = usePresence();
  const { t } = useTranslation();
  const reduced = useReducedMotion() ?? false;
  const detentKey = detents.join(",");
  const stops = useMemo(() => detentKey.split(",").map(Number).filter(stop => stop > 0).sort((a, b) => a - b), [detentKey]);
  const top = stops.length - 1;
  const [detent, setDetent] = useState(() => clamp(Math.round(initialDetent), 0, top));
  const [announcement, setAnnouncement] = useState("");
  const sheetRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** Offset of the sheet below its tallest detent, in px. Starts far below the fold so the first frame never flashes. */
  const y = useMotionValue(4000);
  const height = useMotionValue(0);
  const presence = useMotionValue(1);
  const detentRef = useRef(detent);
  const aim = useRef<Stop>(detent);
  const drag = useRef<Drag | null>(null);
  const arrive = useRef<(() => void) | undefined>(undefined);
  const suppressClick = useRef(false);
  const mounted = useRef(false);
  /** When the sheet last started entering or leaving, so a press that began while it was leaving never dismisses it once it is reopened. */
  const presenceChange = useRef({ present: isPresent, at: 0 });
  useLayoutEffect(() => { presenceChange.current = { present: isPresent, at: performance.now() }; }, [isPresent]);

  const offset = useCallback((stop: Stop) => {
    const full = height.get();
    return stop === "closed" ? full + CLOSED_GAP : full * (1 - stops[stop]! / stops[top]!);
  }, [height, stops, top]);

  // The backdrop is a function of where the sheet is, so it darkens and clears with a drag instead of on a timer.
  const backdrop = useTransform([y, height, presence], ([offsetY = 0, full = 0, shown = 0]: number[]) => {
    if (!full) return 0;
    const low = full * (1 - stops[0]! / stops[top]!), closed = full + CLOSED_GAP;
    const dim = offsetY <= low ? 1 - (1 - LOW_DIM) * (low ? offsetY / low : 0) : LOW_DIM * (1 - (offsetY - low) / (closed - low));
    return clamp(dim, 0, 1) * shown;
  });

  // Every move retargets the one motion value from wherever it is. A new target drops the previous arrival callback.
  const go = useCallback((stop: Stop, velocity?: number, onArrive?: () => void) => {
    aim.current = stop;
    arrive.current = onArrive;
    const target = offset(stop);
    const done = () => { const callback = arrive.current; arrive.current = undefined; callback?.(); };
    if (reduced) { y.jump(target); done(); return; }
    animate(y, target, { ...(stop === "closed" ? leave : settle), ...(velocity === undefined ? {} : { velocity }), onComplete: done });
  }, [offset, reduced, y]);

  const rest = useCallback((stop: number, velocity?: number) => {
    if (stop !== detentRef.current) {
      detentRef.current = stop;
      setDetent(stop);
      onDetentChange?.(stop);
      // Trak (TRAK-1103): in the language showing, as the × is (TRAK-1101).
      setAnnouncement(stop === top ? t("nav:sheetExpanded") : stop === 0 ? t("nav:sheetCollapsed") : t("nav:sheetAtPercent", { percent: Math.round(stops[stop]! * 100) }));
    }
    // Collapsing takes the content back to its start, so the peek always shows the top of it.
    const body = bodyRef.current;
    if (stop !== top && body && body.scrollTop > 0) body.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    go(stop, velocity);
  }, [go, onDetentChange, reduced, stops, t, top]);

  // Enter, leave, and a reopen caught mid-exit all retarget the same motion value from wherever it is.
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (!mounted.current) {
      mounted.current = true;
      height.set(sheet.offsetHeight - EXTENSION);
      y.jump(offset("closed"));
      if (reduced) { y.jump(offset(detentRef.current)); presence.jump(0); }
    }
    if (isPresent) {
      if (reduced) { y.jump(offset(detentRef.current)); animate(presence, 1, fade); return; }
      presence.jump(1);
      go(detentRef.current);
      return;
    }
    if (reduced) { animate(presence, 0, { ...fade, onComplete: safeToRemove }); return; }
    // A flick has already started the exit with its own velocity; only the unmount waits for it.
    if (aim.current === "closed" && y.isAnimating()) arrive.current = safeToRemove;
    else go("closed", undefined, safeToRemove);
  }, [go, height, isPresent, offset, presence, reduced, safeToRemove, y]);

  // A viewport change (rotation, the mobile toolbar) moves every detent. Keep the sheet on its detent, retargeting any flight.
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const next = sheet.offsetHeight - EXTENSION;
      if (next === height.get()) return;
      height.set(next);
      const stop = aim.current;
      if (drag.current || stop === "closed") return;
      if (y.isAnimating()) go(stop); else y.jump(offset(stop));
    });
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [go, height, offset, y]);

  const beginDrag = useCallback((clientY: number, time: number) => {
    // Catch the sheet where it is, even mid-flight; an overstretched sheet converts back to finger distance so nothing jumps.
    y.stop();
    const current = y.get();
    drag.current = { startY: clientY, origin: current < 0 ? -unrubber(-current) : current, from: detentRef.current, moved: false, samples: [{ t: time, y: clientY }] };
  }, [y]);

  const moveDrag = useCallback((clientY: number, time: number) => {
    const state = drag.current;
    if (!state) return;
    const delta = clientY - state.startY;
    if (!state.moved) {
      if (Math.abs(delta) < 3) return;
      state.moved = true;
      sheetRef.current?.setAttribute("data-dragging", "");
    }
    const raw = state.origin + delta;
    // Down follows the finger 1:1 so it can dismiss; up past the tallest detent resists like a rubber band.
    y.set(raw < 0 ? -rubber(-raw) : raw);
    state.samples.push({ t: time, y: clientY });
    if (state.samples.length > 12) state.samples.shift();
  }, [y]);

  const endDrag = useCallback((time: number) => {
    const state = drag.current;
    drag.current = null;
    sheetRef.current?.removeAttribute("data-dragging");
    if (!state) return;
    if (!state.moved) { const stop = aim.current; if (stop !== "closed") go(stop); return; }
    suppressClick.current = true;
    const current = y.get();
    // A stretched sheet springs back without the finger's speed, so it never launches past the stretch.
    const velocity = current < 0 ? 0 : velocityOf(state.samples, time);
    const projected = current + velocity * PROJECTION;
    const candidates: Stop[] = [...stops.map((_, index) => index), "closed"];
    let target = candidates.reduce((best, stop) => Math.abs(offset(stop) - projected) < Math.abs(offset(best) - projected) ? stop : best);
    // A quick flick always travels at least one detent, and a flick down from the smallest one closes the sheet.
    if (Math.abs(velocity) > FLICK && target === state.from) target = velocity < 0 ? Math.min(state.from + 1, top) : state.from === 0 ? "closed" : state.from - 1;
    // The exit starts in this frame with the finger's velocity; closing the dialog only waits for it to land.
    if (target === "closed") { if (!reduced) go("closed", velocity); onDismiss(); return; }
    rest(target, velocity);
  }, [go, offset, onDismiss, reduced, rest, stops, top, y]);

  // Touch drags on the content move the sheet until it is fully open; once open, the content scrolls and a pull down from its top moves the sheet again.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let gesture: { x: number; y: number; mode: "pending" | "sheet" | "native" } | null = null;
    const start = (event: TouchEvent) => {
      const touch = event.touches[0];
      gesture = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, mode: "pending" } : null;
    };
    const move = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!gesture || !touch || event.touches.length !== 1) return;
      const dx = touch.clientX - gesture.x, dy = touch.clientY - gesture.y;
      if (gesture.mode === "pending") {
        const expanded = detentRef.current === top;
        if (expanded) {
          const scrollable = body.scrollHeight > body.clientHeight + 1;
          gesture.mode = Math.abs(dy) >= Math.abs(dx) && (!scrollable || (body.scrollTop <= 0 && dy > 0)) ? "sheet" : "native";
        } else {
          if (Math.hypot(dx, dy) < 4) return;
          gesture.mode = Math.abs(dy) >= Math.abs(dx) ? "sheet" : "native";
        }
        if (gesture.mode === "sheet") beginDrag(touch.clientY, event.timeStamp);
      }
      if (gesture.mode !== "sheet") return;
      if (event.cancelable) event.preventDefault();
      moveDrag(touch.clientY, event.timeStamp);
    };
    const end = (event: TouchEvent) => {
      if (gesture?.mode === "sheet") endDrag(event.timeStamp);
      gesture = null;
    };
    body.addEventListener("touchstart", start, { passive: true });
    body.addEventListener("touchmove", move, { passive: false });
    body.addEventListener("touchend", end);
    body.addEventListener("touchcancel", end);
    return () => {
      body.removeEventListener("touchstart", start);
      body.removeEventListener("touchmove", move);
      body.removeEventListener("touchend", end);
      body.removeEventListener("touchcancel", end);
    };
  }, [beginDrag, endDrag, moveDrag, top]);

  // The scroll hairline under the header is toggled on the element directly, so scrolling never re-renders.
  useEffect(() => {
    const body = bodyRef.current, sheet = sheetRef.current;
    if (!body || !sheet) return;
    const update = () => sheet.toggleAttribute("data-scrolled", body.scrollTop > 1);
    body.addEventListener("scroll", update, { passive: true });
    return () => body.removeEventListener("scroll", update);
  }, []);

  function headerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target instanceof Element ? event.target : null;
    if (event.button !== 0 || !event.isPrimary) return;
    if (target?.closest("button, a, input, select, textarea, [role='button']") && !target.closest("[data-grabber]")) return;
    beginDrag(event.clientY, event.timeStamp);
    // Moves arrive once per frame, so a fast flick can leave the header before its first move lands.
    // Until the header captures the pointer, the window follows it; once captured, the header's own handlers take over.
    const header = event.currentTarget, id = event.pointerId;
    const outside = (next: PointerEvent) => next.pointerId === id && !(next.target instanceof Node && header.contains(next.target));
    const move = (next: PointerEvent) => {
      if (!outside(next) || !drag.current) return;
      moveDrag(next.clientY, next.timeStamp);
      if (drag.current?.moved && !header.hasPointerCapture(id)) { try { header.setPointerCapture(id); } catch { /* The pointer is already gone. */ } }
    };
    const up = (next: PointerEvent) => {
      if (next.pointerId !== id) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (outside(next)) endDrag(next.timeStamp);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  // Capture only once the pointer has really moved, so a plain click still lands on the grabber button.
  function headerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    if (event.pointerType === "mouse" && event.buttons === 0) { endDrag(event.timeStamp); return; }
    moveDrag(event.clientY, event.timeStamp);
    if (drag.current.moved && !event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
  }
  function headerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    endDrag(event.timeStamp);
  }

  function grabberClick() {
    if (suppressClick.current) { suppressClick.current = false; return; }
    rest(detentRef.current === top ? 0 : top);
  }
  function grabberKey(event: KeyboardEvent<HTMLButtonElement>) {
    const current = detentRef.current;
    const next = event.key === "ArrowUp" ? Math.min(current + 1, top) : event.key === "ArrowDown" ? Math.max(current - 1, 0) : event.key === "Home" ? top : event.key === "End" ? 0 : null;
    if (next === null) return;
    event.preventDefault();
    rest(next);
  }

  // Scrolling or tabbing into content that is still below the fold opens the sheet the rest of the way.
  function bodyWheel(event: WheelEvent<HTMLDivElement>) {
    if (detentRef.current !== top && event.deltaY > 4 && !drag.current) rest(top);
  }
  function bodyFocus(event: FocusEvent<HTMLDivElement>) {
    if (detentRef.current === top || !(event.target instanceof Element)) return;
    if (event.target.getBoundingClientRect().bottom > window.innerHeight - 8) rest(top);
  }

  // With focus on the sheet or its content, reading keys open the sheet first and then scroll the content.
  function sheetKey(event: KeyboardEvent<HTMLDivElement>) {
    escapeNobodyTook(onDismiss)(event);
    if (event.key === "Escape") return;
    const body = bodyRef.current;
    if (!body || (event.target !== event.currentTarget && event.target !== body)) return;
    const down = event.key === "ArrowDown" || event.key === "PageDown" || (event.key === " " && !event.shiftKey);
    const up = event.key === "ArrowUp" || event.key === "PageUp" || (event.key === " " && event.shiftKey);
    if (!down && !up) return;
    event.preventDefault();
    if (down && detentRef.current !== top) { rest(top); return; }
    const step = event.key.startsWith("Arrow") ? 48 : body.clientHeight * .85;
    body.scrollBy({ top: down ? step : -step, behavior: reduced ? "auto" : "smooth" });
  }

  const expanded = detent === top;
  const style = { y, opacity: presence, "--sheet-max": stops[top], "--sheet-extension": `${EXTENSION}px` } as unknown as CSSProperties;

  return <>
    <DialogPrimitive.Overlay asChild forceMount>
      <motion.div className={cx(styles.overlay, overScreen && styles.overScreen)} style={{ opacity: backdrop }} />
    </DialogPrimitive.Overlay>
    <DialogPrimitive.Content
      asChild
      forceMount
      {...(description ? {} : { "aria-describedby": undefined })}
      onOpenAutoFocus={takeFocus(sheetRef, titleRef, focusTitle)}
      onCloseAutoFocus={giveFocusBack(returnFocusTo)}
      // Radix waits for the click before treating a press as outside. A press on the trigger while the sheet leaves reopens it first, so that press must not close it again.
      onPointerDownOutside={event => { const { present, at } = presenceChange.current; if (!present || event.detail.originalEvent.timeStamp < at) event.preventDefault(); }}
    >
      <motion.div ref={sheetRef} className={cx(styles.sheet, wide && styles.wide, overScreen && styles.overScreen, className)} style={style} data-expanded={expanded ? "" : undefined} onKeyDown={sheetKey}>
        <div className={styles.header} onPointerDown={headerDown} onPointerMove={headerMove} onPointerUp={headerUp} onPointerCancel={headerUp}>
          <button type="button" className={styles.grabber} data-grabber="" aria-label={expanded ? t("nav:collapseSheet") : t("nav:expandSheet")} aria-expanded={expanded} onClick={grabberClick} onKeyDown={grabberKey}>
            <span className={styles.grabberBar} aria-hidden="true" />
          </button>
          <div className={styles.headRow}>
            <div className={styles.headText}>
              <DialogPrimitive.Title ref={titleRef} tabIndex={focusTitle ? -1 : undefined} className={styles.title}>{title}</DialogPrimitive.Title>
              {description ? <DialogPrimitive.Description className={styles.description}>{description}</DialogPrimitive.Description> : null}
            </div>
            {aside ? <div className={styles.aside}>{aside}</div> : null}
            <DialogPrimitive.Close className={styles.close} aria-label={closeLabel}>
              <X size={16} strokeWidth={1.75} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
        </div>
        <div ref={bodyRef} className={styles.body} onWheel={bodyWheel} onFocus={bodyFocus}>{children}</div>
        <span className={styles.srOnly} role="status" aria-live="polite">{announcement}</span>
      </motion.div>
    </DialogPrimitive.Content>
  </>;
}

export const BottomSheetClose = DialogPrimitive.Close;

export default BottomSheet;
