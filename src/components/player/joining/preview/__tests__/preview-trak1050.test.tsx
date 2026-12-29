/**
 * TRAK-1050 (Player onboarding 6/11, index TRAK-1044): the welcome's preview: Home, then the Game plan, on their own and
 * round again, with a pause. Everyone in it is invented.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { showLanguage } from '@/lib/i18n'
import { BEATS } from '../beats'
import Preview from '../Preview'

const motion = vi.hoisted(() => ({ off: false }))
vi.mock('motion/react', async original => ({ ...await original<typeof import('motion/react')>(), useReducedMotion: () => motion.off }))

const LOOP = BEATS.reduce((sum, beat) => sum + beat.ms, 0)
const toPlan = BEATS.slice(0, BEATS.findIndex(beat => beat.sheet)).reduce((sum, beat) => sum + beat.ms, 0)
/** Time passes, a beat at a time, as each one sets the next. */
const wait = (ms: number) => { for (let at = 0; at < ms; at += 50) act(() => { vi.advanceTimersByTime(50) }) }
const sheet = () => document.querySelector('[data-sheet="plan"]')!
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => { vi.useFakeTimers(); motion.off = false })
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('TRAK-1050: the welcome\'s preview', () => {
  it('plays on its own: Home, the Game plan over it, then round again', () => {
    render(<Preview />)
    expect(screen.getByText('Preview')).toBeInTheDocument()
    expect(sheet()).not.toHaveAttribute('data-open')
    wait(toPlan)
    expect(sheet()).toHaveAttribute('data-open')
    wait(LOOP - toPlan)
    expect(sheet()).not.toHaveAttribute('data-open')
    wait(toPlan)
    expect(sheet()).toHaveAttribute('data-open')
  })

  it('stops where it is on Pause, and goes on from there on Play', () => {
    render(<Preview />)
    wait(toPlan)
    press('Pause the preview')
    // Playing, it would be on Home again by now; a whole loop would end where it began.
    wait(LOOP - toPlan)
    expect(sheet()).toHaveAttribute('data-open')
    press('Play the preview')
    wait(LOOP - toPlan)
    expect(sheet()).not.toHaveAttribute('data-open')
  })

  it('with motion turned off, stands still until they press Play', () => {
    motion.off = true
    render(<Preview />)
    wait(toPlan)
    expect(sheet()).not.toHaveAttribute('data-open')
    press('Play the preview')
    wait(toPlan)
    expect(sheet()).toHaveAttribute('data-open')
  })

  it('shows the next match, the whole line-up with their own place, and their job; nothing in it can be pressed', () => {
    render(<Preview />)
    const drawn = screen.getByRole('img', { name: /^A preview of Trak: your next match, your place in the line-up and your job in it/ })
    expect(drawn).toHaveTextContent('In 4 days')
    expect(drawn).toHaveTextContent('Sat 10:30')
    expect(drawn).toHaveTextContent('You\'re starting, midfielder')
    const pitch = within(drawn).getByRole('group', { name: /4-3-3/ })
    expect(pitch.querySelectorAll('[data-you]')).toHaveLength(1)
    expect(pitch.querySelector('[data-you]')).toHaveTextContent('You')
    expect([...pitch.children].filter(child => child.tagName === 'DIV')).toHaveLength(11)
    expect(within(sheet() as HTMLElement).getByText('Play forward on the half-turn')).toBeInTheDocument()
    expect(drawn.querySelector('[inert]')).not.toBeNull()
    expect(within(drawn).getAllByRole('button').every(button => button.closest('[inert]'))).toBe(true)
  })

  it('in Greek', async () => {
    await showLanguage('el')
    onTestFinished(() => showLanguage('en'))
    render(<Preview />)
    expect(screen.getByText('Προεπισκόπηση')).toBeInTheDocument()
    const drawn = screen.getByRole('img', { name: /^Προεπισκόπηση του Trak/ })
    expect(drawn).toHaveTextContent('Ενδεκάδα')
    // No English left in it but Trak's own names.
    expect(drawn.textContent!.replace(/U16|Coach's Evaluation/g, '')).not.toMatch(/[A-Za-z]{2,}/)
  })
})
