import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SeasonObjectivesPart } from '@/components/coach/season-plan/SeasonObjectivesPart'
import { i18n, showLanguage, SOURCE_LANGUAGE, type Language } from '@/lib/i18n'
import type { SeasonPlan } from '@/lib/season-plan'

/* TRAK-948 (live run step 4.2): the season objectives pop-up drops the three helper lines that repeat or state the
   obvious, in English and Greek. The count, "Write your own" and the setup page's own lines stay. */
afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const LANGUAGES = [
  { lang: 'en' as Language, edit: 'Edit objectives', count: '0 of 3', own: 'Write your own', addOne: 'Add one',
    gone: ['Your changes wait under Not shared yet until you share them.', 'None yet.'] },
  { lang: 'el' as Language, edit: 'Επεξεργασία στόχων', count: '0 από 3', own: 'Γράψτε δικό σας', addOne: 'Προσθήκη',
    gone: ['Οι αλλαγές σας περιμένουν στο «Δεν έχουν σταλεί» μέχρι να τις στείλετε.', 'Κανένας ακόμα.'] },
]

describe('TRAK-948 the season objectives pop-up has no helper lines', () => {
  it.each(LANGUAGES)('$lang: no subtitle, no "None yet", no visible "Add one"; the count and suggestions stay', async ({ lang, edit, count, own, addOne, gone }) => {
    await act(async () => { await showLanguage(lang, { remember: false }) })
    render(<QueryClientProvider client={new QueryClient()}>
      <SeasonObjectivesPart coachId="c" squad="U16" plan={{ id: 'plan-1' } as SeasonPlan} saved={[]} removed={[]} measures={null} />
    </QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: edit }))
    const dialog = await screen.findByRole('dialog')

    for (const line of gone) expect(within(dialog).queryByText(line)).toBeNull()
    expect(dialog).not.toHaveAttribute('aria-describedby')
    // Hidden from sight, still a heading for a screen reader, so the + chips keep their meaning.
    expect(within(dialog).getByRole('heading', { level: 3, name: addOne })).toHaveClass('sr-only')
    expect(within(dialog).getByText(count)).toBeVisible()
    expect(within(dialog).getByRole('button', { name: own })).toBeEnabled()
  })
})
