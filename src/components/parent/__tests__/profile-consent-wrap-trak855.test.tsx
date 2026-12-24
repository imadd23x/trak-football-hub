/**
 * TRAK-855 (P14): a child's full name in Greek, "Ανάκληση συγκατάθεσης για το παιδί Marc-Andre ter Stegen", stretched
 * Profile's consent card 116 px past a 390 px phone (live, 17 Dec), as Arc's button never wrapped. The consent buttons
 * are Arc's outlined and delete buttons with `wrap` (TRAK-985).
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ConsentButton } from '@/components/parent/ParentConsentWithdrawal'

const LONG = 'Ανάκληση συγκατάθεσης για το παιδί Marc-Andre ter Stegen'

describe('TRAK-855 P14: the consent buttons wrap', () => {
  it('a long name takes a second line instead of widening the card', () => {
    render(<ConsentButton onClick={() => {}}>{LONG}</ConsentButton>)
    expect(screen.getByRole('button', { name: LONG }).className).toMatch(/secondary.*wrap/)
  })

  it('taking consent away is the delete button', () => {
    render(<ConsentButton danger onClick={() => {}}>Confirm</ConsentButton>)
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toMatch(/danger/)
  })
})
