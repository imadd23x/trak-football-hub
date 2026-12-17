/**
 * TRAK-855 (P14): Profile's consent cards in the look used Arc's button, which never wraps, so the Greek "Ανάκληση
 * συγκατάθεσης για το παιδί Marc-Andre ter Stegen" stretched the card 116 px past a 390 px phone (live, 17 Dec). The
 * look's consent buttons now wrap, drawn as Arc's secondary (12 px corners, white, thin line); danger keeps red words.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ConsentButton } from '@/components/parent/ParentConsentWithdrawal'

const LONG = 'Ανάκληση συγκατάθεσης για το παιδί Marc-Andre ter Stegen'

describe('TRAK-855 P14: the look\'s consent buttons wrap', () => {
  it('a long name wraps instead of widening the card', () => {
    render(<ConsentButton look className="min-h-11" onClick={() => {}}>{LONG}</ConsentButton>)
    const button = screen.getByRole('button', { name: LONG })
    expect(button.className).toContain('whitespace-normal')
    expect(button.className).not.toContain('whitespace-nowrap')
    expect(button.className).toContain('h-auto')
    expect(button.className).toMatch(/\brounded-xl\b.*\bborder-line\b.*\bbg-surface\b/)
    expect(button.querySelector('[class*="labelContent"]')).toBeNull()
  })

  it('danger keeps red words; today\'s skin keeps its own classes', () => {
    const { unmount } = render(<ConsentButton look danger className="min-h-11" onClick={() => {}}>Confirm</ConsentButton>)
    expect(screen.getByRole('button', { name: 'Confirm' }).className).toContain('text-danger')
    unmount()
    render(<ConsentButton look={false} className="min-h-11 h-auto whitespace-normal" onClick={() => {}}>Keep</ConsentButton>)
    expect(screen.getByRole('button', { name: 'Keep' }).className).not.toContain('bg-surface')
  })
})
