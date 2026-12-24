// Arc Pro (uiarc.dev): adapted from the Availability picker block; licensed source, not covered by this repository's licence. See src/components/arc/PRO.md.
"use client";

import { useId, useState, type ReactElement, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { StatusPill } from "@/components/trak/standard/StatusPill";
import { Button } from "../../button/button";
import { motionTokens } from "../../lib/motion-tokens";
import { MorphBlock, SkeletonMorph } from "../../skeleton-morph/skeleton-morph";
import { CANCELLED_COLOR, EVENT_COLOR } from "@/lib/coach-events";
import type { WeekState } from "@/lib/coach-week";
import { useTranslation } from "@/lib/i18n";
import styles from "./week-picker.module.css";

export interface WeekEvent {
  id: string;
  kind: "training" | "match" | "tournament" | "other";
  title: string;
  /** "18:00", or null for none to show. */
  time: string | null;
  state: WeekState;
  /** One quiet line: "Published", "Take the register". */
  note: string;
}

export interface WeekDay {
  /** ISO date. */
  id: string;
  short: string;
  date: string;
  full: string;
  today?: boolean;
  events: WeekEvent[];
}

/* Trak (TRAK-407): each state's word in the language showing. */
const STATE_WORD = { draft: "coachHome:stateDraft", clash: "coachHome:stateClash", published: "coachHome:notePublished", "needs-you": "coachHome:needsYouTitle", logged: "coachHome:logged", cancelled: "coachHome:noteCancelled" } as const satisfies Record<WeekState, string>;
const color = (event: WeekEvent) => event.state === "cancelled" ? CANCELLED_COLOR : EVENT_COLOR[event.kind];
const firstEvent = (day: WeekDay) => day.events.find(event => event.state !== "cancelled") ?? day.events[0];

/** Times slide in from the side of the day you moved toward; the old list leaves the other way. */
const slideVariants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 16 }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -16, transition: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] as [number, number, number, number] } }),
};
const fadeVariants = { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } } };

/**
 * The coach's week (Trak, TRAK-262): seven days with a dot per event and an amber corner on a day that waits for the
 * coach, the chosen day's events in the colour key, and a footer with the chosen event's one next step beside Details.
 * The caller renders both buttons: `renderDetails` wraps its trigger in the event sheet.
 */
