import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { Jersey } from '@/components/player/Jersey'

/* TRAK-1075 (Player reports 2/12): the upright jersey, lettered from props. Synthetic names only. */

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const lettering = (container: HTMLElement) => ({
  surname: container.querySelector('[data-surname]')?.textContent,
  shirt: container.querySelector('[data-shirt]')?.textContent ?? null,
})

describe('TRAK-1075 the jersey', () => {
  it('letters the surname above the number, from props', () => {
    const { container } = render(<Jersey name="Alex Costa" shirt={8} />)
    expect(lettering(container)).toEqual({ surname: 'COSTA', shirt: '8' })
    const [name, number] = [...container.querySelectorAll('text')]
    expect(name.compareDocumentPosition(number) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps a compound surname, accents, a one-word name, a Greek name and two digits', () => {
    expect(lettering(render(<Jersey name="Virgil van Dijk" shirt={4} />).container).surname).toBe('VAN DIJK')
    expect(lettering(render(<Jersey name="Pelé" shirt={10} />).container)).toEqual({ surname: 'PELÉ', shirt: '10' })
    expect(lettering(render(<Jersey name="Γιώργος Παπαδόπουλος" shirt={99} />).container)).toEqual({ surname: 'ΠΑΠΑΔΌΠΟΥΛΟΣ', shirt: '99' })
  })

  it('leaves the back bare without a number, never a made-up one', () => {
    const { container } = render(<Jersey name="Alex Costa" shirt={null} labelled />)
    expect(lettering(container)).toEqual({ surname: 'COSTA', shirt: null })
    expect(screen.getByRole('img', { name: 'Shirt: Costa' })).toBeTruthy()
  })

  it('names itself only when alone, so a screen reader beside the name hears it once', async () => {
    const { container } = render(<Jersey name="Alex Costa" shirt={8} />)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('img')).toBeNull()
    cleanup()
    await showLanguage('el')
    render(<Jersey name="Alex Costa" shirt={8} labelled />)
    expect(screen.getByRole('img', { name: 'Φανέλα: Costa, αριθμός 8' })).toBeTruthy()
  })

  it('stays upright: the entry fades and rises only, and only with motion allowed', () => {
    const svg = render(<Jersey name="Alex Costa" shirt={8} />).container.querySelector('svg')!
    const motion = svg.getAttribute('class')!.split(' ').filter(c => c.includes('animate') || c.includes('slide') || c.includes('rotate') || c.includes('spin'))
    expect(motion.every(c => c.startsWith('motion-safe:'))).toBe(true)
    expect(motion.some(c => /rotate|spin|skew/.test(c))).toBe(false)
  })

  it('uses its own local art, with nothing lettered or remote', () => {
    const svg = render(<Jersey name="Alex Costa" shirt={8} />).container.querySelector('svg')!
    expect(svg.querySelector('image')?.getAttribute('href')).not.toMatch(/^https?:/)
    const source = readFileSync(join(process.cwd(), 'src/components/player/Jersey.tsx'), 'utf8')
    expect(source).not.toMatch(/COSTA|#[0-9a-f]{3,6}\b|https?:\/\//i)
  })
})
