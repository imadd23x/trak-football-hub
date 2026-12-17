/** TRAK-868, live check 17 Dec: on a Greek page the line under the week strip read "Πέμπτη 17 Δεκεμβρίου · Today".
 *  The week picker is shared by the coach, player and parent week strips. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { WeekPicker, type WeekDay } from '@/components/arc/blocks/availability-picker/week-picker'

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const week = (full: string): WeekDay[] => [
  { id: 'wed', short: 'Wed', date: '16', full: 'Wednesday 16 December', events: [] },
  { id: 'thu', short: 'Thu', date: '17', full, today: true, events: [] },
]

describe("TRAK-868: the week strip's today line is in the language showing", () => {
  it('says Σήμερα on a Greek page', async () => {
    await showLanguage('el')
    render(<WeekPicker family title="Αυτή την εβδομάδα" subtitle="14–20 Δεκεμβρίου" days={week('Πέμπτη 17 Δεκεμβρίου')} />)
    expect(screen.getByText('Πέμπτη 17 Δεκεμβρίου · Σήμερα')).toBeInTheDocument()
    expect(screen.queryByText(/Today/)).toBeNull()
  })

  it('still says Today on an English page', () => {
    render(<WeekPicker family title="This week" subtitle="14–20 December" days={week('Thursday 17 December')} />)
    expect(screen.getByText('Thursday 17 December · Today')).toBeInTheDocument()
  })
})