export function WeekPicker({ title, subtitle, days, onPrevWeek, onNextWeek, renderPrimary, renderDetails, renderDay, family = false, loading = false, value, onDayChange, actions, strip = false }: {
  /** A player or parent reads the week: nothing "needs you", and nothing to plan. */
  family?: boolean;
  title: string;
  subtitle?: string;
  /** Trak (TRAK-876): the chosen day, kept by the caller (Events). Without it the picker keeps its own. */
  value?: string;
  onDayChange?: (dayId: string) => void;
  /** Trak (TRAK-876): buttons before the week's arrows (Events' Today). */
  actions?: ReactNode;
  /** Trak (TRAK-876): the week alone, with its colour key; the caller shows the chosen day's events under it. */
  strip?: boolean;
  days: WeekDay[];
  onPrevWeek?: () => void;
  onNextWeek?: () => void;
  renderPrimary?: (eventId: string) => ReactNode;
  renderDetails?: (eventId: string, trigger: ReactElement) => ReactNode;
  /** Trak (TRAK-736): the chosen day's events drawn by the caller (the player look's event rows), in place of the
   *  slots and the buttons under them. */
  renderDay?: (eventIds: string[]) => ReactNode;
  /** Trak (TRAK-496): the week's events are still loading. The header and days show; the events grow in from a skeleton. */
  loading?: boolean;
}) {
  const reduce = !!useReducedMotion();
  const { t } = useTranslation();
  const id = useId();
  const [ownDayId, setOwnDayId] = useState(days.find(day => day.today)?.id ?? days[0].id);
  const dayId = value ?? ownDayId;
  const [direction, setDirection] = useState(1);
  const day = days.find(entry => entry.id === dayId) ?? days[0];
  const [eventId, setEventId] = useState(firstEvent(day)?.id ?? null);
  const event = day.events.find(entry => entry.id === eventId) ?? null;
  // A picker that opens loading keeps its skeleton wrapper for life, so the same block grows into the events; one that
  // opens loaded never has it. Once the events arrive, the chosen day's first event is selected, as on a loaded open.
  const [morph] = useState(loading);
  const [pending, setPending] = useState(loading);
  if (pending && !loading) { setPending(false); setEventId(firstEvent(day)?.id ?? null); }

  function selectDay(index: number) {
    const next = days[index];
    if (next.id === dayId) return;
    setDirection(index > days.findIndex(entry => entry.id === dayId) ? 1 : -1);
    if (onDayChange) onDayChange(next.id); else setOwnDayId(next.id);
    setEventId(firstEvent(next)?.id ?? null);
  }

  const swap = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : { initial: { opacity: 0, y: 4, filter: `blur(${motionTokens.blur.subtle}px)` }, animate: { opacity: 1, y: 0, filter: "blur(0px)" }, exit: { opacity: 0, y: -4, filter: `blur(${motionTokens.blur.subtle}px)` } };
  const swapTransition = { duration: reduce ? motionTokens.duration.instant : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] as [number, number, number, number] };

  return <section className={`arc ${styles.root}`} aria-labelledby={`${id}-title`}>
    <div className={styles.picker} data-strip={strip || undefined}>
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <h2 id={`${id}-title`}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className={styles.weekNav}>
          {actions}
          <button type="button" className={styles.navButton} aria-label={t("coachHome:previousWeek")} onClick={onPrevWeek}><ChevronLeft size={18} strokeWidth={1.75} aria-hidden /></button>
          <button type="button" className={styles.navButton} aria-label={t("coachHome:nextWeekButton")} onClick={onNextWeek}><ChevronRight size={18} strokeWidth={1.75} aria-hidden /></button>
        </div>
      </header>

      <div className={styles.days} role="group" aria-label={subtitle || title}>
        {days.map((entry, index) => {
          const selected = dayId === entry.id;
          const waiting = entry.events.some(item => item.state === "needs-you");
          // The hollow ring is shape and colour only: the day's name also says how many are cancelled (DESIGN.md §8).
          const cancelled = entry.events.filter(item => item.state === "cancelled").length;
          return <button key={entry.id} type="button" className={styles.day} data-day="" data-date={entry.id} data-selected={selected || undefined} data-today={entry.today || undefined}
            data-needs-you={waiting || undefined} aria-pressed={selected}
            aria-label={loading ? `${entry.full}${entry.today ? t("coachHome:dayToday") : ""}` : `${entry.full}${entry.today ? t("coachHome:dayToday") : ""}, ${entry.events.length ? t("coachHome:dayEvents", { count: entry.events.length }) : t("coachHome:dayNothing")}${cancelled ? t("coachHome:dayCancelled", { count: cancelled }) : ""}${waiting ? t("coachHome:dayNeedsYou") : ""}`}
            onClick={() => selectDay(index)}>
            {selected && <motion.span layoutId={`${id}-day`} className={styles.dayHighlight} transition={reduce ? { duration: 0 } : motionTokens.spring.snappy} />}
            <span className={styles.dayName}>{entry.short}</span>
            <span className={styles.dayDate}>{entry.date}</span>
            <span className={styles.dots} aria-hidden="true">{entry.events.slice(0, 3).map(item => <i key={item.id} data-hollow={item.state === "cancelled" || undefined} style={{ ["--dot" as string]: color(item) }} />)}</span>
          </button>;
        })}
      </div>

      <div className={styles.slotsHead}>
        {!strip && <h3 className={styles.slotsTitle}>
          <span className={styles.swap}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={day.id} {...swap} transition={swapTransition}>{day.full}{day.today ? ` (${t("coachHome:today")})` : ""}</motion.span>
            </AnimatePresence>
          </span>
        </h3>}
        {/* Trak (TRAK-876): each mark with its word, so a wrapping key never parts them; Other on Events, else once the week has one. */}
        <span className={styles.legend} role="group" aria-label={t("coachSchedule:colourKey")}>
          <span className={styles.key}><i style={{ ["--dot" as string]: EVENT_COLOR.training }} aria-hidden="true" />{t("coachHome:legendTraining")}</span>
          <span className={styles.key}><i style={{ ["--dot" as string]: EVENT_COLOR.match }} aria-hidden="true" />{t("coachHome:legendMatch")}</span>
          {(strip || days.some(entry => entry.events.some(item => item.kind === "other"))) && <span className={styles.key}><i style={{ ["--dot" as string]: EVENT_COLOR.other }} aria-hidden="true" />{t("coachSchedule:kindOther")}</span>}
          {days.some(entry => entry.events.some(item => item.state === "cancelled")) && <span className={styles.key}><i data-hollow style={{ ["--dot" as string]: CANCELLED_COLOR }} aria-hidden="true" />{t("coachHome:noteCancelled")}</span>}
          {!family && <span className={styles.key}><i className={styles.needs} aria-hidden="true" />{t("coachHome:needsYouTitle")}</span>}
        </span>
      </div>

      {strip ? null : renderDay ? <div key={day.id}>{renderDay(day.events.map(entry => entry.id))}</div> : <div className={styles.slotsStage}>
        <Grow morph={morph} loading={loading}>
        <AnimatePresence mode="popLayout" initial={false} custom={direction}>
          <motion.ul key={day.id} className={styles.slots} aria-label={t("coachHome:eventsOn", { day: day.full })} custom={direction} variants={reduce ? fadeVariants : slideVariants}
            initial="enter" animate="center" exit="exit" transition={reduce ? { duration: motionTokens.duration.instant } : { x: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.fast } }}>
            {day.events.length === 0 && <li className={styles.empty}>{t("coachHome:nothingPlanned")}</li>}
            {day.events.map(entry => {
              const selected = event?.id === entry.id;
              return <li key={entry.id}>
                <button type="button" className={styles.slot} data-selected={selected || undefined} data-state={entry.state} aria-pressed={selected}
                  aria-label={[entry.title, entry.time ?? t("coachHome:noTimeSet"), family ? entry.note : t(STATE_WORD[entry.state])].filter(Boolean).join(", ")} onClick={() => setEventId(entry.id)} style={{ ["--dot" as string]: color(entry) }}>
                  <span className={styles.slotBar} aria-hidden="true" />
                  <span className={`${styles.slotTime}${entry.time ? " font-kit kit-row leading-none" : ""}`}>{entry.time ?? (entry.state === "logged" ? t("coachHome:timeDone") : t("coachHome:timeTbc"))}</span>
                  <span className={styles.slotText}>
                    <span className={styles.slotTitle}>{entry.title}</span>
                    <span className={styles.slotMeta}>{entry.note}</span>
                  </span>
                  {/* Trak (TRAK-266): a badge in the colour key only where the coach is needed. */}
                  {entry.state === "needs-you" && <StatusPill tone="needs" size="sm">{t("coachHome:needsYouTitle")}</StatusPill>}
                  {entry.state === "clash" && <StatusPill tone="risk" size="sm">{t("coachHome:stateClash")}</StatusPill>}
                  <span className={styles.slotCheck} aria-hidden="true"><Check size={14} strokeWidth={2} /></span>
                </button>
              </li>;
            })}
          </motion.ul>
        </AnimatePresence>
        </Grow>
      </div>}

      {/* Trak (TRAK-443): the chosen event's buttons; its line is on its row. An empty day has no bar: the list says
          "Nothing planned" once. TRAK-445 (Imad, 17 Nov): nor its name and time, which the chosen row above shows. */}
      {event && !renderDay && !strip && <footer className={styles.footer}>
        <div className={styles.footerActions}>
          {renderDetails?.(event.id, <Button variant="secondary" size="sm">{t("coachHome:details")}</Button>)}
          {renderPrimary?.(event.id)}
        </div>
      </footer>}
    </div>
  </section>;
}

/** Trak (TRAK-496): a picker that opened loading shows its events as a skeleton that grows into them. */
function Grow({ morph, loading, children }: { morph: boolean; loading: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  if (!morph) return <>{children}</>;
  return <SkeletonMorph loading={loading} loadingLabel={t("coachHome:weekLoading")}><MorphBlock height={64} radius={12}>{children}</MorphBlock></SkeletonMorph>;
}

export default WeekPicker;
