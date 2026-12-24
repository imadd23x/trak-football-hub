import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { NumberBlock, SECTION_LABEL, SectionCard, SectionLabel, StatusPill } from '@/components/trak/standard'

/** Design standard step 1 (TRAK-768): the shared pieces every page is rebuilt with. */
afterEach(cleanup)

describe('the standard pieces', () => {
  it('SectionLabel renders an h2 with the label style and its action', () => {
    render(<SectionLabel action={<button type="button">Edit</button>}>Season objectives</SectionLabel>)
    const heading = screen.getByRole('heading', { level: 2, name: 'Season objectives' })
    expect(heading.className).toBe(SECTION_LABEL)
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy()
  })

  /* TRAK-965 (Mist, Pen page wuASz): words always pine, colour only in the mark, bold only for what waits on you. */
  const pill = (el: JSX.Element) => render(el).container.firstElementChild as HTMLElement
  const mark = (p: HTMLElement) => p.querySelector('[data-mark]')

  it.each([
    ['needs', 'bar', 'bg-attention', 'font-semibold', 'text-ink'],
    ['watch', 'bar', 'bg-attention', 'font-medium', 'text-ink'],
    ['risk', 'bar', 'bg-danger', 'font-medium', 'text-ink'],
    ['good', 'bar', 'bg-success', 'font-medium', 'text-ink'],
    ['done', 'tick', 'text-success', 'font-medium', 'text-ink'],
  ] as const)('StatusPill %s: a %s mark in %s, %s %s words', (tone, kind, colour, weight, ink) => {
    const p = pill(<StatusPill tone={tone}>Words</StatusPill>)
    expect(mark(p)?.getAttribute('data-mark')).toBe(kind)
    expect(mark(p)?.getAttribute('class')).toContain(colour)
    expect(mark(p)?.getAttribute('aria-hidden')).toBe('true')
    expect(p.className).toContain(weight)
    expect(p.className).toContain(ink)
    expect(p.className).not.toMatch(/text-(success|danger|attention|on-attention)\b/)
    expect(p.textContent).toBe('Words')
  })

  it('StatusPill fact has no mark and quieter words', () => {
    const p = pill(<StatusPill tone="fact">Default</StatusPill>)
    expect(mark(p)).toBeNull()
    expect(p.className).toContain('text-ink-2')
    expect(p.className).toContain('pl-2.5')
  })

  it('StatusPill needs without a mark is still bold: No plan (Imad, 22 Dec)', () => {
    const p = pill(<StatusPill tone="needs" mark={false}>No plan</StatusPill>)
    expect(mark(p)).toBeNull()
    expect(p.className).toContain('font-semibold')
    expect(p.className).toContain('pl-2.5')
  })

  it('StatusPill band draws its bar in the band colour', () => {
    const p = pill(<StatusPill tone="band" color="rgb(1, 2, 3)">Steady</StatusPill>)
    expect((mark(p) as HTMLElement).style.background).toBe('rgb(1, 2, 3)')
  })

  it('StatusPill sizes: 26 px standard with 14 px words, 22 px compact with 13 px', () => {
    expect(pill(<StatusPill tone="done">A</StatusPill>).className).toMatch(/min-h-\[26px\].*text-caption/)
    expect(pill(<StatusPill tone="done" size="sm">A</StatusPill>).className).toMatch(/min-h-\[22px\].*text-meta/)
  })

  it('StatusPill surfaces: mist on a card, white on the page, glass over a photo', () => {
    const card = pill(<StatusPill tone="fact">A</StatusPill>).className
    const page = pill(<StatusPill tone="fact" on="page">A</StatusPill>).className
    expect(card).toContain('bg-ground')
    expect(card).toContain('border-line/60')
    expect(page).toContain('bg-surface')
    expect(page).toMatch(/\bborder-line\b(?!\/)/)
    expect(card).toContain('[[data-event-photo]_&]:bg-ground/60')
  })

  it('NumberBlock exposes progress as a progressbar at 93 for 14/15', () => {
    render(<NumberBlock value="14 / 15" caption="have 1–2 objectives" progress={14 / 15} tone="needs" />)
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('93')
    expect((bar.firstElementChild as HTMLElement).className).toContain('bg-attention')
    expect(screen.getByText('14 / 15').className).toContain('tabular-nums')
  })

  it('NumberBlock omits the bar without progress', () => {
    render(<NumberBlock value="15" caption="players" />)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('SectionCard renders its title as h3, pill, action and footer in order', () => {
    render(<SectionCard title="Positions" pill={<StatusPill tone="done">All placed</StatusPill>}
      action={<button type="button">View pitch</button>} footer={<p>Footer</p>}><p>Body</p></SectionCard>)
    const card = screen.getByRole('region', { name: 'Positions' })
    const order = [within(card).getByRole('heading', { level: 3 }), within(card).getByText('All placed'),
      within(card).getByRole('button', { name: 'View pitch' }), within(card).getByText('Body'), within(card).getByText('Footer')]
    for (let i = 1; i < order.length; i++)
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(card.className).toContain('rounded-2xl')
  })

  it('no piece uses a colour outside the tokens', () => {
    const { container } = render(<>
      <SectionLabel>A</SectionLabel>
      {(['needs', 'watch', 'risk', 'done', 'good', 'fact'] as const).map(tone => <StatusPill key={tone} tone={tone}>{tone}</StatusPill>)}
      <NumberBlock value="1" caption="c" progress={0.5} />
      <SectionCard title="T" footer="F">B</SectionCard>
    </>)
    const classes = [...container.querySelectorAll('*')].map(el => el.getAttribute('class') ?? '').join(' ')
    expect(classes).not.toMatch(/(slate|emerald|amber|gray)-\d/)
  })
})

describe('SectionCard heading level', () => {
  it('can title a card with an h2 where no label sits above it', () => {
    render(<SectionCard title="Locked" titleAs="h2">Body</SectionCard>)
    expect(screen.getByRole('heading', { level: 2, name: 'Locked' })).toBeInTheDocument()
  })
})
