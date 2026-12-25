import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-852 (D1): Pen writes a coach screen's labels in sentence case, never in small spaced capitals. Kept: the month
   strip's weekday letters (Pen draws them in capitals) and the parked assistant, which the pilot doesn't show. */
const SRC = join(__dirname, '..', '..', '..')
const KEPT = ['components/coach/MonthStrip.tsx', 'pages/coach/CoachAssistant.tsx']
const files = ['components/coach', 'pages/coach'].flatMap(dir =>
  (readdirSync(join(SRC, dir), { recursive: true }) as string[])
    .filter(file => file.endsWith('.tsx') && !file.includes('__tests__'))
    .map(file => relative(SRC, join(SRC, dir, file))))
  .filter(file => !KEPT.includes(file))
  // TRAK-981: coach headings are the shared SECTION_LABEL, so its own file is a coach screen's label too.
  .concat('components/trak/standard/SectionLabel.tsx')

describe('coach screens (TRAK-852)', () => {
  it('draw no label in capitals', () => {
    const capitals = files.flatMap(file => readFileSync(join(SRC, file), 'utf8').split('\n')
      .flatMap((line, i) => /\buppercase\b/.test(line) ? [`${file}:${i + 1}`] : []))
    expect(capitals).toEqual([])
  })

  it('write the field labels of their forms in sentence case', () => {
    // .arc-trak-field labels the fields of New event, Give award, Announcement, Task and the match share.
    const css = readFileSync(join(SRC, 'components/arc/arc-theme.css'), 'utf8')
    const rule = css.slice(css.indexOf('.arc-trak-field > :first-child {'))
    expect(rule.slice(0, rule.indexOf('}'))).not.toMatch(/uppercase|letter-spacing|--t-font-mono/)
  })
})
