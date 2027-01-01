/**
 * TRAK-1112 (Report look 5/11, index TRAK-1107): the story's Progress as the report mockup's. The kicker "How you're
 * growing", a capital headline and one line for the skill showing, set phrases from its move and band (up, down,
 * held, a first result; a band or two), "Overall Steady → Good", and a paper card: "Technical progress", the chart
 * (the skill's band on each report day, the word over each point, the days under them) and a tile per skill (its band,
 * its arrow said for a screen reader). Selecting a tile, or an arrow key in the tiles, changes the headline, the line
 * and the chart. A first report has one point. The phrases are written for every skill in English and Greek. Sizes at
 * 320 px are the harness's to check (jsdom has no layout). Synthetic records.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Progress } from '@/components/player/story/Progress'
import type { FamilyReport, ReportAssessment } from '@/lib/player-report'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import en from '@/locales/en/common.json'
import el from '@/locales/el/common.json'

const rated = (day: string, v: Partial<ReportAssessment>): ReportAssessment => ({ id: `a-${day}`, day, scale: 'bands',
  work_rate: null, coachability: null, technical: null, tactical: null, physical: null, attitude: null, ...v } as ReportAssessment)
/** A season of three reports. Technical Developing → Steady → Good (a band up since the last), Tactical Good all along,
 *  Physical Steady → Good → Developing (two bands down), Attitude rated only now. Overall Steady, now Good. */
const season = ({ first = false } = {}): FamilyReport => ({
  evaluation_id: 'ev-1112', sent_at: '2026-12-06T18:00:00Z', note: '', coachName: null,
  report: {
    squad_player_id: 'sq-1112', player_name: 'Alex Costa', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-10-26',
    report_day: '2026-12-06', last_report_day: first ? null : '2026-10-25', before_season: null,
    report_days: first ? ['2026-12-06'] : ['2026-09-13', '2026-10-25', '2026-12-06'],
    assessments: [
      ...(first ? [] : [rated('2026-09-13', { technical: 3, tactical: 7, physical: 5 }), rated('2026-10-20', { technical: 5, tactical: 7, physical: 7 })]),
      rated('2026-12-04', { technical: 8, tactical: 7, physical: 3, attitude: 10 }),
    ],
    matches: [], objectives: [], trainings: { attended: 0, total: 0 }, scale: 'bands',
  },
} as unknown as FamilyReport)
const show = (one: FamilyReport) => render(<Progress one={one} chapter={{ key: 'progress', label: 'Progress' } as never} idp={false} />)
const headline = () => screen.getByRole('heading', { level: 2 })
const line = () => headline().nextElementSibling
const tiles = () => screen.getByRole('group', { name: 'Rating bands' })

afterEach(cleanup)

describe('TRAK-1112: the report’s Progress', () => {
  it('the kicker, the skill’s headline and line, Overall Steady → Good, the chart and a tile per skill', () => {
    show(season())
    expect(screen.getByRole('region', { name: 'How you’re growing' })).toBeInTheDocument()
    expect(headline()).toHaveTextContent('Up to Good.')
    expect(headline()).toHaveClass('kit-headline')
    expect(line()).toHaveTextContent('Your technical game moved up a band since 25 Oct.')
    expect(screen.getByText('Overall: Steady, now Good')).toHaveClass('sr-only')
    expect(screen.getByRole('heading', { level: 3, name: 'Technical progress' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /13 Sep Developing, 25 Oct Steady, 6 Dec Good/ })).toBeInTheDocument()
    const tabs = within(tiles()).getAllByRole('button')
    expect(tabs.map(tab => tab.textContent)).toEqual([
      'TechnicalUp from SteadyGood', 'TacticalSame band as the last reportGood', 'PhysicalDown from GoodDeveloping', 'AttitudeExceptional'])
    expect(tabs[0]).toHaveAttribute('aria-pressed', 'true')
    expect(tabs[0]).toHaveClass('bg-report-pine')
  })

  it('selecting a skill changes the headline, the line and the chart: two bands down, held, a first result', async () => {
    const user = userEvent.setup()
    show(season())
    await user.click(screen.getByRole('button', { name: /^Physical/ }))
    expect(headline()).toHaveTextContent('Down to Developing.')
    expect(line()).toHaveTextContent('Your physical game dropped 2 bands since 25 Oct. Ask your coach what will help next.')
    expect(screen.getByRole('heading', { level: 3, name: 'Physical progress' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /13 Sep Steady, 25 Oct Good, 6 Dec Developing/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Physical/ })).toHaveAttribute('aria-pressed', 'true')
    // The arrow keys move between the skills, not the chapter: back to Tactical, then on past Attitude to Technical.
    fireEvent.keyDown(tiles(), { key: 'ArrowLeft' })
    expect(headline()).toHaveTextContent('Still Good.')
    expect(line()).toHaveTextContent('Your tactical game stayed in the same band since 25 Oct.')
    fireEvent.keyDown(tiles(), { key: 'End' })
    expect(headline()).toHaveTextContent('Starting at Exceptional.')
    expect(line()).toHaveTextContent('Your first point on this chart. Each report from here adds one.')
    fireEvent.keyDown(tiles(), { key: 'ArrowRight' })
    expect(headline()).toHaveTextContent('Up to Good.')
  })

  it('a first report: one point, no arrows, the first-result phrases, the overall band alone', () => {
    const { container } = show(season({ first: true }))
    expect(headline()).toHaveTextContent('Starting at Good.')
    expect(container.querySelectorAll('circle')).toHaveLength(1)
    expect(screen.getByRole('img', { name: /6 Dec Good/ })).toBeInTheDocument()
    expect(screen.queryByText(/Up from|Down from|Same band/)).toBeNull()
    expect(screen.getByText('Overall: Good')).toHaveClass('sr-only')
  })

  it('every skill has its phrases in English and Greek', () => {
    for (const [lang, words] of [['en', en], ['el', el]] as const) {
      const has = (key: string) => typeof (words as Record<string, unknown>)[key] === 'string'
      for (const skill of Object.keys(ATTRIBUTE_WORD)) expect(has(`skillYour_${skill}`), `${lang} ${skill}`).toBe(true)
      for (const key of ['progressHead_up', 'progressHead_down', 'progressHead_same', 'progressHead_first', 'progressHead_rescaled',
        'progressLine_up_one', 'progressLine_up_other', 'progressLine_down_one', 'progressLine_down_other', 'progressLine_same',
        'progressLineStage_up_one', 'progressLineStage_up_other', 'progressLineStage_down_one', 'progressLineStage_down_other',
        'progressLineStage_same', 'progressLine_first', 'progressLine_rescaled', 'howYoureGrowing']) expect(has(key), `${lang} ${key}`).toBe(true)
    }
  })
})
