// TRAK-135 (J8.12): the wording of a cancellation, change or publish email,
// in Kostas's words (TRAK-190, 20 Oct). Pure, so tests pin exactly what a
// family reads. Plain text for a phone: what the coach did, then each event's
// day, time, venue, meet time and kit (for a change, what moved, old → new).
// No child names, no notes, and no link but the plain trakfootball.com page.
// Coach-typed text (title, venue, opponent, cancel reason) has its links
// replaced, because sendPlainEmail() refuses a whole email over one Google
// Maps link, and is left out if it names a child in the squad (the calendar
// feed's check, J8 check 6). The subject is never coach-typed (Imad, 10 Oct).
//
// TRAK-190 (design approved 17 Nov): each email also has a designed HTML part
// with the same words, opening "Hello,". A change shows in the event box,
// the old value crossed out and the new one marked (layout A); a
// cancellation crosses out the date, time and place, keeping name and reason.
import { namePatterns } from './ical-feed.ts';
import { LINK, type PlainEmail } from './send-email.ts';
import { emailDocument, esc, part } from './email-html.ts';
// TRAK-412: each email in its receiver's language; 'en' when nobody says.
import { EVENT_WORDS, kindOf, wordsFor, type Kind, type Lang } from './event-words.ts';
import { kitLine } from './kit-line.ts';
export type { Lang } from './event-words.ts';

/** The event fields an email talks about (trak_private.event_email_fields). */
export interface EventFields {
  title: string | null;
  event_type: string | null;
  opponent: string | null;
  home_away: string | null;
  status: string | null;
  starts_at: string | null;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  meet_time: string | null;
  venue: string | null;
  cancel_reason: string | null;
  /** TRAK-190: matches say the kit. Optional: notices queued before 20 Oct don't carry it. */
  kit?: string | null;
}
export interface EventRecipient { user_id: string; email: string }
/** One claimed notice, as claim_event_change_notices() returns it. */
export interface ClaimedNotice {
  notice_id: string;
  kind: 'cancelled' | 'changed' | 'published';
  before: EventFields;
  event: EventFields;
  squad: string | null;
  academy: string | null;
  /** Every child on the coach's squad rows: coach-typed text naming one is left out. */
  child_names: string[];
  recipients: EventRecipient[];
}

export const LINK_PLACEHOLDER = '(link in the Trak app)';
export const TRAK_URL = 'https://trakfootball.com';
/** Imad, 10 Oct: no Reply-To; event questions go to the coach, app questions to Trak.
 *  Kostas's footer (TRAK-190), on every event email and the reminder (TRAK-243). */
export const IN_THIS_SQUAD = EVENT_WORDS.en.inThisSquad;
export const whoToAsk = (several: boolean, lang: Lang = 'en') => wordsFor(lang).whoToAsk(several);
export const cantMakeIt = (several: boolean, lang: Lang = 'en') => wordsFor(lang).cantMakeIt(several);
export const seeSchedule = (lang: Lang = 'en') => `${wordsFor(lang).seeSchedulePrefix}${TRAK_URL}`;
export const SEE_SCHEDULE = seeSchedule('en');
/** TRAK-190 (Kostas, 17 Nov): every email opens with "Hello,". */
export const HELLO = EVENT_WORDS.en.hello;

/** The words of one email, as HTML: a paragraph of lines, one per <br>; the schedule line's address is a link. */
export const linesHtml = (text: string) => text.split('\n').map(line => {
  const words = Object.values(EVENT_WORDS).find(w => line === `${w.seeSchedulePrefix}${TRAK_URL}`);
  return words ? `${esc(words.seeSchedulePrefix)}${part.link(TRAK_URL)}` : esc(line);
}).join('<br>');
const SUBJECT_MAX = 150;

/** Coach-typed text, safe to send: links replaced, one line, trimmed. */
export function withoutLinks(text: string | null | undefined): string {
  return (text ?? '').replace(LINK, LINK_PLACEHOLDER).replace(/\s+/g, ' ').trim();
}

/** Coach-typed text for the email, or '' when it names a child in the squad. */
export function clean(text: string | null | undefined, names: RegExp[]): string {
  const safe = withoutLinks(text);
  return names.some(p => p.test(safe)) ? '' : safe;
}

/** The cancel reason, or null: left out whole if it names a child or carries a link (Imad, 10 Oct). */
function cancelReason(e: EventFields, names: RegExp[]): string | null {
  const reason = (e.cancel_reason ?? '').replace(/\s+/g, ' ').trim();
  if (!reason || (reason.match(LINK) ?? []).length || names.some(p => p.test(reason))) return null;
  return reason;
}

