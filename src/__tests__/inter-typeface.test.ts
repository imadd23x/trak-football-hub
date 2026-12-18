/**
 * Design standard step 1 (TRAK-768): Trak's typeface is Inter, served from our own site (the site allows fonts from our
 * origin only, and the users are children in the EU), with Greek, as the app ships in Greek.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..')
const css = readFileSync(join(ROOT, 'src', 'index.css'), 'utf8')
const SUBSETS = ['latin', 'latin-ext', 'greek']
const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]).filter(face => /font-family:\s*'Inter'/.test(face))
/** Every rule with its selector, comments taken out. */
const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ selector: m[1].trim(), body: m[2] }))

describe('Inter, self-hosted', () => {
  it('ships the three subsets and the licence', () => {
    for (const subset of SUBSETS) expect([subset, existsSync(join(ROOT, 'public', 'fonts', `inter-normal-variable-${subset}.woff2`))]).toEqual([subset, true])
    expect(existsSync(join(ROOT, 'public', 'fonts', 'Inter-OFL.txt'))).toBe(true)
  })

  it('declares one variable face per subset', () => {
    expect(faces).toHaveLength(3)
    for (const subset of SUBSETS) {
      const face = faces.find(f => f.includes(`/fonts/inter-normal-variable-${subset}.woff2`))
      expect([subset, !!face]).toEqual([subset, true])
      expect(face).toMatch(/font-weight:\s*100 900/)
      expect(face).toMatch(/font-display:\s*swap/)
    }
  })

  it('covers Greek', () => {
    const greek = faces.find(f => f.includes('greek.woff2'))
    expect(greek).toMatch(/unicode-range:[^;]*U\+0370-0377/)
  })

  // TRAK-858: Trak's text font is Instrument Sans (TRAK-725), with Inter for the Greek it lacks; Next-gen, Hellenic
  // Olympic and Gold write in Inter.
  it('is the Greek fallback of the base font, and the Next-gen themes\' font', () => {
    const settings = rules.filter(r => /--t-font(-mono)?:/.test(r.body))
    expect(settings.map(r => r.selector)).toEqual([':root', ':root.trak-nextgen'])
    for (const { selector, body } of settings)
      for (const [, value] of body.matchAll(/--t-font(?:-mono)?:\s*([^;]+);/g))
        expect([selector, value]).toEqual([selector, selector === ':root' ? "'Instrument Sans', 'Inter', system-ui, sans-serif" : "'Inter', system-ui, sans-serif"])
  })

  it('loads nothing from Google', () => {
    for (const file of ['index.html', 'src/index.css', 'vercel.json'])
      expect([file, readFileSync(join(ROOT, file), 'utf8')]).not.toEqual([file, expect.stringMatching(/fonts\.(googleapis|gstatic)\.com/)])
  })
})

/** TRAK-725 (player look 2/15): Instrument Sans for the look's text and Big Shoulders for kit lettering, self-hosted like
 *  Inter; since TRAK-858 the base look's, on every screen. Neither has Greek: Greek falls back to Inter (Imad, 4 Dec). */
describe("the player look's two fonts", () => {
  const LOOK = { 'Instrument Sans': ['instrument-sans-normal-variable', 'Instrument-Sans-OFL.txt'], 'Big Shoulders': ['big-shoulders-normal-800', 'Big-Shoulders-OFL.txt'] }

  it('ships Latin and Latin-ext with the licence, and no Greek', () => {
    for (const [family, [file, licence]] of Object.entries(LOOK)) {
      const own = rules.filter(r => r.selector === '@font-face' && r.body.includes(`'${family}'`))
      expect([family, own.map(r => r.body.match(/\/fonts\/([^']+)'/)![1]).sort()]).toEqual([family, [`${file}-latin-ext.woff2`, `${file}-latin.woff2`]])
      for (const { body } of own) {
        expect(existsSync(join(ROOT, 'public', 'fonts', body.match(/\/fonts\/([^']+)'/)![1]))).toBe(true)
        expect(body).toMatch(/font-display:\s*swap/)
        expect(body).not.toMatch(/U\+037/)
      }
      expect(existsSync(join(ROOT, 'public', 'fonts', licence))).toBe(true)
    }
  })

  // The base sets both; kit lettering is one rule for every look, the Next-gen themes included.
  it('is set in the base look', () => {
    const using = rules.filter(r => r.selector !== '@font-face' && /Instrument Sans|Big Shoulders/.test(r.body)).map(r => r.selector)
    expect(using).toEqual([':root', ':root .font-kit'])
  })

  it('kit lettering falls back to the look\'s text font, in bold', () => {
    const kit = rules.find(r => r.selector === ':root .font-kit')!.body
    expect(kit).toMatch(/font-family:\s*'Big Shoulders', var\(--t-font\);/)
    expect(kit).toMatch(/font-weight:\s*800;/)
  })
})
