/** TRAK-814, live check 15 Dec: a U12 player (stages, no overall band) showed "Not assessed" on the coach's page, and
 *  the band word beside a bar stayed English on Greek screens ("Τεχνική Good"). */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { BandChip } from '@/components/arc/blocks/team-directory/squad-directory'

vi.mock('@/components/trak/parked', async original => ({ ...(await original<object>()), useFeature: () => false }))

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-814: band words in the language showing', () => {
  it('a bar says its band in Greek on a Greek screen', async () => {
    await showLanguage('el')
    render(<CategoryBar label="Τεχνική" score={8} />)
    expect(screen.getByText('Καλός')).toBeInTheDocument()
    expect(screen.queryByText('Good')).toBeNull()
  })

  it('the five-step bar says it too, to the eye and to a screen reader', async () => {
    await showLanguage('el')
    render(<CategoryBar label="Φυσική κατάσταση" score={4} steps />)
    expect(screen.getByRole('img', { name: 'Φυσική κατάσταση: Σε εξέλιξη' })).toBeInTheDocument()
  })
})

describe('TRAK-814: a player on stages has no overall band', () => {
  it('shows no "Not assessed" chip once assessed in stages', () => {
    const { container } = render(<BandChip band={null} staged />)
    expect(container).toBeEmptyDOMElement()
  })

  it('a player never assessed still says so', () => {
    render(<BandChip band={null} />)
    expect(screen.getByText('Not assessed')).toBeInTheDocument()
  })
})
