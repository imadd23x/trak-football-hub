/**
 * TRAK-407 (Languages 2/8): report day in Greek. A player's objectives on it, with their four answers, in the language
 * showing; the English stays word for word (evaluation-trak364 and UC-C04 hold it).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { emptyObjectives } from '@/lib/objective-progress'
import { ObjectivesSection } from '../Evaluation'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const show = () => render(<ObjectivesSection name="Nikos" open={[{ id: 'o1', title: 'Scan before receiving' }]}
  entry={emptyObjectives()} onChange={() => {}} />)

describe('TRAK-407: report day in Greek', () => {
  it('says it in English as before', () => {
    show()
    expect(screen.getByRole('heading', { name: 'Objectives' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Progress on Scan before receiving' })).toBeTruthy()
    for (const word of ['Not yet', 'Some progress', 'On track', 'Met']) expect(screen.getByText(word)).toBeTruthy()
    expect(screen.getByLabelText('Add another objective')).toBeTruthy()
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    show()
    expect(screen.getByRole('heading', { name: 'Στόχοι' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Πρόοδος: Scan before receiving' })).toBeTruthy()
    expect(screen.getByText('Σε καλό δρόμο')).toBeTruthy()
    expect(screen.getByLabelText('Προσθήκη άλλου στόχου')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Προσθήκη' })).toBeTruthy()
  })
})
