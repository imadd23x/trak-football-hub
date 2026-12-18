import { expect, it } from 'vitest'
import { BADGES } from '@/lib/badges'
import { BADGE_EDGE } from '@/lib/fixed-colours'

// TRAK-887: every badge's pin has its edge metal from Badges.pen's Premium page (a misspelt id would fall back to gold).
it('every badge has its own edge metal', () => {
  for (const badge of BADGES) expect(BADGE_EDGE[badge.id], badge.id).toMatch(/^#[0-9A-F]{6}$/)
  expect([BADGE_EDGE.kickoff, BADGE_EDGE.goal1, BADGE_EDGE.apps50, BADGE_EDGE.train100, BADGE_EDGE.mdec])
    .toEqual(['#C48C61', '#C3CED8', '#D9B479', '#F0C57F', '#CADEE7'])
})
