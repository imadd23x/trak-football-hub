import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-990: a page loads as its outline. Its loading words are only ever its spoken label, never on the screen, and a
   sentence nothing says any more is gone from the locales. */

const root = resolve(__dirname, '..')
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? (/^(__tests__|locales)$/.test(entry.name) ? [] : files(join(dir, entry.name)))
    : /\.tsx?$/.test(entry.name) && !/\.(test|stories)\./.test(entry.name) ? [join(dir, entry.name)] : [])
const sources = files(root).map(path => ({ path: path.slice(root.length + 1), code: readFileSync(path, 'utf8') }))
const loading = readdirSync(join(root, 'locales/en')).flatMap(file => {
  const words = JSON.parse(readFileSync(join(root, 'locales/en', file), 'utf8')) as Record<string, unknown>
  return Object.entries(words).filter(([, says]) => typeof says === 'string' && /^Loading\b/.test(says)).map(([key]) => `${file.slice(0, -5)}:${key}`)
})

describe('TRAK-990: no page shows loading words', () => {
  it('finds the spoken loading labels', () => expect(loading.length).toBeGreaterThan(10))

  it('says a loading sentence only as a label', () => {
    const shown = sources.flatMap(({ path, code }) => loading.filter(key =>
      code.split('\n').some(line => new RegExp(`(^\\s*|>\\s*)\\{t\\(['"]${key}['"]`).test(line))).map(key => `${path}: ${key}`))
    expect(shown).toEqual([])
  })

  it('has no loading words written into a page', () => {
    const shown = sources.filter(({ code }) => />\s*Loading\b[^<{]*</.test(code)).map(({ path }) => path)
    expect(shown).toEqual([])
  })

  it('keeps no loading sentence that nothing uses', () => {
    const all = sources.map(({ code }) => code).join('\n')
    expect(loading.filter(key => !all.includes(key))).toEqual([])
  })
})
