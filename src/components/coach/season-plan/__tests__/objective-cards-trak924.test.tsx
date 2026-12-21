import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SeasonObjectivesPart } from '@/components/coach/season-plan/SeasonObjectivesPart'
import { WeekRuler } from '@/components/coach/season-plan/WeekRuler'
import type { ObjectiveMeasure } from '@/lib/season-objective-measure'
import type { SeasonObjective, SeasonPlan } from '@/lib/season-plan'

/* TRAK-924 (Coach reimagined 3/6): the season plan's ruler and its season objective cards. */
afterEach(cleanup)

const objective = (id: string, title: string, phase: string | null, looksLike = ''): SeasonObjective =>
  ({ id, plan_id: 'plan-1', place: 1, title, looks_like: looksLike, phase, status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null }) as unknown as SeasonObjective
const measure = (id: string, matches: number, worked: number): ObjectiveMeasure =>
  ({ id, matches, worked, partly: matches - worked, didnt: 0, pct: Math.round((worked / matches) * 100), verdict: 'Good', stuck: false })
const cards = (measures: Map<string, ObjectiveMeasure> | null) => render(<QueryClientProvider client={new QueryClient()}>
  <SeasonObjectivesPart coachId="c" squad="U18" plan={{ id: 'plan-1' } as SeasonPlan} removed={[]} measures={measures}
    saved={[objective('so-1', 'Win it back within 5 seconds', 'transition', 'The nearest three press.'), objective('so-2', 'Play through the middle', 'in_possession')]} />
</QueryClientProvider>)

describe('TRAK-924 the season objective cards', () => {
  it('shows a fact tag, the title, what it looks like and a block per match, filled when it Worked', () => {
    cards(new Map([['so-1', measure('so-1', 7, 5)]]))
    const [first, second] = screen.getAllByRole('listitem')
    expect(within(first).getByRole('heading', { level: 3, name: 'Win it back within 5 seconds' })).toBeInTheDocument()
    expect(within(first).getByText('Transition').closest('[data-status]')).toHaveAttribute('data-status', 'fact')
    expect(within(first).getByText('The nearest three press.')).toBeInTheDocument()
    expect(first).toHaveTextContent('5 of 7worked')
    const blocks = [...first.querySelectorAll('i')]
    expect(blocks).toHaveLength(7)
    expect(blocks.filter(b => b.classList.contains('bg-brand'))).toHaveLength(5)
    // Not yet in a published match: said so, no blocks. No dots, no Good / Watch / At risk.
    expect(within(second).getByText('No match yet')).toBeInTheDocument()
    expect(second.querySelectorAll('i')).toHaveLength(0)
    expect(screen.queryByText(/^(Good|Watch|At risk)$/)).toBeNull()
    // A card is read, not pressed; the section's pencil edits.
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Edit objectives'])
  })

  it('leaves the measure out while it loads, or without Matches', () => {
    cards(null)
    expect(screen.queryByText('No match yet')).toBeNull()
    expect(screen.queryByText('worked')).toBeNull()
  })
})

describe('TRAK-924 the week ruler', () => {
  const ruler = (today: string, lastSent: string | null) => {
    const onEditSchedule = vi.fn(), onOpenReports = vi.fn()
    render(<WeekRuler startsOn="2026-09-01" endsOn="2027-05-30" every="4w" today={today} lastSent={lastSent} sharedOn="2026-09-01"
      onEditSchedule={onEditSchedule} onOpenReports={onOpenReports} />)
    return { onEditSchedule, onOpenReports }
  }

  it('says the season and its rhythm, and reads only the report weeks out', () => {
    ruler('2026-12-19', '2026-11-15')
    const season = screen.getByRole('region', { name: 'Season' })
    expect(season).toHaveTextContent('1 Sept 2026 – 30 May 2027')
    expect(within(season).getByText('Report every 4 weeks, on Sunday')).toBeInTheDocument()
    const weeks = within(season).getByRole('list', { name: 'Report weeks this season' })
    expect(weeks.querySelectorAll('li')).toHaveLength(39)
    expect(within(weeks).getAllByRole('listitem').map(li => li.textContent?.split('Report due')[0])).toEqual([
      'Report 1, Sun 20 Sep, sent', 'Report 2, Sun 18 Oct, sent', 'Report 3, Sun 15 Nov, sent', 'Report 4, Sun 13 Dec, due',
      'Report 5, Sun 10 Jan, to come', 'Report 6, Sun 7 Feb, to come', 'Report 7, Sun 7 Mar, to come', 'Report 8, Sun 4 Apr, to come',
      'Report 9, Sun 2 May, to come', 'Report 10, Sun 30 May, to come',
    ].map(text => expect.stringContaining(text)))
    // The one due says so; this week is the one highlighted; a pillar's title names its week.
    expect(weeks.querySelectorAll('[data-week="due"]')).toHaveLength(1)
    expect(weeks.querySelector('[data-week="today"]')).toHaveAttribute('title', 'Week of Mon 14 Dec')
    expect(weeks.querySelector('[data-week="due"]')).toHaveTextContent('Report due')
    expect(season).not.toHaveTextContent(/Today|weeks left/)
  })

  it('keeps "Report due" inside the card when the season\'s last report is the one due', () => {
    ruler('2027-05-30', '2027-05-02')
    const due = document.querySelector('[data-week="due"]')!
    expect(due).toHaveAttribute('title', 'Report 10, Sun 30 May')
    expect(due.querySelector('span[aria-hidden="true"]')).toHaveClass('right-0')
  })

  it('opens the schedule from the pencil and the reports from Open reports', () => {
    const { onEditSchedule, onOpenReports } = ruler('2026-12-19', '2026-11-15')
    screen.getByRole('button', { name: 'Edit schedule' }).click()
    expect(onEditSchedule).toHaveBeenCalledOnce()
    screen.getAllByRole('button', { name: 'Open reports' })[0].click()
    expect(onOpenReports).toHaveBeenCalledOnce()
  })
})
