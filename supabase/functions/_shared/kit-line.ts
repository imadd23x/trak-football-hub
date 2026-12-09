// TRAK-792 (Languages extra 4): a match's kit line in the reader's language.
//
// When a coach picks one of the team's kits, the event keeps it as English
// text, "Home kit: Burgundy shirt with white stripes, gold trim, white shorts,
// burgundy socks" (describeEventKit in src/lib/kit-templates.ts), and that
// text is all an event email, a reminder or the calendar feed carries.
// kitLine reads it back with the English words and says it with the reader's
// (kit-words.ts, copied from the app's own word files), exactly as the app's
// screens say it. Anything else, a coach's own words included, comes back as
// it came. Nothing is machine-translated: every word is one Trak ships.
import { KIT_WORDS, type KitWords } from './kit-words.ts';

/** The language Trak saves a kit line in. */
const SAVED_IN = 'en';
const BLANK = /\{\{(\w+)\}\}/g;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fill = (template: string, values: Record<string, string>) =>
  template.replace(BLANK, (_, blank: string) => values[blank] ?? '');
/** A template as a pattern: its own words as they are, each blank as `blank` says. */
const pattern = (template: string, blank: (name: string) => string) =>
  template.split(BLANK).map((piece, at) => (at % 2 ? blank(piece) : escape(piece))).join('');
/** One of these words, longest first. */
const oneOf = (words: string[]) => [...words].sort((a, b) => b.length - a.length).map(escape).join('|');

const saved = KIT_WORDS[SAVED_IN];
/** A colour as the saved line names it: one of Trak's colours, or the hex of one it has no name for. */
const COLOUR = `(?:${oneOf(Object.values(saved.color))}|#[0-9a-fA-F]{6})`;
const NEVER = '(?!)';
const WITH_PATTERN = pattern(saved.describePattern, name =>
  name === 'color' ? `(?<secondary>${COLOUR})` : name === 'pattern' ? `(?<pattern>${oneOf(Object.values(saved.pattern))})` : NEVER);
const KIT = pattern(saved.describe, name =>
  name === 'pattern' ? `(?:${WITH_PATTERN})?` : ['shirt', 'trim', 'shorts', 'socks'].includes(name) ? `(?<${name}>${COLOUR})` : NEVER);
const LINE = new RegExp(`^${pattern(saved.kitLine, name =>
  name === 'slotKit' ? `(?<slot>${oneOf(Object.values(saved.slotKit))})` : name === 'kit' ? KIT : NEVER)}$`, 'i');

/** The key a saved word stands for ("white" → "White"), or null. */
const keyOf = (words: Record<string, string>, said: string) =>
  Object.keys(words).find(key => words[key].toLowerCase() === said.toLowerCase()) ?? null;

/** The kit, read back from its saved line, said with `words`: as the app's describeKit and kitLine do. */
function say(parts: Record<string, string | undefined>, words: KitWords): string | null {
  const slot = keyOf(saved.slotKit, parts.slot ?? '');
  const patternKey = parts.pattern ? keyOf(saved.pattern, parts.pattern) : null;
  if (!slot || (parts.pattern && !patternKey)) return null;
  // A colour's name in the reader's words, or its hex when Trak has no name for it.
  const colour = (said: string) => {
    const key = keyOf(saved.color, said);
    return key ? words.color[key] : said.toUpperCase();
  };
  const lower = (said: string) => colour(said).toLowerCase();
  const shirt = parts.shirt ?? '';
  const withPattern = patternKey
    ? fill(words.describePattern, { color: lower(parts.secondary ?? ''), pattern: words.pattern[patternKey] })
    : '';
  const kit = fill(words.describe, {
    shirt: keyOf(saved.color, shirt) ? lower(shirt) : colour(shirt),
    pattern: withPattern,
    trim: lower(parts.trim ?? ''),
    shorts: lower(parts.shorts ?? ''),
    socks: lower(parts.socks ?? ''),
  });
  return fill(words.kitLine, { slotKit: words.slotKit[slot], kit: kit.charAt(0).toUpperCase() + kit.slice(1) });
}

/**
 * A kit line in `lang`. English, a language Trak has no kit words for, and any
 * text that isn't a line Trak saved (a coach's own words) come back unchanged.
 */
export function kitLine(text: string, lang: string): string {
  const words = KIT_WORDS[lang];
  if (!text || !words || lang === SAVED_IN) return text;
  const parts = LINE.exec(text)?.groups;
  return (parts && say(parts, words)) ?? text;
}
