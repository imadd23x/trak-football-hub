import { test, expect } from '@playwright/test'
import { openPlayer } from './player-tablet'

// TRAK-1088 (Imad, 29 Dec): My card's Your game as one card, with the report, the coach's update and the next report on
// one line at every size and in Greek. Production build, synthetic intercepted backend; test people are footballers.
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const rated = (day: string, technical: number, tactical: number) => ({ id: day, day, scale: 'bands', technical, tactical, physical: 7, attitude: 7, work_rate: null, coachability: null })
const REPORT = { evaluation_id: 'rep-1088', sent_at: `${iso(-20)}T18:00:00Z`, note: '', report: { squad_player_id: 'sq-1067', player_name: 'Lamine Yamal', squad: 'U16',
  season_starts_on: iso(-120), period_from: iso(-48), report_day: iso(-20), last_report_day: iso(-48), before_season: null, matches: [], objectives: [],
  trainings: { attended: 0, total: 0 }, assessments: [rated(iso(-48), 5, 3), rated(iso(-20), 7, 3)] } }
const { id: _id, day: _day, ...bands } = rated('', 7, 5)
const UPDATE = { id: 'as-1088', ...bands, published_at: `${iso(-6)}T10:00:00Z`, coach_name_snapshot: 'Xabi Alonso' }
// Report days every four weeks, back from the season's last: 20 days ago, then in 8.
const PLAN = { squad_player_id: 'sq-1067', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Asia/Dubai', starts_on: iso(-120), ends_on: iso(148), eval_every: '4w', eval_day: null,
  last_evaluation_on: iso(-20), position: 'Right wing', also_plays: [], roles: [], season_objectives: [], objectives: [], is_new: false, shared_at: `${iso(-120)}T10:00:00Z` }
const WORDS = {
  en: { game: 'Your game', report: /^Report/, open: 'Open the report', moved: 'Tactical: Steady, up from Developing', before: 'Technical: Good, up from Steady' },
  el: { game: 'Το παιχνίδι σου', report: /^Αναφορά/, open: 'Άνοιγμα αναφοράς', moved: 'Τακτική: Σταθερός, άνοδος από Σε εξέλιξη', before: 'Τεχνική: Καλός, άνοδος από Σταθερός' },
}

for (const [width, height, lang] of [[320, 640, 'en'], [390, 844, 'en'], [390, 844, 'el'], [820, 1180, 'en'], [1280, 800, 'en']] as const) {
  test(`${width} px, ${lang}: Home's link lands on the card, three days on one line, and Report shows its own bars`, async ({ page, context }) => {
    const words = WORDS[lang]
    for (const [read, body] of [['report_for_player', [REPORT]], ['coach_assessments', [UPDATE]], ['coach_shared_feedback', [{ body: 'Keep scanning before you receive.' }]], ['rpc/season_plan_for_player', [PLAN]]] as const)
      await page.route(url => url.pathname === `/rest/v1/${read}`, route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }))
    await context.addInitScript(lang => localStorage.setItem('trak.language', lang), lang)
    const errors = await openPlayer(page, context, { width, height }, '/player/card#assessment')
    const game = page.getByRole('region', { name: words.game })
    await expect(game.getByRole('img', { name: words.moved })).toBeVisible({ timeout: 15_000 })
    await expect(game).toContainText('Keep scanning before you receive.')
    await expect(game.getByRole('heading', { name: words.game })).toBeInViewport()

    // Each day's word is on one line, beside the next one's and not over it.
    const days = await game.getByRole('listitem').evaluateAll(items => items.map(item => {
      const range = document.createRange(); range.selectNodeContents(item.querySelectorAll('span[class*="whitespace-nowrap"]')[0])
      const word = range.getBoundingClientRect(), card = item.closest('ol')!.parentElement!.getBoundingClientRect()
      return { left: word.left, right: word.right, top: Math.round(word.top), lines: range.getClientRects().length, inside: word.left >= card.left && word.right <= card.right, height: item.firstElementChild!.getBoundingClientRect().height }
    }))
    expect(days).toHaveLength(3)
    days.forEach((day, i) => {
      expect(day).toMatchObject({ lines: 1, top: days[0].top, inside: true })
      if (i) expect(day.left).toBeGreaterThan(days[i - 1].right)
    })
    expect((await game.getByRole('button').first().boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

    await game.getByRole('button', { name: words.report }).click()
    await expect(game.getByRole('img', { name: words.before })).toBeVisible()
    await expect(game.getByRole('link', { name: words.open })).toHaveAttribute('href', '/player/development/reports/rep-1088')
    expect(errors).toEqual([])
  })
}
