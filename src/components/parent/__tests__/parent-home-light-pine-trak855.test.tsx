/**
 * TRAK-855 (Light Pine 5/9), parent Home: what the TRAK-854 check found. P1 an objective's status is a word in its
 * colour, never a blue chip. P6 the season card's New is the Latest report's badge, not grey capitals. P5 Home's cards
 * are white with a thin line, like Latest report: no heavier or dark edges. P2 Recognition is a sentence-case heading.
 * P4 the calendar offer is a white card, not a tinted box.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { FamilySeasonCard } from '@/components/parent/FamilySeasonCard'
import { CARD } from '@/components/trak/standard/SectionCard'

vi.mock('@/lib/my-season', async original => ({
  ...(await original<typeof import('@/lib/my-season')>()),
  useMySeason: () => ({ data: {
    is_new: true,
    season_objectives: [{ id: 'so-1', title: 'Play out from the back' }],
    objectives: [{ id: 'po-1', title: 'Scan before you receive', status: 'open', current: 'some_progress', history: [] }],
  } }),
}))

const source = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8')
const child = { id: 'child-855', name: 'Paolo Rossi', squad_player_id: 'sq-855' } as never

describe('TRAK-855 parent Home in light Pine', () => {
  // TRAK-967 (Mist, Imad 22 Dec): an objective's status is a Mist pill, its colour only in the mark; no blue.
  it('P1: a status is a Mist pill: Not yet a fact, Some progress watch, On track good, Met done', () => {
    const tones = { not_yet: 'fact', some_progress: 'watch', on_track: 'good', met: 'done' } as const
    for (const [status, tone] of Object.entries(tones)) {
      const { container, unmount } = render(<ObjectiveStatusChip status={status as keyof typeof tones} />)
      const pill = container.firstElementChild as HTMLElement
      expect(pill).toHaveAttribute('data-status', tone)
      expect(pill.className).not.toMatch(/text-info|text-success|text-attention/)
      unmount()
    }
  })

  it('P5 + P6: a new season plan is a thin-edged white card whose New is the report badge, in sentence case', () => {
    render(<MemoryRouter><FamilySeasonCard child={child} /></MemoryRouter>)
    const card = screen.getByRole('region', { name: 'Season plan' })
    expect(card.className).toContain('border-line')
    expect(card.className).toContain('bg-surface')
    expect(card.getAttribute('style') ?? '').not.toMatch(/brand|box-shadow/)
    const marker = screen.getByText('New')
    expect(marker.closest('[class*="uppercase"]')).toBeNull()
    // TRAK-903: no amber; Some progress is ink words, its yellow only the Mist mark (TRAK-967).
    const progress = screen.getByText('Some progress').closest('[data-status]') as HTMLElement
    expect(progress).toHaveAttribute('data-status', 'watch')
    expect(progress.className.split(' ')).toContain('text-ink')
  })

  it('P5: a For you card has the thin line edge, not a heavier one', () => {
    const forYou = source('src/components/trak/ForYou.tsx')
    expect(forYou).not.toContain('border-[1.5px]')
    expect(forYou).toMatch(/rounded-2xl border border-line bg-surface/)
  })

  it('P2 + P5: Recognition is a sentence-case heading over a white family card', () => {
    const home = source('src/pages/parent/ParentHome.tsx')
    const block = home.slice(home.indexOf('const recognition ='), home.indexOf('</section>', home.indexOf('const recognition =')))
    expect(home).not.toContain('recognitionCaps')
    expect(block).not.toMatch(/MetadataLabel|bg-card border border-border/)
    expect(block).toMatch(/familyH2[\s\S]{0,80}family:recognition/)
    expect(block).toContain('CARD')
  })

  it('P4: the calendar offer is a white card, not a tinted box', () => {
    const prompt = source('src/components/trak/AddToCalendar.tsx').split('export function CalendarHomePrompt')[1]
    expect(prompt).not.toMatch(/--t-brand\) \/ 0\.0\d/)
    expect(prompt).toMatch(/rounded-2xl border border-line bg-surface/)
  })
})
