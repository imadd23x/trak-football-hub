// Arc (uiarc.dev): the free Page header block (@uiarc/page-header), MIT, see ../../LICENSE; adapted for Trak below.
"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, ReactNode } from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Transition } from "motion/react";
import { Ellipsis } from "lucide-react";
import { Button } from "../../button/button";
import { SplitButton } from "../../split-button/split-button";
import { motionTokens } from "../../lib/motion-tokens";
import styles from "./page-header.module.css";

/* Trak (Imad, 6 Nov): the match page's header. Arc's block, with its sample project lifted into props:
   - The page keeps the window's scroll, so there is never a second scrollbar. Arc's block folds inside its own scroll
     box; in a window that scrolls, folding moves the page under the reader, and a short page flickers between folded
     and open. Here the top row and the tabs are pinned (`top`: below whatever is pinned above, a laptop's top bar),
     and the title and details scroll away under them. Once the title is gone, the top row trades the trail for the
     compact title, which goes back to the top.
   - Tabs switch without the sideways slide; the indicator still glides.
   - No toast: a failed action's `notice` is pinned under the tabs (role="alert") until the next change.
   - React 18: no boolean `inert` prop.
   - TRAK-878 (Imad, 17 Dec, 4a-13): folded on a phone, the main button becomes Arc's Split button and the folded actions sit
     under it, in place of a "…" beside it. `actionsAt="title"` puts the actions at the end of the title row and drops
     the top row: a laptop, where the frame's top bar holds the trail. Once the title row is under the pinned tabs, the
     actions come back at the end of the tabs (Imad, 18 Dec), so a coach far down the line-up can still save. */

/** Secondary actions fold into the overflow menu when the trail would get less room than this, and return with a little slack. */
const LEAD_MIN = 240;
const LEAD_RETURN = 272;

export type PageHeaderAction = { key: string; label: string; icon?: ReactNode; onSelect: () => void; loading?: boolean; disabled?: boolean };
export type PageHeaderTab = { value: string; label: string; extra?: ReactNode };
type MenuAction = PageHeaderAction & { separatorBefore?: boolean };

const still: Transition = { duration: 0 };
const blur = (px: number) => `blur(${px}px)`;
const inertUnless = (present: boolean) => (present ? {} : ({ inert: "" } as Record<string, string>));

/** The overflow button never scales: it anchors the menu. A shared highlight glides between items under the pointer. */
function OverflowMenu({ actions, reduce, label }: { actions: MenuAction[]; reduce: boolean; label: string }) {
  const [highlight, setHighlight] = useState<{ top: number; height: number; glide: boolean } | null>(null);
  const pointer = useRef(false);
  const clearTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(clearTimer.current), []);
  function onFocus(event: FocusEvent<HTMLDivElement>) {
    const item = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[role="menuitem"]') : null;
    window.clearTimeout(clearTimer.current);
    if (!item) { clearTimer.current = window.setTimeout(() => setHighlight(null), pointer.current ? 70 : 0); return; }
    const glide = pointer.current;
    setHighlight(current => ({ top: item.offsetTop, height: item.offsetHeight, glide: glide && current !== null }));
  }
  return <DropdownPrimitive.Root onOpenChange={open => { if (open) { window.clearTimeout(clearTimer.current); setHighlight(null); } }}>
    <DropdownPrimitive.Trigger asChild><Button variant="secondary" size="sm" className={styles.iconButton} aria-label={label}><Ellipsis size={17} strokeWidth={1.75} aria-hidden="true" /></Button></DropdownPrimitive.Trigger>
    <DropdownPrimitive.Portal>
      {/* Trak: the menu leaves the header's .arc scope in its portal, so it carries the theme itself. */}
      <DropdownPrimitive.Content className={`arc ${styles.menu}`} align="end" sideOffset={6} collisionPadding={12} loop onFocus={onFocus} onPointerMoveCapture={() => { pointer.current = true; }} onKeyDownCapture={() => { pointer.current = false; }}>
        <motion.span className={styles.highlight} aria-hidden="true" initial={false} animate={highlight ? { y: highlight.top, height: highlight.height, opacity: 1 } : { opacity: 0 }} transition={{ default: highlight?.glide && !reduce ? motionTokens.spring.snappy : still, opacity: { duration: reduce ? 0 : .08 } }} />
        {actions.map(action => <Fragment key={action.key}>
          {action.separatorBefore && <DropdownPrimitive.Separator className={styles.separator} />}
          <DropdownPrimitive.Item className={styles.item} disabled={action.disabled || action.loading} onSelect={action.onSelect}>{action.icon}{action.label}</DropdownPrimitive.Item>
        </Fragment>)}
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  </DropdownPrimitive.Root>;
}