// Dubai is UTC+4 all year (no daylight saving), so an instant's Dubai date
// and time are a fixed shift. Only the oldest rows lack event_date/start_time,
// and they all predate any non-Dubai academy (TRAK-175): every event since has
// event_date + start_time on its academy's clock, which the email prints as is.
const DUBAI_MS = 4 * 60 * 60 * 1000;
function dubaiParts(startsAt: string | null): { date: string | null; time: string | null } {
  const at = startsAt ? Date.parse(startsAt) : NaN;
  if (!Number.isFinite(at)) return { date: null, time: null };
  const iso = new Date(at + DUBAI_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
const eventDate = (e: EventFields) => e.event_date ?? dubaiParts(e.starts_at).date;
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);
const startTime = (e: EventFields) => hhmm(e.start_time) ?? (e.event_date ? null : dubaiParts(e.starts_at).time);

function dayName(date: string | null, style: 'long' | 'short', lang: Lang): string {
  const words = wordsFor(lang);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return words.dateTbc;
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(words.locale, {
    weekday: style, day: 'numeric', month: style, timeZone: 'UTC',
  });
}
/** "Wednesday 14 October", "Τετάρτη 14 Οκτωβρίου" */
export const longDay = (date: string | null, lang: Lang = 'en') => dayName(date, 'long', lang);
/** "Wed 14 Oct", "Τετ 14 Οκτ" */
export const shortDay = (date: string | null, lang: Lang = 'en') => dayName(date, 'short', lang);

/** The event emails' own spacing (Kostas, TRAK-190): "18:00 – 19:30". Reminders keep timeRange's. */
export const spaced = (range: string) => range.replace('–', ' – ');

/** "17:00–18:30", "17:00" or "time to be confirmed". */
export function timeRange(e: EventFields, lang: Lang = 'en'): string {
  const start = startTime(e);
  const end = hhmm(e.end_time);
  if (!start) return wordsFor(lang).timeTbc;
  return end ? `${start}–${end}` : start;
}

/** What kind of event it is: the subject's only word about it. */
export const kindLabel = (e: EventFields, lang: Lang = 'en') => wordsFor(lang).kind[kindOf(e.event_type)];

/**
 * The coach's title, safe to send. TRAK-412: a title that is only Trak's own
 * English word for the kind ("Training", the app's default) is that word in
 * the email's language. English is left exactly as typed.
 */
function title(e: EventFields, names: RegExp[], lang: Lang): string {
  const typed = clean(e.title, names);
  if (lang === 'en' || typed.toLowerCase() !== EVENT_WORDS.en.kind[kindOf(e.event_type)].toLowerCase()) return typed;
  return kindLabel(e, lang);
}

/** What the event is called: the coach's title, or what kind of event it is. */
export function eventName(e: EventFields, names: RegExp[] = [], lang: Lang = 'en'): string {
  const named = title(e, names, lang);
  if (named) return named;
  if (e.event_type === 'match') {
    const opponent = clean(e.opponent, names);
    return opponent ? wordsFor(lang).matchVs(opponent) : kindLabel(e, lang);
  }
  return kindLabel(e, lang);
}

export type EventChange = { what: 'cancelled' } | { what: 'changed'; lines: string[] } | { what: 'published' };

/**
 * What families need to hear, from the event as they last saw it to now, or
 * null when nothing they'd notice changed (edits that cancelled out).
 */
export function eventChange(notice: Pick<ClaimedNotice, 'before' | 'event'> & { kind?: ClaimedNotice['kind']; child_names?: string[] },
  lang: Lang = 'en'): EventChange | null {
  const { before, event } = notice;
  // TRAK-135: newly published. Families never saw the draft, so no "old → new";
  // cancelled inside the 15 s window, they never heard of it: nothing to send.
  if (notice.kind === 'published') return event.status === 'scheduled' ? { what: 'published' } : null;
  const names = namePatterns(notice.child_names ?? []);
  if (event.status === 'cancelled') return before.status === 'cancelled' ? null : { what: 'cancelled' };
  if (event.status !== 'scheduled' || before.status !== 'scheduled') return null;

  const words = wordsFor(lang);
  const label = words.changeLine;
  const lines: string[] = [];
  const was = { date: eventDate(before), time: timeRange(before, lang) };
  const now = { date: eventDate(event), time: timeRange(event, lang) };
  if (was.date !== now.date) lines.push(`${label.date}: ${shortDay(was.date, lang)} → ${shortDay(now.date, lang)}`);
  if (was.time !== now.time) lines.push(`${label.time}: ${spaced(was.time)} → ${spaced(now.time)}`);
  const meetWas = hhmm(before.meet_time);
  const meetNow = hhmm(event.meet_time);
  if (meetWas !== meetNow) lines.push(`${label.meet}: ${meetWas ?? words.notSet} → ${meetNow ?? words.notSet}`);
  // Compared as typed; shown only if it names no child.
  const venue = (e: EventFields) => clean(e.venue, names) || (withoutLinks(e.venue) ? words.seeTheApp : words.notSet);
  if (withoutLinks(before.venue) !== withoutLinks(event.venue)) lines.push(`${label.venue}: ${venue(before)} → ${venue(event)}`);
  return lines.length ? { what: 'changed', lines } : null;
}

// ── Kostas's wording (TRAK-190, 20 Oct) ─────────────────────────────────────

/** What a family is told an event is, the way the app names it: "Match vs Panionios U14 (away)". */
export function emailEventName(e: EventFields, names: RegExp[], lang: Lang = 'en'): string {
  const words = wordsFor(lang);
  if (e.event_type === 'match') {
    const opponent = clean(e.opponent, names);
    const side = e.home_away === 'home' || e.home_away === 'away' ? ` (${words.side[e.home_away]})` : '';
    if (opponent) return `${words.matchVs(opponent)}${side}`;
  }
  return title(e, names, lang) || kindLabel(e, lang);
}

/** One email about one event names it only when the opener doesn't already: a plain "Training" goes unnamed. */
export function namedAlone(e: EventFields, names: RegExp[]): boolean {
  if (e.event_type !== 'training') return true;
  const title = clean(e.title, names);
  return !!title && title.toLowerCase() !== 'training';
}

/** The one kind every event is ("trainings"), or null for a mix ("events"). */
const sameKind = (events: EventFields[]): Kind | null => {
  const kinds = new Set(events.map(e => kindOf(e.event_type)));
  return kinds.size === 1 ? [...kinds][0] : null;
};

type Item = { notice: ClaimedNotice; change: EventChange };

/** One event: its name (when it needs one), day and time, venue, then what to bring and when to arrive. */
function block({ notice, change }: Item, inList: boolean, sharedReason: boolean, lang: Lang): string {
  const words = wordsFor(lang);
  const e = notice.event;
  const names = namePatterns(notice.child_names ?? []);
  const venue = clean(e.venue, names);
  const meet = hhmm(e.meet_time);
  // TRAK-792: Trak's kit line in the reader's language; a coach's own words as typed.
  const kit = e.event_type === 'match' ? kitLine(clean(e.kit, names), lang) : '';
  const reason = change.what === 'cancelled' && !sharedReason ? cancelReason(e, names) : null;
  const day = inList ? shortDay(eventDate(e), lang) : longDay(eventDate(e), lang);
  const now = [
    `${day}, ${spaced(timeRange(e, lang))}`,
    ...(venue ? [venue] : []),
    ...(change.what !== 'cancelled' && meet ? [words.arriveBy(meet)] : []),
    ...(change.what !== 'cancelled' && kit ? [words.kit(kit)] : []),
    ...(reason ? [words.reason(reason)] : []),
  ];
  const name = inList || namedAlone(e, names) ? [emailEventName(e, names, lang)] : [];
  if (change.what !== 'changed') return [...name, ...now].join('\n');
  return [...name, words.whatChanged, ...change.lines, '', ...now].join('\n');
}

/** The same event as block(), as the designed box. */
function blockHtml({ notice, change }: Item, inList: boolean, sharedReason: boolean, lang: Lang): string {
  const words = wordsFor(lang);
  const e = notice.event;
  const b = notice.before;
  const names = namePatterns(notice.child_names ?? []);
  const day = (x: EventFields) => (inList ? shortDay(eventDate(x), lang) : longDay(eventDate(x), lang));
  // TRAK-792: Trak's kit line in the reader's language; a coach's own words as typed.
  const kit = e.event_type === 'match' ? kitLine(clean(e.kit, names), lang) : '';
  const reason = change.what === 'cancelled' && !sharedReason ? cancelReason(e, names) : null;
  const name = inList || namedAlone(e, names) ? emailEventName(e, names, lang) : null;
  const rows: Parameters<typeof part.details>[0] = name ? [{ html: esc(name), strong: true }] : [];

  if (change.what === 'changed') {
    // Each value the family last saw that moved: old crossed out, new marked.
    const swap = (was: string, now: string) => (was === now ? esc(now) : `${was ? part.was(esc(was)) : ''}${now ? part.now(esc(now)) : ''}`);
    const venue = (x: EventFields) => clean(x.venue, names) || (withoutLinks(x.venue) ? words.seeTheApp : '');
    const venueMoved = withoutLinks(b.venue) !== withoutLinks(e.venue);
    rows.push(`${swap(day(b), day(e))}, ${swap(spaced(timeRange(b, lang)), spaced(timeRange(e, lang)))}`);
    const where = venueMoved ? swap(venue(b), venue(e)) : esc(clean(e.venue, names));
    if (where) rows.push(where);
    const meet = swap(hhmm(b.meet_time) ?? '', hhmm(e.meet_time) ?? '');
    // The meet time is already HTML here (crossed out and marked): only the words around it are escaped.
    if (meet) rows.push(esc(words.arriveBy('\u0000')).replace('\u0000', meet));
    if (kit) rows.push(esc(words.kit(kit)));
    return part.details(rows);
  }

  const off = change.what === 'cancelled';
  const venue = clean(e.venue, names);
  const meet = hhmm(e.meet_time);
  rows.push({ html: esc(`${day(e)}, ${spaced(timeRange(e, lang))}`), off });
  if (venue) rows.push({ html: esc(venue), off });
  if (!off && meet) rows.push(esc(words.arriveBy(meet)));
  if (!off && kit) rows.push(esc(words.kit(kit)));
  if (reason) rows.push({ html: esc(words.reason(reason)), strong: true, gap: true });
  return part.details(rows);
}

/** "Your coach has CANCELLED a match.", CANCELLED in red. */
const openerHtml = (opener: string, lang: Lang) => {
  const red = wordsFor(lang).cancelledWord;
  return part.lead(esc(opener).replace(red, part.danger(red)));
};

const MAX_LISTED = 5;

const oneLine = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > SUBJECT_MAX ? `${line.slice(0, SUBJECT_MAX - 1).trimEnd()}…` : line;
};

