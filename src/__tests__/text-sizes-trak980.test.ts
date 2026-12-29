import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import tailwind from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import config from '../../tailwind.config'
import { cn } from '@/lib/utils'

// TRAK-980 (Imad, 23 Dec): eight named text sizes, three kit-lettering sizes and four weights on every screen
// (docs/design-system/colour-and-type.md). Arc's own files keep Arc's sizes.
const SIZES = {
  'text-note': 12, 'text-meta': 13, 'text-caption': 14, 'text-body': 15, 'text-heading': 18, 'text-card': 20,
  'text-title': 28, 'text-figure': 36, 'kit-row': 22, 'kit-card': 44, 'kit-hero': 88,
}

const ROOT = join(process.cwd(), 'src')
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) return entry.name === '__tests__' || path === join(ROOT, 'components/arc') ? [] : files(path)
  return /\.tsx?$/.test(entry.name) ? [path] : []
})
const uses = (pattern: RegExp, skip: string[] = []) => files(ROOT).flatMap(path => {
  const name = path.slice(ROOT.length + 1)
  if (skip.includes(name)) return []
  return readFileSync(path, 'utf8').split('\n').flatMap((line, i) => [...line.matchAll(pattern)].map(m => `${name}:${i + 1} ${m[0]}`))
})
const css = readFileSync(join(ROOT, 'index.css'), 'utf8')

describe('named text sizes (TRAK-980)', () => {
  it('gives each name its size, in tailwind.config.ts', async () => {
    const raw = `<p class="${Object.keys(SIZES).join(' ')}">`
    const { root } = await postcss([tailwind({ ...config, content: [{ raw }] })]).process('@tailwind utilities', { from: undefined })
    const found: Record<string, number> = {}
    root.walkDecls('font-size', decl => {
      found[(decl.parent as postcss.Rule).selector.slice(1)] = Number(decl.value.match(/(\d+)px\)?$/)?.[1])
    })
    expect(found).toEqual(SIZES)
  })

  it('no screen writes a size of its own or uses one outside the list', () => {
    expect(uses(/text-\[/g)).toEqual([])
    expect(uses(/(?<![\w-])text-(?:xs|sm|base|lg|[2-9]?xl)(?![\w-])/g)).toEqual([])
  })

  it('kit lettering takes a kit size, and only kit lettering does', () => {
    expect(uses(/font-kit[^'"`]*\btext-(?:note|meta|caption|body|heading|card|title|figure)\b/g)).toEqual([])
  })

  it('no style attribute sets a size, but for artwork: drawings, the wordmark and the printed passport', () => {
    const artwork = ['components/trak/PitchDiagram.tsx', 'components/trak/AssessmentRadar.tsx', 'components/coach/SquadSwitcher.tsx',
      'components/parent/ParentFamily.tsx', 'components/coach/training/library/DrillPitch.tsx', 'components/player/use-fit.ts',
      'components/player/play-it-right/SpotRound.tsx', 'components/player/joining/MomentPitch.tsx', 'components/trak/Wordmark.tsx', 'pages/player/PlayerPassport.tsx']
    expect(uses(/fontSize\b/g, artwork)).toEqual([])
  })

  it('four weights: regular, medium, semibold and extra-bold', () => {
    expect(uses(/(?<![\w-])font-(?:thin|extralight|light|bold|black)(?![\w-])/g)).toEqual([])
    expect(uses(/fontWeight: (?:100|200|300|700|900)\b/g, ['pages/player/PlayerPassport.tsx'])).toEqual([])
  })

  it('cn keeps a named size beside a text colour, and the later of two sizes', () => {
    for (const name of Object.keys(SIZES)) expect(cn(name, 'text-ink')).toBe(`${name} text-ink`)
    expect(cn('text-caption', 'text-heading')).toBe('text-heading')
    expect(cn('kit-row', 'kit-card')).toBe('kit-card')
    // A kit size sets no line height, so it leaves the one beside it (the player's shirt badge).
    expect(cn('leading-none', 'kit-row')).toBe('leading-none kit-row')
  })

  it('on a laptop reading sizes step up 2 px and a kit row to 26 px; headings and big figures stay', () => {
    const rule = css.match(/:root\[data-layout="coach"\] \{[^}]*--size-note[^}]*\}/)?.[0] ?? ''
    expect(Object.fromEntries([...rule.matchAll(/--size-([\w-]+): (\d+)px/g)].map(m => [m[1], Number(m[2])])))
      .toEqual({ note: 14, meta: 15, caption: 16, body: 17, 'kit-row': 26 })
  })

  it('on a touch screen a text box shows every reading size at 16 px, so an iPhone does not zoom in', () => {
    const rule = css.match(/:is\(input, textarea, select\) \{[^}]*--size-note[^}]*\}/)?.[0] ?? ''
    expect([...rule.matchAll(/--size-([\w-]+): (\d+)px/g)].map(m => [m[1], Number(m[2])]))
      .toEqual([['note', 16], ['meta', 16], ['caption', 16], ['body', 16]])
  })

  it('nothing under 12 px in the base styles', () => {
    const small = [...css.matchAll(/font-size: ([\d.]+)px/g)].map(m => Number(m[1])).filter(px => px < 12)
    expect(small).toEqual([])
  })
})