function ActionButton({ action, variant }: { action: PageHeaderAction; variant?: "secondary" }) {
  return <Button variant={variant} size="sm" loading={action.loading} disabled={action.disabled} onClick={action.onSelect}>{action.icon}{action.label}</Button>;
}

/** A tab's panel. The header's tabs switch it; it unmounts while another tab is shown, as Radix does. Trak (TRAK-456):
 *  given `shown`, it stays mounted and is only hidden, so what's typed in it lives on while another tab is open. */
export function PageHeaderPanel({ value, shown, children }: { value: string; shown?: boolean; children: ReactNode }) {
  return <TabsPrimitive.Content value={value} className={styles.panel} {...(shown === undefined ? {} : { forceMount: true, hidden: !shown })}>{children}</TabsPrimitive.Content>;
}

export function PageHeader({ title, status, crumbs, details, primary, secondary = [], menu = [], onFold, actionsAt = "bar", moreLabel = "More actions", tabs = [], tabsLabel, value, onValueChange, notice, top = "0px", className, children }: {
  title: string;
  /** The status badge, beside the title and in the compact row. */
  status?: ReactNode;
  /** The trail, in the top row until the header is compact. */
  crumbs?: ReactNode;
  /** The row of details under the title. */
  details?: ReactNode;
  primary?: PageHeaderAction;
  /** Fold into the overflow menu when the top row runs out of room. */
  secondary?: PageHeaderAction[];
  /** Always in the overflow menu. */
  menu?: PageHeaderAction[];
  /** Told when the secondary actions fold into the menu or come back, as a folded action's label can't be seen. */
  onFold?: (folded: boolean) => void;
  /** Trak (TRAK-878): the top row ("bar"), or the end of the title row with no top row ("title"). */
  actionsAt?: "bar" | "title";
  /** The name of the menu of more actions, read out. */
  moreLabel?: string;
  tabs?: PageHeaderTab[];
  tabsLabel?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  /** What went wrong with the last action, pinned under the tabs until it's cleared. */
  notice?: string | null;
  /** How far down the header pins: the height of whatever is pinned above it. */
  top?: string;
  className?: string;
  /** PageHeaderPanel for each tab, or the page itself when there are no tabs. */
  children: ReactNode;
}) {
  const id = useId();
  const reduce = useReducedMotion() ?? false;
  const bar = useRef<HTMLDivElement>(null);
  const folded = useRef<HTMLDivElement>(null);
  const trailing = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const titleRow = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const tabRow = useRef<HTMLDivElement>(null);
  const hasTabs = tabs.length > 0;
  const [condensed, setCondensed] = useState(false);
  const [layout, setLayout] = useState({ measured: false, collapsed: false, animate: false });
  // Trak (TRAK-633): the top row's height. A page can drop the row (--ph-bar: 0px), even on one tab only, as a training's
  // Training plan tab does on a laptop; the compact title below then measures against the row as it is now.
  const [barHeight, setBarHeight] = useState<number | null>(null);

  // Only the header width is observed. The first measurement applies at once; later width changes fold the actions with a spring.
  // Trak (TRAK-878): the actions are read when the row resizes, as they move between the top row and the title row. The
  // actions are watched too: a main button that comes with a step (Review & share after the review step, which has none)
  // leaves the row's width as it was, and the row kept both buttons and squeezed the trail to a few letters.
  useEffect(() => {
    const row = bar.current;
    if (!row || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const fold = folded.current, fixed = trailing.current;
      if (!fold || !fixed) return;
      setBarHeight(row.offsetHeight);
      const room = row.clientWidth - fold.offsetWidth - fixed.offsetWidth - 16;
      setLayout(current => {
        const collapsed = current.measured && current.collapsed ? room < LEAD_RETURN : room < LEAD_MIN;
        return current.measured && current.collapsed === collapsed ? current : { measured: true, collapsed, animate: current.measured };
      });
    });
    for (const el of [row, folded.current, trailing.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [actionsAt]);

  useEffect(() => onFold?.(layout.collapsed), [layout.collapsed, onFold]);

  // Trak: compact once the title has scrolled under the pinned top row. Measured again whenever the row's height changes
  // (TRAK-633: measured once, a row that went from 56 px to none left the title "under" it at the top of the page, and
  // both titles showed on top of each other). With no row there is nowhere to put the compact title, so it never shows.
  // TRAK-878: with the actions in the title row, the line is the pinned tabs, and past it the actions sit at their end.
  useEffect(() => {
    const row = actionsAt === "title" ? tabRow.current : bar.current, heading = titleRow.current;
    if (!row || !heading || typeof IntersectionObserver === "undefined") return;
    if (row.offsetHeight === 0) { setCondensed(false); return; }
    const under = Math.round(parseFloat(getComputedStyle(row).top) + row.offsetHeight);
    const observer = new IntersectionObserver(([entry]) => {
      setCondensed(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? under) + 1);
    }, { rootMargin: `-${under}px 0px 0px 0px` });
    observer.observe(heading);
    return () => observer.disconnect();
  }, [top, barHeight, actionsAt, hasTabs]);
  const compact = condensed && actionsAt === "bar", pinned = condensed && actionsAt === "title";

  /** Switching tabs while scrolled past the details shows the top of the new tab under the pinned rows. TRAK-878: not
   *  only while compact; with no top row (--ph-bar: 0px) the header is never compact, and the tab opened under the tabs. */
  function selectTab(next: string) {
    const row = bar.current, details = intro.current;
    if (row && details) {
      const at = window.scrollY + details.getBoundingClientRect().bottom - row.getBoundingClientRect().bottom;
      if (window.scrollY > at) window.scrollTo({ top: at });
    }
    onValueChange?.(next);
  }

  function backToTop() {
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    titleRef.current?.focus({ preventScroll: true });
  }

  const menuActions: MenuAction[] = [
    ...(layout.collapsed ? secondary : []),
    ...menu.map((action, i) => ({ ...action, separatorBefore: i === 0 && layout.collapsed && secondary.length > 0 })),
  ];

  // TRAK-878: folded, the main button is a Split button with the folded actions under it; with no main button, a "…".
  const split = !!primary && layout.collapsed && menuActions.length > 0;
  // Measured where they sit first (the top row or the title row); the copy at the end of the tabs follows that measure.
  const actions = (measure: boolean, away = false) => <div className={away ? `${styles.actions} ${styles.away}` : styles.actions} {...inertUnless(!away)}>
    <motion.div className={styles.secondary} {...inertUnless(!layout.collapsed)} initial={false} animate={layout.collapsed ? { width: 0, opacity: 0 } : { width: "auto", opacity: 1 }} transition={layout.animate && !reduce ? { width: motionTokens.spring.smooth, opacity: { duration: layout.collapsed ? motionTokens.duration.fast : motionTokens.duration.standard, ease: [...motionTokens.ease.standard], delay: layout.collapsed ? .04 : .08 } } : still}>
      <div ref={measure ? folded : undefined} className={styles.secondaryInner}>
        {secondary.map(action => <ActionButton key={action.key} action={action} variant="secondary" />)}
      </div>
    </motion.div>
    <div ref={measure ? trailing : undefined} className={styles.trailing}>
      {primary && (split
        ? <SplitButton className={styles.split} label={primary.label} icon={primary.icon} onClick={primary.onSelect} disabled={primary.disabled || primary.loading} menuLabel={moreLabel}
            actions={menuActions.map(action => ({ label: action.label, icon: action.icon, onSelect: action.onSelect, disabled: action.disabled || action.loading }))} />
        : <ActionButton action={primary} />)}
      {menuActions.length > 0 && !split && <OverflowMenu actions={menuActions} reduce={reduce} label={moreLabel} />}
    </div>
  </div>;

  /** Leaving copy fades fast; arriving copy settles on the smooth spring with a short blur. */
  const swap = (entering: boolean): Transition => reduce ? still : { ...motionTokens.spring.smooth, opacity: { duration: entering ? motionTokens.duration.standard : motionTokens.duration.fast, ease: [...motionTokens.ease.standard], delay: entering ? .05 : 0 }, filter: { duration: entering ? motionTokens.duration.standard : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } };
  const shown = { opacity: 1, y: 0, filter: blur(0) };

  return (
    <TabsPrimitive.Root asChild value={value} onValueChange={selectTab}>
      <section className={["arc", styles.frame, className].filter(Boolean).join(" ")} style={{ ["--ph-top" as string]: top, ...(actionsAt === "title" ? { ["--ph-bar" as string]: "0px" } : {}) }} aria-labelledby={`${id}-title`} data-measured={layout.measured || undefined}>
        <div ref={bar} className={split && actionsAt === "bar" ? `${styles.bar} ${styles.splitBar}` : styles.bar}>
          <div className={styles.lead}>
            <motion.div className={styles.crumbs} {...inertUnless(!compact)} initial={false} animate={compact ? { opacity: 0, y: -8, filter: blur(motionTokens.blur.subtle) } : shown} transition={swap(!condensed)}>{crumbs}</motion.div>
            {/* Trak: only while compact, so the title and its badge are never on the page twice. */}
            <AnimatePresence initial={false}>
              {compact && <motion.button key="compact" type="button" className={styles.compact} aria-label={`${title}, back to top`} onClick={backToTop} initial={{ opacity: 0, y: 14, filter: blur(motionTokens.blur.soft) }} animate={shown} exit={{ opacity: 0, y: 14, filter: blur(motionTokens.blur.soft), transition: swap(false) }} transition={swap(true)}>
                <span className={styles.compactTitle}>{title}</span>
                {status && <span className={styles.compactBadge}>{status}</span>}
              </motion.button>}
            </AnimatePresence>
          </div>

          {actionsAt === "bar" && actions(true)}
        </div>

        <div ref={intro} className={styles.intro}>
          <div ref={titleRow} className={[styles.titleRow, actionsAt === "title" ? styles.titleRowActions : ""].filter(Boolean).join(" ")}>
            <h1 ref={titleRef} id={`${id}-title`} className={styles.title} tabIndex={-1}>{title}</h1>
            {status}
            {actionsAt === "title" && actions(true, pinned)}
          </div>
          {details && <div className={styles.meta}>{details}</div>}
        </div>

        {hasTabs && <LayoutGroup id={id}>
          <motion.div ref={tabRow} layoutScroll className={styles.tabs}>
            {/* Trak (TRAK-431, Kostas 16 Nov): every page's tabs look like Squad's big glass pill: the tabs sit in one pill
                and the one shown is a tinted pill inside it, in place of the underline. The pill is the tab list, so the
                actions can sit beside it in the pinned row. */}
            <TabsPrimitive.List asChild aria-label={tabsLabel}>
              <div className={styles.track}>
                {tabs.map(item => <TabsPrimitive.Trigger key={item.value} value={item.value} className={styles.tab}>
                  {value === item.value && <motion.span className={styles.indicator} layoutId="indicator" layoutDependency={value} transition={reduce ? still : motionTokens.spring.morph} aria-hidden="true" />}
                  <span className={styles.tabLabel}>{item.label}</span>
                  {item.extra && <span className={styles.extra}>{item.extra}</span>}
                </TabsPrimitive.Trigger>)}
              </div>
            </TabsPrimitive.List>
            {/* TRAK-878: hidden from everyone the moment the title row is back, then it folds away. */}
            {actionsAt === "title" && <motion.div className={styles.pinned} aria-hidden={!pinned || undefined} {...inertUnless(pinned)} initial={false}
              animate={pinned ? { width: "auto", opacity: 1, visibility: "visible" } : { width: 0, opacity: 0, transitionEnd: { visibility: "hidden" } }}
              transition={reduce ? still : { width: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } }}>
              {actions(false)}
            </motion.div>}
          </motion.div>
        </LayoutGroup>}
        {notice && <p role="alert" className={styles.notice}>{notice}</p>}

        {children}
      </section>
    </TabsPrimitive.Root>
  );
}
