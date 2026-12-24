import { BandPill } from './BandPill'
import { Badge } from '@/components/arc/badge/badge'
import type { BandType } from '@/lib/types'
import { parseDisplayDate } from '@/lib/calendar'
import { RowButton } from '@/components/trak/standard'

interface MatchCardProps {
  opponent: string
  date: string
  scoreUs: number | null
  scoreThem: number | null
  /** TRAK-289: a Games match has no rating, so no band; its coach's review says so instead. */
  band: BandType | null
  review?: boolean
  competition?: string
  onClick?: () => void
}

export function MatchCard({ opponent, date, scoreUs, scoreThem, band, review = false, competition, onClick }: MatchCardProps) {
  // A date-only value is a calendar day, not UTC midnight — see parseDisplayDate.
  const parsed = parseDisplayDate(date)
  const formattedDate = parsed
    ? parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    : ''
  const result = scoreUs != null && scoreThem != null
    ? (scoreUs > scoreThem ? 'W' : scoreUs < scoreThem ? 'L' : 'D')
    : null
  const resultColor = result === 'W' ? 'rgb(var(--t-success))' : result === 'L' ? 'rgb(var(--t-danger))' : 'rgb(var(--t-ink))' // TRAK-903: a draw in ink, no amber

  return (
    <RowButton
      onClick={onClick}
      className="w-full flex items-center justify-between rounded-xl px-4 py-3 text-left active:scale-[0.99] transition-transform"
      style={{ background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))' }}
    >
      <div className="flex-1 min-w-0 mr-3">
        <p className="text-meta font-medium text-ink truncate">{opponent}</p>
        <p className="text-note text-ink-3 mt-[3px] tracking-[0.05em]"
          style={{ fontFamily: 'var(--t-font-mono)' }}>
          {formattedDate}{competition ? `, ${competition}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {result && (
          <span className="text-note font-semibold" style={{ color: resultColor, fontFamily: 'var(--t-font-mono)' }}>
            {result} {scoreUs}–{scoreThem}
          </span>
        )}
        {band ? <BandPill band={band} /> : review && <span className="arc"><Badge size="sm" tone="success">Coach’s evaluation</Badge></span>}
      </div>
    </RowButton>
  )
}
