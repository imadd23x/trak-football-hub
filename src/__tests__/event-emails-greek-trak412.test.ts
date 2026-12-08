import { describe, expect, it, vi } from 'vitest';
import { composeEventEmail, type ClaimedNotice, type EventFields } from '../../supabase/functions/_shared/event-email';
import { composeReminderEmails, type ClaimedReminder, type ReminderEvent } from '../../supabase/functions/_shared/event-reminder';
import type { PlainEmail, SendResult } from '../../supabase/functions/_shared/send-email';
import { deliver, emailLanguages, type EventEmailDependencies } from '../../supabase/functions/send-event-emails/handler';
import { deliverReminders, type ReminderDependencies } from '../../supabase/functions/send-event-reminders/handler';

// TRAK-412 (Languages 7/8): Trak's own event emails (new, changed, cancelled)
// and reminders go out in the language each person picked in Trak: Greek for
// 'el', English for everyone else, never picked included. English stays word
// for word as before (event-emails, event-publish-emails, event-reminders and
// email-design-trak190 pin it).

const event = (over: Partial<EventFields> = {}): EventFields => ({
  title: 'Training', event_type: 'training', opponent: null, home_away: null, status: 'scheduled',
  starts_at: '2026-10-14T13:00:00Z', event_date: '2026-10-14', start_time: '17:00:00', end_time: '18:30:00',
  meet_time: null, venue: 'Academy Pitch 2', cancel_reason: null, ...over,
});
const notice = (id: string, kind: ClaimedNotice['kind'], before: Partial<EventFields>, now: Partial<EventFields>,
  recipients = [{ user_id: 'guardian-1', email: 'guardian@example.org' }]): ClaimedNotice => ({
  notice_id: id, kind, before: event(before), event: event(now), squad: 'U15', academy: 'Synthetic FC', child_names: [], recipients,
});
const match: Partial<EventFields> = {
  event_type: 'match', title: 'vs Panionios U14', opponent: 'Panionios U14', home_away: 'away',
  event_date: '2026-11-07', meet_time: '16:15:00', kit: 'White',
};
const greek = (notices: ClaimedNotice[]) => composeEventEmail('guardian@example.org', notices, 'el')!;
const FOOT_ONE = 'Λαμβάνετε αυτό το email επειδή εσείς ή το παιδί σας είστε σε αυτή την ομάδα στο Trak.\n\n'
  + 'Ερωτήσεις για αυτή τη δραστηριότητα; Ρωτήστε τον προπονητή ή την ακαδημία σας.\n'
  + 'Ερωτήσεις για την εφαρμογή; Στείλτε email στο support@trakfootball.com';
const CANT = 'Αν το παιδί σας δεν μπορεί να έρθει, πατήστε «Απουσία» στο Trak για να το ξέρει ο προπονητής.';
const SCHEDULE = 'Δείτε όλο το πρόγραμμα: https://trakfootball.com';

