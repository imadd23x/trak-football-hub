/* TRAK-993 (DESIGN.md §13): counts what the design rules forbid in the screen files. Each rule keeps a count as its
   ceiling, so a count only goes down. Over it, the script names the lines this branch added and the shared piece to use.

   REPORTING ONLY (Imad, 23 Dec 2026): it always exits 0, on a push too. After a week of reports Imad decides whether it
   blocks. A rule with `waits` is counted but says nothing more until that issue lands.

   Run it with `npm run check:design`. When a count drops, lower its ceiling here in the same pull request. */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const STANDARD = 'components/trak/standard/'
/** The libraries, the tests and the stories are not screens. */
const NOT_SCREENS = /(^|\/)(__tests__|stories)\/|\.(test|stories)\.|^components\/(arc|ui)\/|^components\/trak\/kits\/KitTemplatesPreview\.tsx$/

// Colour data and fixed artwork. The same list, with a reason for each, is in src/__tests__/hard-coded-colours.test.ts.
const COLOUR_DATA = ['lib/types.ts', 'lib/coach-events.ts', 'lib/fixed-colours.ts', 'lib/card-export.ts', 'lib/kit-templates.ts',
  'pages/player/PlayerEvolutionCard.tsx', 'pages/player/PlayerPassport.tsx', 'components/trak/PitchDiagram.tsx',
  'components/trak/kits/KitIllustration.tsx', 'components/player/play-it-right/pixel-art.ts']
const COLOURS = [/#[0-9a-fA-F]{6}\b/, /['"`]#[0-9a-fA-F]{3}['"`]/, /rgba?\(\s*\d+\s*[, ]\s*\d+\s*[, ]\s*\d+/,
  /(?<![\w-])(text|bg|border|ring|divide|outline|placeholder)-(white|black)(?![\w-])/,
  /(?<![\w-])(text|bg|border|ring|divide|outline|placeholder|from|to|via)-(amber|sky|emerald|red|green|blue|yellow|orange|rose|pink|purple|violet|lime|teal|cyan|indigo|slate|gray|zinc|neutral|stone)-\d{2,3}\b/]
