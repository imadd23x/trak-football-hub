/**
 * TRAK-895: on a Greek page every rating-band word is Greek: the coach's and the family's report, the player's level,
 * this season's columns, My card, and the band pill. English stays word for word. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { BANDS } from '@/lib/types'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { SeasonColumns, YourLevel } from '@/components/player/ReportsLook'
import { ShirtCard } from '@/components/player/ShirtCard'
import { AssessmentBands } from '@/components/player/AssessmentBands'
import { BandPill } from '@/components/trak/BandPill'
import type { FamilyReport, PlayerReport, ReportAssessment } from '@/lib/player-report'

const rated = (day: string, score: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = { squad_player_id: 'sq', player_name: 'Paolo Maldini', squad: 'U16', season_starts_on: '2026-08-01',
  period_from: '2026-10-26', report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, matches: [], objectives: [],
  trainings: { attended: 0, total: 0 }, assessments: [rated('2026-10-25', 5), rated('2026-11-29', 8)] } as unknown as PlayerReport
const sent = [{ evaluation_id: 'ev', sent_at: '2026-11-29T18:00:00Z', note: '', report }] as unknown as FamilyReport[]
const scores = { work_rate: 10, tactical: 8, attitude: 5, technical: 3, physical: 1, coachability: 8 }

/** Everything read or heard on the page: the text, the labels and the titles. */
const said = () => {
  const { container } = render(<><ReportBands report={report} /><YourLevel reports={sent} /><SeasonColumns reports={sent} next={null} />
    <ShirtCard name="Paolo Maldini" level={8} counts={{ matches: 1, goals: 0, assists: 0 }} />
    <AssessmentBands scores={scores} /><BandPill band="steady" /></>)
  const labels = [...container.querySelectorAll('[aria-label],[title]')].flatMap(e => [e.getAttribute('aria-label'), e.getAttribute('title')])
  return [container.textContent, ...labels].join(' | ')
}
const inWords = (text: string) => BANDS.map(b => b.word).filter(w => new RegExp(`\\b${w}\\b`).test(text) || text.includes(w))

afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-895: rating-band words', () => {
  it('are the English words in English', () => {
    const text = said()
    expect(inWords(text)).toEqual(['Exceptional', 'Good', 'Steady', 'Developing', 'Difficult'])
    expect(text).toContain('Up from Steady in October')
  })

  it('are all Greek in Greek, the change from the report before too', async () => {
    await showLanguage('el')
    const text = said()
    expect(inWords(text)).toEqual([])
    for (const word of ['Εξαιρετικός', 'Καλός', 'Σταθερός', 'Σε εξέλιξη', 'Δύσκολος', 'Ανέβηκε από Σταθερός']) expect(text).toContain(word)
  })
})
