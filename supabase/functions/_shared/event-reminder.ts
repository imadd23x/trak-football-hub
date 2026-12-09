// TRAK-136 (J8.13): the reminder 2 days before. Pure, so tests pin exactly
// what a family reads. TRAK-243 (Kostas's wording, 21 Oct): one email per
// event, laid out like the new-event email (TRAK-190): "Coming up: <name>.",
// then when, where, arrive by and kit. Informative, never pushy (Fabra 2023).
// The subject is generic. Coach-typed text has its links replaced and is left
// out if it names a child in the squad, as in the change emails. No
// unsubscribe link: Microsoft's scanner would click it (TRAK-107); reminders
// are turned off in Settings.
import { namePatterns } from './ical-feed.ts';
// TRAK-190: also a designed HTML part with the same words, opening "Hello,";
// the "turn these off" line moves into the grey footer.
import {
  cantMakeIt, clean, emailEventName, kindLabel, linesHtml, longDay, namedAlone, seeSchedule, shortDay,
  spaced, timeRange, whoToAsk, type EventFields,
} from './event-email.ts';
import { emailDocument, esc, part } from './email-html.ts';
import type { PlainEmail } from './send-email.ts';
// TRAK-412: each reminder in its receiver's language; 'en' when nobody says.
import { EVENT_WORDS, kindOf, wordsFor, type Lang } from './event-words.ts';
import { kitLine } from './kit-line.ts';

export const TURN_OFF = EVENT_WORDS.en.turnOff;

/** One event in a claimed reminder (claim_event_reminders()). */
export interface ReminderEvent extends EventFields {
  id: string;
  kit: string | null;
  squad: string | null;
  academy: string | null;
  child_names: string[];
}
/** One person's reminder for one day. */
export interface ClaimedReminder {
  user_id: string;
  email: string;
  /** YYYY-MM-DD on the academy's clock (TRAK-175). */
  day: string;
  events: ReminderEvent[];
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

/** "match vs Panionios U14 (away)", "training", or the name the coach gave it, as typed. */
function comingUp(e: ReminderEvent, names: RegExp[], lang: Lang): string {
  const words = wordsFor(lang);
  const lower = (text: string) => text[0].toLocaleLowerCase(words.locale) + text.slice(1);
  if (!namedAlone(e, names)) return `${lower(words.kind.training)}.`;
  const name = emailEventName(e, names, lang);
  // Trak's own words go lower case after "Coming up:"; a coach's title stays as typed.
  const vs = words.matchVs('');
  const own = e.event_type === 'match' && e.opponent && name.startsWith(vs)
    || name === kindLabel(e, lang);
  const said = own ? lower(name) : name;
  return /[.!?]$/.test(said) ? said : `${said}.`;
}

function composeOne(reminder: ClaimedReminder, e: ReminderEvent, lang: Lang): PlainEmail {
  const words = wordsFor(lang);
  const names = namePatterns(e.child_names ?? []);
  const venue = clean(e.venue, names);
  const meet = hhmm(e.meet_time);
  // Kit is for matches only (J8.4); TRAK-792: Trak's kit line in the reader's language.
  const kit = e.event_type === 'match' ? kitLine(clean(e.kit, names), lang) : '';
  const details = [
    `${longDay(reminder.day, lang)}, ${spaced(timeRange(e, lang))}`,
    ...(venue ? [venue] : []),
    ...(meet ? [words.arriveBy(meet)] : []),
    ...(kit ? [words.kit(kit)] : []),
  ];
  const lead = `${words.comingUp}${comingUp(e, names, lang)}`;
  const closing = [cantMakeIt(false, lang), seeSchedule(lang)].join('\n');
  const foot = [words.turnOff, words.inThisSquad, whoToAsk(false, lang)];
  const text = [words.hello, lead, details.join('\n'), closing, ...foot].join('\n\n');
  const html = emailDocument(
    [part.p(words.hello), part.lead(esc(lead)), part.details(details.map(esc)), part.p(linesHtml(closing))].join('\n'),
    foot.map(linesHtml),
  );
  return { to: reminder.email, subject: words.reminderSubject(kindOf(e.event_type), shortDay(reminder.day, lang)), text, html };
}

/** The scheduled events, earliest first: a cancellation since the claim drops out. */
export const remindable = (events: ReminderEvent[]) => events
  .filter(e => e.status === 'scheduled')
  .sort((a, b) => (a.start_time ?? '99').localeCompare(b.start_time ?? '99') || (a.starts_at ?? '').localeCompare(b.starts_at ?? ''));

/** One person's reminders for one day: an email per event (Kostas, 21 Oct), none when nothing is left. */
export function composeReminderEmails(reminder: ClaimedReminder, lang: Lang = 'en'): { eventId: string; email: PlainEmail }[] {
  return remindable(reminder.events).map(e => ({ eventId: e.id, email: composeOne(reminder, e, lang) }));
}
