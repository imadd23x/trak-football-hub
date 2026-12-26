import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newUses, report, scan } from './check-design.mjs'

const PAGE = 'pages/coach/Example.tsx'
const rules = (code, path = PAGE) => scan(path, code).map(use => use.rule)

test('each rule finds what it forbids', () => {
  assert.deepEqual(rules('<p style={{ color: "#ff0000" }} />'), ['Colours'])
  assert.deepEqual(rules('<p className="text-[13px]" />'), ['Text sizes'])
  assert.deepEqual(rules('<p className="text-sm" />'), ['Text sizes'])
  assert.deepEqual(rules('<p className="font-bold" />'), ['Weights'])
  assert.deepEqual(rules('<h2 className="text-heading">Kits</h2>'), ['Headings'])
  assert.deepEqual(rules('<button type="button">Save</button>'), ['Buttons'])
  assert.deepEqual(rules('<div className="rounded-2xl border border-line bg-surface p-5" />'), ['Cards'])
  assert.deepEqual(rules('<span className="rounded-full bg-raised px-2 text-note">Sent</span>'), ['Status'])
  assert.deepEqual(rules('<div className="rounded-[14px]" />'), ['Corners'])
  assert.deepEqual(rules('<p>Loading your team</p>'), ['Loading words'])
})

test('it leaves alone what the rules allow', () => {
  assert.deepEqual(rules('<p className="text-body font-medium text-ink rounded-2xl shadow-[0_1px_2px_rgba(0,0,0,.1)]" />'), [])
  assert.deepEqual(rules('<h1 className="text-title">Squad</h1>'), [])
  assert.deepEqual(rules('<h2 id="a" className="sr-only">Squad</h2>'), [])
  assert.deepEqual(rules('<h2 id="a" className={`${SECTION_LABEL} mb-3`}>Squad</h2>'), [])
  assert.deepEqual(rules('const term = SECTION_LABEL\n<h3 className={term}>Squad</h3>'), [], "a file's own name for the shared class")
  assert.deepEqual(rules("const term = 'text-body'\n<h3 className={term}>Squad</h3>"), ['Headings'])
  assert.deepEqual(rules('<Chip className="min-h-11 rounded-full border border-line px-4 text-caption" />'), [], 'a tall pill is pressed')
  assert.deepEqual(rules('<i className="rounded-[2px]" /><i className="rounded-[var(--radius-menu-item)]" />'), [])
  assert.deepEqual(rules('// 16 − 1 − 5\n<i className="rounded-[10px]" />'), [], 'a corner with its sum beside it')
  assert.deepEqual(rules("// never text-[13px]\n/* or <button> */\nconst says = `Don't`"), [])
})

test('it reads screens only: not a test, a story, a library or the shared pieces', () => {
  const button = '<button />'
  for (const path of ['pages/__tests__/a.test.tsx', 'stories/A.stories.tsx', 'components/arc/a.tsx', 'components/ui/a.tsx', 'components/trak/standard/a.tsx', 'index.css']) {
    assert.deepEqual(rules(button, path), [], path)
  }
})

test('a use names its file and line', () => {
  assert.deepEqual(scan(PAGE, '\n\n  <p className="text-sm" />'), [{ rule: 'Text sizes', path: PAGE, line: 3, says: '<p className="text-sm" />' }])
})

test('a line that moved is not new; a second copy of it is', () => {
  const before = scan(PAGE, '<button />')
  assert.deepEqual(newUses(scan('pages/Other.tsx', '\n<button />'), before), [])
  assert.equal(newUses(scan(PAGE, '<button />\n<button />'), before).length, 1)
})

const rule = { name: 'Buttons', ceiling: 1, use: "Arc's Button" }
const two = scan(PAGE, '<button />\n<button />')

test('over the ceiling it names the piece to use and the line this branch added', () => {
  const says = report(two, () => [two[1]], [rule]).join('\n')
  assert.match(says, /Buttons +2 +1 OVER the ceiling of 1/)
  assert.match(says, /Use Arc's Button\./)
  assert.match(says, /src\/pages\/coach\/Example\.tsx:2 /)
  assert.doesNotMatch(says, /Example\.tsx:1 /)
})

test('it says when main went over, and lists every use when it cannot compare', () => {
  assert.match(report(two, () => [], [rule]).join('\n'), /None were added on this branch/)
  assert.match(report(two, () => null, [rule]).join('\n'), /Example\.tsx:1 [\s\S]*Example\.tsx:2 /)
})

test('at the ceiling it lists nothing, under it asks to lower it, and a waiting rule only counts', () => {
  const never = () => assert.fail('compared with main for nothing')
  assert.match(report(two, never, [{ ...rule, ceiling: 2 }]).join('\n'), /at its ceiling/)
  assert.match(report(two, never, [{ ...rule, ceiling: 3 }]).join('\n'), /lower it to 2/)
  assert.match(report(two, never, [{ ...rule, waits: 'TRAK-1' }]).join('\n'), /counted only, until TRAK-1 lands/)
})
