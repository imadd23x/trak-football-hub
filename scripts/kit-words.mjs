#!/usr/bin/env node
// TRAK-792 (Languages extra 4): Trak's emails and phone calendar say a match's
// kit in each reader's language, with the same words the app's screens use.
// The server can't read the app's word files, so this copies the kit words of
// every language (src/locales/<language>/events.json) to
// supabase/functions/_shared/kit-words.ts. Run it after a kit word changes or
// a language is added: kit-line-trak792.test.ts fails until the two match.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const LOCALES = resolve('src/locales')
const OUT = resolve('supabase/functions/_shared/kit-words.ts')

/** The kit words one language's events.json holds, as the server reads them. */
function kitWords(events) {
  const pick = prefix => Object.fromEntries(Object.entries(events)
    .filter(([key]) => key.startsWith(prefix)).map(([key, word]) => [key.slice(prefix.length), word]))
  return {
    slotKit: pick('slotKit_'),
    color: pick('color_'),
    pattern: pick('patternIn_'),
    describe: events.describe,
    describePattern: events.describePattern,
    kitLine: events.kitLine,
  }
}

const languages = readdirSync(LOCALES, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
const words = Object.fromEntries(languages.map(code => [code, kitWords(JSON.parse(readFileSync(join(LOCALES, code, 'events.json'), 'utf8')))]))

writeFileSync(OUT, `// Written by scripts/kit-words.mjs from src/locales/<language>/events.json:
// don't edit it here. Change the words there, then run node scripts/kit-words.mjs.
// TRAK-792: the words a match's kit line is said with, in every language Trak has.

export interface KitWords {
  /** "Home kit", by slot. */
  slotKit: Record<string, string>;
  /** Each colour's name, by its English name. */
  color: Record<string, string>;
  /** Each pattern's word in the kit's sentence ("stripes"), by pattern. */
  pattern: Record<string, string>;
  /** "{{shirt}} shirt{{pattern}}, {{trim}} trim, {{shorts}} shorts, {{socks}} socks". */
  describe: string;
  /** " with {{color}} {{pattern}}". */
  describePattern: string;
  /** "{{slotKit}}: {{kit}}". */
  kitLine: string;
}

export const KIT_WORDS: Record<string, KitWords> = ${JSON.stringify(words, null, 2)};
`)
console.log(`Wrote ${OUT}: kit words in ${languages.join(', ')}`)
