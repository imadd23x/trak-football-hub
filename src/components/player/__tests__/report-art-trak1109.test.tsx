import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ChapterSticker, crestInitials, KickerMark, ReportCrest, ReportPoster, Scribble } from '@/components/player/story/ReportArt'
import type { ChapterKey } from '@/lib/report-chapters'

/* TRAK-1109 (Report look 2/11): the report's drawn pieces, decoration in the report tokens only. Synthetic names. */

afterEach(cleanup)

const CHAPTERS: ChapterKey[] = ['overview', 'progress', 'matchdays', 'training', 'coach', 'next']
/** Every class on the piece and inside it that sets a colour. */
const colours = (root: Element) => [root, ...root.querySelectorAll('*')]
  .flatMap(el => (el.getAttribute('class') ?? '').split(/\s+/))
  .filter(c => /^(?:fill|stroke|text|bg)-(?!\[)/.test(c) && !/^text-(?:note|meta|caption|body|heading|card|title|figure)$/.test(c))

describe('TRAK-1109 the report art', () => {
  it('draws six chapter stickers, hidden from screen readers, in report colours', () => {
    for (const chapter of CHAPTERS) {
      const svg = render(<ChapterSticker chapter={chapter} />).container.querySelector('svg')!
      expect([chapter, svg.getAttribute('aria-hidden'), svg.dataset.sticker]).toEqual([chapter, 'true', chapter])
      expect(colours(svg).every(c => c.includes('-report-'))).toBe(true)
      cleanup()
    }
  })

  it('the poster: the jersey on a lime circle, or the clipboard on a cream one, hidden and still without motion', () => {
    const jersey = render(<ReportPoster name="Alex Costa" shirt={8} />).container.firstElementChild!
    expect(jersey.getAttribute('aria-hidden')).toBe('true')
    expect(jersey.querySelector('[data-surname]')?.textContent).toBe('COSTA')
    expect(jersey.querySelector('circle.fill-report-lime')).not.toBeNull()
    expect(colours(jersey).every(c => c.includes('-report-') || c.startsWith('fill-report'))).toBe(true)
    cleanup()
    const coach = render(<ReportPoster coach />).container.firstElementChild!
    expect(coach.getAttribute('aria-hidden')).toBe('true')
    expect(coach.querySelector('img')?.getAttribute('alt')).toBe('')
    expect(coach.querySelector('circle.fill-report-paper')).not.toBeNull()
    expect(coach.querySelector('[data-jersey]')).toBeNull()
    const motion = coach.querySelector('img')!.getAttribute('class')!.split(' ').filter(c => /animate|fade|slide|duration/.test(c))
    expect(motion.length).toBeGreaterThan(0)
    expect(motion.every(c => c.startsWith('motion-safe:'))).toBe(true)
  })

  it('two posters on a page keep their own dots', () => {
    const { container } = render(<><ReportPoster name="Alex Costa" shirt={8} /><ReportPoster coach /></>)
    const ids = [...container.querySelectorAll('pattern')].map(p => p.id)
    expect(new Set(ids).size).toBe(2)
    for (const id of ids) expect(container.querySelector(`[fill="url(#${id})"]`)).not.toBeNull()
  })

  it("the scribble and the kicker mark are hidden, the mark in its chapter's accent", () => {
    expect(render(<Scribble />).container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    cleanup()
    const accent = Object.fromEntries(CHAPTERS.map(chapter => {
      const svg = render(<KickerMark chapter={chapter} />).container.querySelector('svg')!
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.querySelector('path')!.getAttribute('d')!.match(/z/g)).toHaveLength(3)
      cleanup()
      return [chapter, colours(svg)]
    }))
    expect(accent).toEqual({ overview: ['text-report-orange'], progress: ['text-report-ink'], matchdays: ['text-report-ink'],
      training: ['text-report-peach-mark'], coach: ['text-report-iris-mark'], next: ['text-report-ink'] })
  })

  it("the academy's crest is its logo, or its initials drawn when it has none or the logo fails", () => {
    const logo = render(<ReportCrest home name="Riverside Academy" logo="/logos/riverside.png" />).container.querySelector('img')!
    expect([logo.getAttribute('src'), logo.getAttribute('alt')]).toEqual(['/logos/riverside.png', ''])
    fireEvent.error(logo)
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('[data-crest="home"] text')?.textContent).toBe('RA')
    cleanup()
    const drawn = render(<ReportCrest home name="Riverside Academy" logo={null} />).container.querySelector('svg')!
    expect([drawn.dataset.crest, drawn.getAttribute('aria-hidden'), drawn.querySelector('text')?.textContent]).toEqual(['home', 'true', 'RA'])
  })

  it('an opponent always gets a drawn crest, never a logo', () => {
    const svg = render(<ReportCrest name="Hill Park" logo="/logos/hill-park.png" />).container.querySelector('svg')!
    expect(document.querySelector('img')).toBeNull()
    expect([svg.dataset.crest, svg.querySelector('text')?.textContent]).toEqual(['away', 'HP'])
    expect(svg.querySelector('path')!.getAttribute('class')).toContain('fill-report-iris-mark')
  })

  it('gives long names and Greek names sensible initials', () => {
    expect(Object.fromEntries(['Hill Park', 'Eastbank', 'FC Barcelona', 'Olympiacos FC', 'AEK Athens', 'ΠΑΟΚ',
      'Άρης Θεσσαλονίκης', 'Athletic Club of Northern Greece Youth Academy', 'Vale City U16', 'Ένωση Νέων Ποδοσφαιριστών', 'hill park', '']
      .map(name => [name, crestInitials(name)])))
      .toEqual({ 'Hill Park': 'HP', Eastbank: 'E', 'FC Barcelona': 'B', 'Olympiacos FC': 'O', 'AEK Athens': 'AEK', ΠΑΟΚ: 'ΠΑΟΚ',
        'Άρης Θεσσαλονίκης': 'ΑΘ', 'Athletic Club of Northern Greece Youth Academy': 'ACN', 'Vale City U16': 'VC',
        'Ένωση Νέων Ποδοσφαιριστών': 'ΕΝΠ', 'hill park': 'HP', '': '' })
  })

  it('writes no colour code and links nothing remote', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/player/story/ReportArt.tsx'), 'utf8')
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(\s*\d|https?:\/\//i)
  })
})
