/**
 * TRAK-855 (Light Pine 5/9), parent Events and the pages it opens: what the TRAK-854 check found. P3 the training
 * history is one panel with "Show all", not a card a training; P2 its heading and the old match page's labels are
 * sentence case. P9 an event's details and Can't make it sit on a card, and the page loads as a skeleton, not
 * "Loading…". P11 the old match page has a breadcrumb, no glow, and Season so far's tiles. P12 a past match's two
 * badges stack, so the name and the date keep their room in Greek.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { TrainingHistory } from '@/components/player/TrainingHistory'
import { server } from '../../../../tests/msw/server'
import { rpc } from '../../../../tests/msw/supabase'

const source = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8')
const ROWS = Array.from({ length: 6 }, (_, i) => ({
  session_id: `s-${i}`, session_date: `2026-12-0${i + 1}`, focus: [`Focus ${i}`], attendance: 'present',
}))

describe('TRAK-855 parent Events in light Pine', () => {
  it('P2 + P3: the training history is one panel under a sentence-case heading, four rows, then Show all', async () => {
    server.use(rpc('family_training_history', () => ROWS))
    render(<MemoryRouter><TrainingHistory playerUserId="child-855" /></MemoryRouter>)
    const region = await screen.findByRole('region', { name: 'Training' })
    const heading = within(region).getByRole('heading', { name: 'Training' })
    expect(heading.className).not.toContain('uppercase')
    const list = await within(region).findByRole('list')
    expect(list.className).toMatch(/divide-y/)
    expect(list.className).toMatch(/rounded-2xl border border-line bg-surface/)
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    for (const row of within(list).getAllByRole('listitem')) expect(row.className).not.toMatch(/border/)
    await userEvent.click(within(region).getByRole('button', { name: 'Show all 6' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(6)
  })

  it('P9: the event page loads as a skeleton, and its details and Can\'t make it sit on a card', () => {
    const page = source('src/pages/parent/ParentEvent.tsx')
    expect(page).not.toContain('<ParentLoading')
    expect(page).toContain('<LoadingSkeleton')
    const match = source('src/components/player/FamilyMatch.tsx')
    expect(match).toMatch(/const logistics = [^\n]*\$\{card\}[^\n]*<EventDetails[^\n]*\{cantMakeIt\}/)
  })

  it('P11: the old match page has a breadcrumb, no glow or capitals, and Season so far\'s tiles', () => {
    const page = source('src/pages/player/PlayerMatchDetail.tsx')
    expect(page).not.toMatch(/radial-gradient|MetadataLabel|text-\[9px\]/)
    expect(page).toContain('<Breadcrumb')
    expect(page).toContain('rounded-2xl border border-line bg-surface p-5')
    for (const lang of ['en', 'el']) {
      const info = JSON.parse(source(`src/locales/${lang}/family.json`)).mdMatchInfo as string
      expect(info).not.toBe(info.toUpperCase())
    }
  })

  it('P12: a past match\'s badges stack at the row\'s end', () => {
    const list = source('src/components/player/PreviousMatches.tsx')
    expect(list).toMatch(/flex-col items-end[^\n]*\n[^\n]*reviewIn[\s\S]{0,200}matchResult/)
  })
})