const SHADOW = /shadow-\[[^\]]*\]|boxShadow:\s*'[^']*'|textShadow:\s*'[^']*'/g

/** Every match, as its place in the code. */
const all = pattern => ({ code }) => [...code.matchAll(pattern)].map(match => match.index)
/** Every string of classes that has all of these. Quotes only split the code, so an apostrophe in a sentence does no harm. */
const classes = (...needs) => ({ code }) => {
  const found = []
  let at = 0
  for (const piece of code.split(/["'`]/)) {
    if (needs.every(need => need.test(piece))) found.push(at + piece.search(needs[0]))
    at += piece.length + 1
  }
  return found
}
const cls = names => new RegExp(`(?<![\\w-])(?:${names})(?![\\w-])`)

export const RULES = [
  { name: 'Colours', ceiling: 0, use: 'a role token, such as text-ink or bg-surface', skip: COLOUR_DATA,
    find: ({ code }) => {
      let at = 0
      return code.split('\n').flatMap(line => {
        const start = at
        at += line.length + 1
        return COLOURS.some(colour => colour.test(line.replace(SHADOW, ''))) ? [start + line.search(/\S/)] : []
      })
    } },
  { name: 'Text sizes', ceiling: 0, use: 'a named size: text-note, -meta, -caption, -body, -heading, -card, -title or -figure',
    find: all(/text-\[|(?<![\w-])text-(?:xs|sm|base|lg|[2-9]?xl)(?![\w-])|font-kit[^'"`]*\btext-(?:note|meta|caption|body|heading|card|title|figure)\b/g) },
  { name: 'Weights', ceiling: 0, use: 'font-normal, font-medium, font-semibold or font-extrabold',
    find: all(/(?<![\w-])font-(?:thin|extralight|light|bold|black)(?![\w-])/g) },
  { name: 'Headings', ceiling: 110, use: 'SectionLabel, SECTION_LABEL on its own element, or the title of a SectionCard', skip: [STANDARD],
    // The shared class has other names (TRAK-981), some of them a file's own. A heading only a screen reader meets has no look.
    find: ({ code }) => {
      const own = [...code.matchAll(/const (\w+) = (?:SECTION_LABEL|familyH2)\b/g)].map(match => match[1])
      const fine = new RegExp(`sr-only|\\b(?:${['SECTION_LABEL', 'familyH2', ...own].join('|')})\\b`)
      return [...code.matchAll(/<h[2-6](?=[\s>])/g)].map(match => match.index)
        .filter(at => !fine.test((code.slice(at, at + 400).split(/(?<!=)>/)[0].match(/className=[\s\S]*/) ?? [''])[0]))
    } },
  { name: 'Buttons', ceiling: 0, use: "Arc's Button, or IconButton, RowButton, Chip or TextButton", skip: [STANDARD],
    find: all(/<(?:motion\.)?button\b|components\/ui\/button['"]/g) },
  { name: 'Cards', ceiling: 0, use: 'SectionCard, or its class CARD or CARD_EDGE on a list, a link or an article', skip: [STANDARD, 'components/coach/PhotoCard.tsx'],
    find: classes(cls('rounded-[23]xl'), cls('border|border-2'), cls('bg-surface|bg-card')) },
  { name: 'Status', ceiling: 12, use: 'StatusPill, if it says a status', skip: [STANDARD],
    // A pill 36 px or taller is pressed or typed in, so it says no status.
    find: classes(cls('rounded-full'), cls('text-(?:note|meta|caption)'), cls('px-[\\d.]+'), cls('(?:border|bg)(?:-[\\w/-]+)?'), /^(?!.*\bh-(?:9|1\d)\b)/s) },
  { name: 'Corners', ceiling: 0, use: 'rounded-2xl, rounded-xl, rounded-sm or rounded, or write the sum beside it (spacing-and-corners.md)',
    // Tokens are fine, and so are 2 px on a thin bar and a corner with its sum in a comment, such as 16 − 1 − 5.
    find: ({ code, text }) => [...code.matchAll(/(?<![\w-])rounded(?:-[a-z]{1,2})?-\[(?!var\(|inherit|2px)[^\]]+\]/g)].map(match => match.index)
      .filter(at => {
        const line = code.slice(0, at).split('\n').length - 1
        return !/\d+\s*[−–-]\s*\d+\s*[−–-]\s*\d+/.test(text.split('\n').slice(Math.max(0, line - 2), line + 1).join('\n').replace(/className=.*?["'`]/g, ''))
      }) },
  { name: 'Loading words', ceiling: 0, use: "the page's outline (Outline.tsx), with the words as its spoken label",
    find: all(/>\s*Loading\b[^<{]*</g) },
]

/** Blanks comments and keeps every place, so a rule that names a class in a comment is not a use of it. */
const blank = text => text.replace(/\/\*[\s\S]*?\*\/|(?<![:"'`\w])\/\/[^\n]*/g, comment => comment.replace(/[^\n]/g, ' '))

/** What one file has against each rule: [{ rule, path, line, says }]. */
export function scan(path, text) {
  if (!/\.tsx?$/.test(path) || NOT_SCREENS.test(path)) return []
  const file = { text, code: blank(text) }
  const lines = text.split('\n')
  return RULES.filter(rule => !rule.skip?.some(skip => path.startsWith(skip))).flatMap(rule => rule.find(file).map(at => {
    const line = file.code.slice(0, at).split('\n').length
    return { rule: rule.name, path, line, says: lines[line - 1].trim() }
  }))
}

/** The report's lines. `added(rule)` gives the uses this branch added, or null when that can't be told. */
export function report(found, added, rules = RULES) {
  const out = ['Design check (reporting only, nothing is blocked)']
  for (const rule of rules) {
    const uses = found.filter(use => use.rule === rule.name)
    const over = uses.length - rule.ceiling
    const note = rule.waits ? `counted only, until ${rule.waits} lands`
      : over > 0 ? `${over} OVER the ceiling of ${rule.ceiling}`
        : over < 0 ? `ceiling ${rule.ceiling}: lower it to ${uses.length} in scripts/check-design.mjs` : 'at its ceiling'
    out.push(`  ${rule.name.padEnd(14)}${String(uses.length).padStart(4)}  ${note}`)
    if (rule.waits || over <= 0) continue
    out.push(`      Use ${rule.use}.`)
    const mine = added(rule.name)
    if (mine?.length === 0) { out.push('      None were added on this branch: main went over.'); continue }
    const show = mine ?? uses
    if (!mine) out.push("      Can't compare with main here, so this lists every use:")
    out.push(...show.slice(0, 15).map(use => `      src/${use.path}:${use.line}  ${use.says.slice(0, 110)}`))
    if (show.length > 15) out.push(`      and ${show.length - 15} more`)
  }
  return out
}

/** The uses in the changed files that main doesn't have. A line that only moved, even to another file, isn't new. */
export function newUses(now, before) {
  const had = new Map()
  const key = use => `${use.rule} ${use.says}`
  for (const use of before) had.set(key(use), (had.get(key(use)) ?? 0) + 1)
  return now.filter(use => {
    const left = had.get(key(use)) ?? 0
    if (left) had.set(key(use), left - 1)
    return !left
  })
}

function main() {
  const root = new URL('../src/', import.meta.url)
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 })
  const found = readdirSync(root, { recursive: true }).map(path => path.replaceAll('\\', '/')).filter(path => /\.tsx?$/.test(path)).sort()
    .flatMap(path => scan(path, readFileSync(new URL(path, root), 'utf8')))

  let mine
  const added = rule => {
    if (mine === undefined) {
      try {
        // A fork calls Trak's own repository "upstream".
        const main = git('for-each-ref', '--format=%(refname)', 'refs/remotes/upstream/main', 'refs/remotes/origin/main').trim().split('\n')
          .find((ref, _, refs) => ref.includes('upstream') || refs.length === 1)
        const base = git('merge-base', 'HEAD', main).trim()
        const paths = args => git('diff', '--name-only', '-z', '--relative', '--no-renames', ...args, base).split('\0').filter(Boolean)
        const changed = new Set([...paths(['--diff-filter=AM']), ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)])
        const before = paths(['--diff-filter=DM']).filter(path => /\.tsx?$/.test(path)).flatMap(path => scan(path, git('show', `${base}:./${path}`)))
        mine = newUses(found.filter(use => changed.has(use.path)), before)
      } catch { mine = null }
    }
    return mine && mine.filter(use => use.rule === rule)
  }
  console.log(report(found, added).join('\n'))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Reporting only: a fault in the check itself doesn't stop a push either.
  try { main() } catch (error) { console.log(`Design check could not run: ${error.message}`) }
}
