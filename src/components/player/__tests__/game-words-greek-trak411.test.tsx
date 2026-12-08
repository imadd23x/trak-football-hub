/**
 * TRAK-411 (Languages 6/8), part 3: the game plan, After the match, a parent's bands and the review's words in Greek.
 * English stays word for word.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { GamePlanSection } from '@/components/player/GamePlanSection'
import { GameReviewSection } from '@/components/player/GameReviewSection'
import { ParentAssessmentBands } from '@/components/parent/ParentFamily'
import { whatWeAsked, words, type Review } from '@/lib/games/reviews'
import type { SharedPlan } from '@/lib/games/share'
import type { ParentAssessment } from '@/lib/parent-assessments'

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const plan = { role: 'bench', updated: true, player: { goals: [{ title: 'Press high', looksLike: '' }], job: 'Hold the line', note: 'Well done' } } as unknown as SharedPlan
const review = { eventId: 'e', sessionId: 's', ourScore: 2, theirScore: 1, job: 'Hold the line', didJob: 'yes', expectation: 'usual',
  context: ['first_start'], against: 'above', coachName: 'Rami', note: 'Great game' } as Review
const bands = { id: 'a', created_at: '2026-11-01', coach_rating: 7, work_rate: 8, tactical: null, attitude: 7, technical: 7, physical: 7, coachability: 7, coach_user_id: null } as unknown as ParentAssessment

describe('TRAK-411: game words in Greek', () => {
  it('says it in English as before', () => {
    expect(whatWeAsked('usual', ['first_start'])).toBe('Your normal game. (first start)')
    expect(words(review)).toEqual({ didJob: 'You did your job', asked: 'Your normal game. (first start)', against: 'Went beyond what we asked' })
    render(<><GamePlanSection plan={plan} as="player" coachName="Rami" childName="" />
      <GameReviewSection review={review} as="player" childName="" /><ParentAssessmentBands assessment={bands} /></>)
    expect(screen.getByText('Your job · bench', { exact: false })).toBeInTheDocument()
    expect(screen.getAllByText('From Coach Rami · just for you')).toHaveLength(2)
    expect(screen.getByText('Final score 2–1')).toBeInTheDocument()
    expect(screen.getByText('Work Rate')).toBeInTheDocument()
    expect(screen.getByText('Not assessed')).toBeInTheDocument()
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    expect(words(review).against).toBe('Πέρα από ό,τι ζητήσαμε')
    expect(whatWeAsked('usual', ['first_start'])).not.toMatch(/normal|first/)
    render(<><GamePlanSection plan={plan} as="player" coachName={null} childName="" />
      <GameReviewSection review={review} as="player" childName="" /><ParentAssessmentBands assessment={bands} /></>)
    expect(screen.getByText('Οδηγίες')).toBeInTheDocument()
    expect(screen.getByText('Από τον προπονητή σου · μόνο για σένα')).toBeInTheDocument()
    expect(screen.getByText('Τελικό σκορ 2–1')).toBeInTheDocument()
    expect(screen.getByText('Μετά τον αγώνα')).toBeInTheDocument()
    expect(screen.queryByText('Work Rate')).toBeNull()
    expect(screen.queryByText('Not assessed')).toBeNull()
  })
})