/**
 * One email to one person, covering every notice they're owed in this send
 * (a series cancelled at once is one email, not six). Notices with nothing
 * to say are left out; null when none is left. Kostas (TRAK-190): the first 5
 * events are listed, then "...and N more"; the subject keeps the whole count.
 */
export function composeEventEmail(to: string, notices: ClaimedNotice[], lang: Lang = 'en'): PlainEmail | null {
  const words = wordsFor(lang);
  const items = notices
    .map(notice => ({ notice, change: eventChange(notice, lang) }))
    .filter((item): item is Item => item.change !== null)
    .sort((a, b) => (eventDate(a.notice.event) ?? '').localeCompare(eventDate(b.notice.event) ?? ''));
  if (!items.length) return null;

  const single = items.length === 1;
  // One section per thing the coach did, most urgent first; one section when it's all the same.
  const sections = (['cancelled', 'changed', 'published'] as const)
    .map(what => ({ what, items: items.filter(item => item.change.what === what) }))
    .filter(section => section.items.length);

  let subject: string;
  if (single) {
    // Generic, never coach-typed: a subject shows on lock screens and in previews.
    const { notice, change } = items[0];
    subject = words.subjectOne(change.what, kindOf(notice.event.event_type), shortDay(eventDate(notice.event), lang));
  } else if (sections.length === 1) {
    subject = words.subjectMany(sections[0].what, items.length, sameKind(items.map(item => item.notice.event)));
  } else {
    subject = words.subjectMixed(items.length);
  }

  let room = MAX_LISTED;
  const htmlBody: string[] = [];
  const body = sections.flatMap(({ what, items: these }) => {
    const shown = these.slice(0, Math.max(room, 0));
    room -= shown.length;
    if (!shown.length) return [];
    const events = these.map(item => item.notice.event);
    const opener = these.length === 1
      ? words.openerOne(what, kindOf(events[0].event_type))
      : words.openerMany(what, these.length, sameKind(events));
    // Several cancelled for one reason: said once, after them (Kostas, 20 Oct).
    const reasons = what === 'cancelled' && these.length > 1
      ? these.map(item => cancelReason(item.notice.event, namePatterns(item.notice.child_names ?? []))) : [];
    const shared = reasons.length && reasons[0] && reasons.every(r => r === reasons[0]) ? reasons[0] : null;
    htmlBody.push(
      openerHtml(opener, lang),
      ...shown.map(item => blockHtml(item, !single, !!shared, lang)),
      ...(shared ? [part.p(`<strong>${esc(words.reason(shared))}</strong>`)] : []),
    );
    return [opener, ...shown.map(item => block(item, !single, !!shared, lang)), ...(shared ? [words.reason(shared)] : [])];
  });
  const hidden = items.length - Math.min(items.length, MAX_LISTED);
  const more = hidden ? [words.more(hidden)] : [];

  const attending = items.some(item => item.change.what !== 'cancelled');
  const canMakeIt = attending ? [cantMakeIt(!single, lang)] : [];
  const closing = [...canMakeIt, seeSchedule(lang)].join('\n');
  const foot = [words.inThisSquad, whoToAsk(!single, lang)];
  const text = [words.hello, ...body, ...more, closing, ...foot].join('\n\n');
  const html = emailDocument(
    [part.p(words.hello), ...htmlBody, ...more.map(line => part.p(esc(line))), part.p(linesHtml(closing))].join('\n'),
    foot.map(linesHtml),
  );
  return { to, subject: oneLine(subject), text, html };
}