describe('the event emails in Greek', () => {
  it('a new match', () => {
    const email = greek([notice('n-1', 'published', match, match)]);
    expect(email.subject).toBe('Νέος αγώνας: Σάβ 7 Νοε');
    expect(email.text).toBe([
      'Γεια σας,',
      'Ο προπονητής σας πρόσθεσε έναν αγώνα.',
      'Αγώνας με Panionios U14 (εκτός)\nΣάββατο 7 Νοεμβρίου, 17:00 – 18:30\nAcademy Pitch 2\n'
        + 'Παρακαλούμε να είστε εκεί έως τις 16:15\nΕμφάνιση: White',
      `${CANT}\n${SCHEDULE}`,
      FOOT_ONE,
    ].join('\n\n'));
  });

  it('a cancelled match keeps its reason; ΑΚΥΡΩΣΕ is the red word', () => {
    const email = greek([notice('n-1', 'cancelled', match, { ...match, status: 'cancelled', cancel_reason: 'Pitch closed' })]);
    expect(email.subject).toBe('Ακυρώθηκε ο αγώνας: Σάβ 7 Νοε');
    expect(email.text).toContain('Ο προπονητής σας ΑΚΥΡΩΣΕ έναν αγώνα.');
    expect(email.text).toContain('Λόγος: Pitch closed');
    expect(email.text).not.toContain('Απουσία');
    expect(email.html).toContain(`<span style="color:#B42318;">${'ΑΚΥΡΩΣΕ'.replace(/./gu, ch => `&#${ch.codePointAt(0)};`)}</span>`);
  });

  it('a change says what moved, old → new', () => {
    const email = greek([notice('n-1', 'changed', {}, { start_time: '18:00:00', end_time: '19:30:00', venue: 'Pitch 3' })]);
    expect(email.subject).toBe('Άλλαξε η προπόνηση: Τετ 14 Οκτ');
    expect(email.text).toContain('Ο προπονητής σας ΑΛΛΑΞΕ μια προπόνηση.\n\nΤι άλλαξε:\nΏρα: 17:00 – 18:30 → 18:00 – 19:30\nΓήπεδο: Academy Pitch 2 → Pitch 3');
  });

  it('several of one kind, and a mix', () => {
    const days = ['2026-10-14', '2026-10-21', '2026-10-28'];
    const three = greek(days.map((d, i) => notice(`n-${i}`, 'cancelled', { event_date: d }, { event_date: d, status: 'cancelled' })));
    expect(three.subject).toBe('Ακυρώθηκαν 3 προπονήσεις στο Trak');
    expect(three.text).toContain('Ο προπονητής σας ΑΚΥΡΩΣΕ 3 προπονήσεις.');
    // Trak's own "Training" title is the Greek word.
    expect(three.text).toContain('Προπόνηση\nΤετ 14 Οκτ, 17:00 – 18:30');
    expect(three.text).not.toMatch(/\bTraining\b/);
    const mixed = greek([notice('n-1', 'published', match, match), notice('n-2', 'cancelled', {}, { status: 'cancelled' })]);
    expect(mixed.subject).toBe('2 αλλαγές στο πρόγραμμα του Trak');
    expect(mixed.text).toContain('σε κάποιο από αυτά, πατήστε «Απουσία»');
  });

  it('a coach title of their own stays as typed', () => {
    expect(greek([notice('n-1', 'published', {}, { title: 'Φιλικό τουρνουά', event_type: 'tournament' })]).text)
      .toContain('Ο προπονητής σας πρόσθεσε ένα τουρνουά.\n\nΦιλικό τουρνουά');
  });

  it('the HTML stays plain ASCII', () => {
    // eslint-disable-next-line no-control-regex
    expect(greek([notice('n-1', 'published', match, match)]).html).toMatch(/^[\x00-\x7f]*$/);
  });
});

describe('the reminder in Greek', () => {
  const reminder = (events: ReminderEvent[]): ClaimedReminder => ({ user_id: 'guardian-1', email: 'g@example.org', day: '2026-11-07', events });
  const ev = (over: Partial<ReminderEvent>): ReminderEvent => ({
    ...event(over), id: 'ev-1', kit: null, squad: 'U15', academy: 'Synthetic FC', child_names: [], ...over } as ReminderEvent);

  it('a match', () => {
    const [{ email }] = composeReminderEmails(reminder([ev({ ...match, kit: 'White' })]), 'el');
    expect(email.subject).toBe('Υπενθύμιση: Αγώνας, Σάβ 7 Νοε');
    expect(email.text).toBe([
      'Γεια σας,',
      'Πλησιάζει: αγώνας με Panionios U14 (εκτός).',
      'Σάββατο 7 Νοεμβρίου, 17:00 – 18:30\nAcademy Pitch 2\nΠαρακαλούμε να είστε εκεί έως τις 16:15\nΕμφάνιση: White',
      `${CANT}\n${SCHEDULE}`,
      'Απενεργοποιήστε αυτές τις υπενθυμίσεις στο Trak: Ρυθμίσεις → Ειδοποιήσεις.',
      FOOT_ONE,
    ].join('\n\n'));
  });

  it('a plain training', () => {
    const [{ email }] = composeReminderEmails(reminder([ev({ event_date: '2026-11-07' })]), 'el');
    expect(email.subject).toBe('Υπενθύμιση: Προπόνηση, Σάβ 7 Νοε');
    expect(email.text).toContain('Πλησιάζει: προπόνηση.');
  });
});

describe('each person gets their own language', () => {
  it('Greek for el; English for anything else, never picked, or a failed lookup', async () => {
    const of = await emailLanguages(['a', 'b', 'c'], async () => new Map([['a', 'el'], ['b', 'en'], ['c', null]]));
    expect([of('a'), of('b'), of('c'), of('missing')]).toEqual(['el', 'en', 'en', 'en']);
    const failed = await emailLanguages(['a'], async () => { throw new Error('down'); });
    expect(failed('a')).toBe('en');
    expect((await emailLanguages(['a'], undefined))('a')).toBe('en');
  });

  const sender = () => {
    const sent: PlainEmail[] = [];
    return { sent, send: vi.fn(async (m: PlainEmail): Promise<SendResult> => { sent.push(m); return { sent: true, id: 'x' }; }) };
  };

  it('one change, a Greek parent and an English one', async () => {
    const { sent, send } = sender();
    const both = [{ user_id: 'greek', email: 'gr@example.org' }, { user_id: 'english', email: 'en@example.org' }];
    const languages = vi.fn(async () => new Map([['greek', 'el']]));
    const d = { send, languages, sleep: async () => {}, now: () => 0, recordDelivery: async () => {}, finish: async () => {} } as unknown as EventEmailDependencies;
    await deliver([notice('n-1', 'cancelled', {}, { status: 'cancelled' }, both)], d, { notices: 0, emails: 0, failed: 0 });
    expect(languages).toHaveBeenCalledWith(['greek', 'english']);
    expect(sent.map(m => [m.to, m.text.split('\n')[0]])).toEqual([['gr@example.org', 'Γεια σας,'], ['en@example.org', 'Hello,']]);
  });

  it('reminders too', async () => {
    const { sent, send } = sender();
    const d = { send, languages: async () => new Map([['greek', 'el']]), sleep: async () => {}, now: () => 0, finish: async () => {} } as unknown as ReminderDependencies;
    const r = (user_id: string): ClaimedReminder => ({ user_id, email: `${user_id}@example.org`, day: '2026-10-14',
      events: [{ ...event(), id: 'ev-1', kit: null, squad: 'U15', academy: 'Synthetic FC', child_names: [] } as ReminderEvent] });
    await deliverReminders([r('greek'), r('english')], d, { reminders: 0, emails: 0, failed: 0 });
    expect(sent.map(m => m.subject)).toEqual(['Υπενθύμιση: Προπόνηση, Τετ 14 Οκτ', 'Training reminder on Wed 14 Oct']);
  });
});
