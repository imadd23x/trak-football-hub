// TRAK-412 (Languages 7/8): the words of Trak's own event emails (new, changed,
// cancelled) and reminders, in each language. English is Kostas's wording
// (TRAK-190, 20 Oct; TRAK-243, 21 Oct), word for word as before. Greek is its
// translation, formal (σας) for everyone, as in the sign-in emails, and uses
// the app's own words: Προπόνηση, Αγώνας, Τουρνουά, Εμφάνιση, «Απουσία».
//
// Greek nouns have genders, so every sentence that names a kind of event has
// its own words per kind instead of a shared "a"/"new".
import type { InviteLanguage } from './invite-language.ts';

export type Lang = InviteLanguage;
export type Kind = 'training' | 'match' | 'tournament' | 'other';
type PerKind = Record<Kind, string>;
export type Doing = 'published' | 'cancelled' | 'changed';

export interface EventWords {
  /** The date and number style for toLocaleDateString. */
  locale: string;
  hello: string;
  dateTbc: string;
  timeTbc: string;
  /** "Training", "Match": the kind on its own. */
  kind: PerKind;
  /** "Match vs X" and its side, "(away)". */
  matchVs: (opponent: string) => string;
  side: { home: string; away: string };
  /** "Your coach has CANCELLED a match." */
  openerOne: (doing: Doing, kind: Kind) => string;
  /** "Your coach has added 3 trainings to the schedule." `kinds` is null for a mix of kinds. */
  openerMany: (doing: Doing, count: number, kinds: Kind | null) => string;
  /** The word coloured red in the opener of a cancellation. */
  cancelledWord: string;
  /** Subjects: one event, several of one kind of change, a mix. */
  subjectOne: (doing: Doing, kind: Kind, day: string) => string;
  subjectMany: (doing: Doing, count: number, kinds: Kind | null) => string;
  subjectMixed: (count: number) => string;
  arriveBy: (time: string) => string;
  kit: (kit: string) => string;
  reason: (reason: string) => string;
  whatChanged: string;
  changeLine: { date: string; time: string; meet: string; venue: string };
  notSet: string;
  seeTheApp: string;
  more: (hidden: number) => string;
  cantMakeIt: (several: boolean) => string;
  seeSchedulePrefix: string;
  inThisSquad: string;
  whoToAsk: (several: boolean) => string;
  /** Reminders (TRAK-243). */
  comingUp: string;
  reminderSubject: (kind: Kind, day: string) => string;
  turnOff: string;
}

const EN_KIND: PerKind = { training: 'Training', match: 'Match', tournament: 'Tournament', other: 'Event' };
const EN_ONE: PerKind = { training: 'a training session', match: 'a match', tournament: 'a tournament', other: 'an event' };
const EN_WORD: PerKind = { training: 'training', match: 'match', tournament: 'tournament', other: 'event' };
const EN_MANY: PerKind = { training: 'trainings', match: 'matches', tournament: 'tournaments', other: 'events' };
const EN_VERB = { published: 'added', cancelled: 'CANCELLED', changed: 'CHANGED' } as const;
const enMany = (kinds: Kind | null) => (kinds ? EN_MANY[kinds] : 'events');

const en: EventWords = {
  locale: 'en-GB',
  hello: 'Hello,',
  dateTbc: 'date to be confirmed',
  timeTbc: 'time to be confirmed',
  kind: EN_KIND,
  matchVs: opponent => `Match vs ${opponent}`,
  side: { home: 'home', away: 'away' },
  openerOne: (doing, kind) => `Your coach has ${EN_VERB[doing]} ${EN_ONE[kind]}.`,
  openerMany: (doing, count, kinds) =>
    `Your coach has ${EN_VERB[doing]} ${count} ${enMany(kinds)}${doing === 'published' ? ' to the schedule' : ''}.`,
  cancelledWord: 'CANCELLED',
  subjectOne: (doing, kind, day) => (doing === 'published' ? `New ${EN_WORD[kind]} on ${day}` : `${EN_KIND[kind]} ${doing} on ${day}`),
  subjectMany: (doing, count, kinds) =>
    (doing === 'published' ? `${count} new ${enMany(kinds)} on Trak` : `${count} ${enMany(kinds)} ${doing} on Trak`),
  subjectMixed: count => `${count} schedule changes on Trak`,
  arriveBy: time => `Please arrive by ${time}`,
  kit: kit => `Kit: ${kit}`,
  reason: reason => `Reason: ${reason}`,
  whatChanged: 'What changed:',
  changeLine: { date: 'Date', time: 'Time', meet: 'Meet', venue: 'Venue' },
  notSet: 'not set',
  seeTheApp: 'see the Trak app',
  more: hidden => `...and ${hidden} more. See them all in Trak.`,
  cantMakeIt: several =>
    `If your child can't make it${several ? ' to any of these' : ''}, tap "Can't make it" in Trak so the coach knows.`,
  seeSchedulePrefix: 'See the full schedule: ',
  inThisSquad: 'You get this email because you or your child is in this squad on Trak.',
  whoToAsk: several =>
    `Questions about ${several ? 'these events' : 'this event'}? Ask your coach or academy.\nQuestions about the app? Email support@trakfootball.com`,
  comingUp: 'Coming up: ',
  reminderSubject: (kind, day) => `${EN_KIND[kind]} reminder on ${day}`,
  turnOff: 'Turn these reminders off in Trak: Settings → Notifications.',
};

const EL_KIND: PerKind = { training: 'Προπόνηση', match: 'Αγώνας', tournament: 'Τουρνουά', other: 'Δραστηριότητα' };
/** "μια προπόνηση", "έναν αγώνα": the object of "added"/"cancelled". */
const EL_ONE: PerKind = { training: 'μια προπόνηση', match: 'έναν αγώνα', tournament: 'ένα τουρνουά', other: 'μια δραστηριότητα' };
const EL_MANY: PerKind = { training: 'προπονήσεις', match: 'αγώνες', tournament: 'τουρνουά', other: 'δραστηριότητες' };
/** "Νέα προπόνηση", "Νέος αγώνας". */
const EL_NEW_ONE: PerKind = { training: 'Νέα προπόνηση', match: 'Νέος αγώνας', tournament: 'Νέο τουρνουά', other: 'Νέα δραστηριότητα' };
/** "νέες προπονήσεις", "νέοι αγώνες". */
const EL_NEW_MANY: PerKind = { training: 'νέες προπονήσεις', match: 'νέοι αγώνες', tournament: 'νέα τουρνουά', other: 'νέες δραστηριότητες' };
/** "η προπόνηση", "ο αγώνας": the subject of "was cancelled". */
const EL_THE: PerKind = { training: 'η προπόνηση', match: 'ο αγώνας', tournament: 'το τουρνουά', other: 'η δραστηριότητα' };
// Capitals as in the English: Greek capitals carry no accents.
const EL_VERB = { published: 'πρόσθεσε', cancelled: 'ΑΚΥΡΩΣΕ', changed: 'ΑΛΛΑΞΕ' } as const;
const elMany = (kinds: Kind | null) => (kinds ? EL_MANY[kinds] : 'δραστηριότητες');

const el: EventWords = {
  locale: 'el-GR',
  hello: 'Γεια σας,',
  dateTbc: 'η ημερομηνία θα επιβεβαιωθεί',
  timeTbc: 'η ώρα θα επιβεβαιωθεί',
  kind: EL_KIND,
  matchVs: opponent => `Αγώνας με ${opponent}`,
  side: { home: 'εντός', away: 'εκτός' },
  openerOne: (doing, kind) => `Ο προπονητής σας ${EL_VERB[doing]} ${EL_ONE[kind]}.`,
  openerMany: (doing, count, kinds) =>
    `Ο προπονητής σας ${EL_VERB[doing]} ${count} ${elMany(kinds)}${doing === 'published' ? ' στο πρόγραμμα' : ''}.`,
  cancelledWord: 'ΑΚΥΡΩΣΕ',
  subjectOne: (doing, kind, day) => (doing === 'published' ? `${EL_NEW_ONE[kind]}: ${day}`
    : `${doing === 'cancelled' ? 'Ακυρώθηκε' : 'Άλλαξε'} ${EL_THE[kind]}: ${day}`),
  subjectMany: (doing, count, kinds) => (doing === 'published'
    ? `${count} ${kinds ? EL_NEW_MANY[kinds] : 'νέες δραστηριότητες'} στο Trak`
    : `${doing === 'cancelled' ? 'Ακυρώθηκαν' : 'Άλλαξαν'} ${count} ${elMany(kinds)} στο Trak`),
  subjectMixed: count => `${count} αλλαγές στο πρόγραμμα του Trak`,
  arriveBy: time => `Παρακαλούμε να είστε εκεί έως τις ${time}`,
  kit: kit => `Εμφάνιση: ${kit}`,
  reason: reason => `Λόγος: ${reason}`,
  whatChanged: 'Τι άλλαξε:',
  changeLine: { date: 'Ημερομηνία', time: 'Ώρα', meet: 'Συνάντηση', venue: 'Γήπεδο' },
  notSet: 'δεν έχει οριστεί',
  seeTheApp: 'δείτε την εφαρμογή Trak',
  more: hidden => `...και ακόμα ${hidden}. Δείτε τα όλα στο Trak.`,
  cantMakeIt: several =>
    `Αν το παιδί σας δεν μπορεί να έρθει${several ? ' σε κάποιο από αυτά' : ''}, πατήστε «Απουσία» στο Trak για να το ξέρει ο προπονητής.`,
  seeSchedulePrefix: 'Δείτε όλο το πρόγραμμα: ',
  inThisSquad: 'Λαμβάνετε αυτό το email επειδή εσείς ή το παιδί σας είστε σε αυτή την ομάδα στο Trak.',
  whoToAsk: several =>
    `Ερωτήσεις για ${several ? 'αυτές τις δραστηριότητες' : 'αυτή τη δραστηριότητα'}; Ρωτήστε τον προπονητή ή την ακαδημία σας.\nΕρωτήσεις για την εφαρμογή; Στείλτε email στο support@trakfootball.com`,
  comingUp: 'Πλησιάζει: ',
  reminderSubject: (kind, day) => `Υπενθύμιση: ${EL_KIND[kind]}, ${day}`,
  turnOff: 'Απενεργοποιήστε αυτές τις υπενθυμίσεις στο Trak: Ρυθμίσεις → Ειδοποιήσεις.',
};

export const EVENT_WORDS: Record<Lang, EventWords> = { en, el };
export const wordsFor = (lang: Lang = 'en') => EVENT_WORDS[lang] ?? en;
/** The kind as the words key it: anything unknown is "other" (an event). */
export const kindOf = (eventType: string | null | undefined): Kind =>
  eventType === 'training' || eventType === 'match' || eventType === 'tournament' ? eventType : 'other';
