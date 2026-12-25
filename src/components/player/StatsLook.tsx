import { Link } from 'react-router-dom'
import type { DidJob } from '@/lib/games/evaluation'
import type { Attendance } from '@/components/player/SeasonSoFar'
import { jobStrip, matchCounts, matchDay, matchTitle, seasonTotals, type PlayerMatch } from '@/lib/player-matches'
import { useTranslation } from '@/lib/i18n'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-734 (Player look 11/15, index TRAK-723): Stats in the player look, the player's own season, never compared with
   anyone. Four tiles in kit lettering (Matches played of the squad's, Starts, Goals, Assists); Your jobs: Match jobs
   done of the matches played, one square per match played (oldest on the left, each opening its match's pop-up), the
   key, and Went beyond what we asked (TRAK-702's three counts, which left Matches in slice 7); then Trainings attended
   and Objectives on track (left for Development in TRAK-774). Left out: the match-by-match table (the strip and Matches cover it), the level ladder (in
   Reports), awards and minutes (L8). One column at every size, as the other player tabs (TRAK-752, TRAK-754). Reads:
   TRAK-705's and the season plan, all read elsewhere already. */

const SQUARE: Record<DidJob, string> = { yes: 'bg-success', partly: 'bg-warning', not_yet: 'bg-line' }

/** A count in kit lettering, with "of 11" beside it when it is out of something. */
function Count({ value, of, size = 'kit-card' }: { value: number; of?: number; size?: string }) {
  const { t } = useTranslation()
  return <>
    <span data-figure="" className={`font-kit leading-none text-ink ${size}`}>{value}</span>
    {of !== undefined && <span className="ml-1.5 text-caption text-ink-3">{t('common:ofTotal', { total: of })}</span>}
  </>
}

/** Matches played, Starts, Goals and Assists, two to a row. */
export function SeasonTiles({ matches }: { matches: PlayerMatch[] }) {
  const { t } = useTranslation()
  const c = seasonTotals(matches)
  const tiles: [string, number, number?][] = [
    [t('common:matchesPlayed'), c.played, c.of], [t('common:starts'), c.starts], [t('common:goals'), c.goals], [t('common:assists'), c.assists],
  ]
  return <dl className="m-0 grid grid-cols-2 gap-3">{tiles.map(([label, value, of]) =>
    <div key={label} className={`${CARD_EDGE} flex flex-col-reverse items-center gap-2 p-5 text-center laptop:p-6`}>
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="m-0"><Count value={value} of={of} /></dd>
    </div>)}
  </dl>
}

/** Match jobs done with one square per match played, the key, and Went beyond what we asked. */
export function YourJobs({ matches }: { matches: PlayerMatch[] }) {
  const { t } = useTranslation()
  const c = matchCounts(matches)
  const row = 'flex items-center justify-between gap-3 text-body text-ink'
  return <div className={`${CARD} grid gap-4`}>
    <p className={`${row} m-0`}><span>{t('common:matchJobsDone')}</span><span><Count value={c.jobsDone} of={c.played} size="kit-row" /></span></p>
    {/* At least 24 px a square; a long season wraps onto a second line. */}
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(24px,1fr))] gap-1.5 p-0">{jobStrip(matches).map(({ match, did }) => <li key={match.event_id}>
      <Link to={`/player/matches/${encodeURIComponent(match.event_id)}`}
        aria-label={t('common:jobSquare', { match: matchTitle(match), day: matchDay(match, 'd MMM'), how: t(did ? `common:didJob_${did}` : 'common:noJobGiven') })}
        className={`block h-7 rounded-md ${SQUARE[did ?? 'not_yet']} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`} />
    </li>)}</ul>
    <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-3">{(['yes', 'partly', 'not_yet'] as const).map(did =>
      <span key={did} className="inline-flex items-center gap-1.5"><span aria-hidden="true" className={`size-2 rounded-sm ${SQUARE[did]}`} />{t(`common:jobKey_${did}`)}</span>)}
    </p>
    <p className={`${row} m-0 border-t border-line pt-4`}><span>{t('common:wentBeyond')}</span><span><Count value={c.above} size="kit-row" /></span></p>
  </div>
}

/** Trainings attended of the counted ones, once any counts. Objectives on track left for Development (TRAK-774). */
export function StatRows({ training }: { training: Attendance }) {
  const { t } = useTranslation()
  const rows: [string, number, number][] = []
  if (training?.total) rows.push([t('common:trainingsAttended'), training.attended, training.total])
  if (!rows.length) return null
  return <dl className={`${CARD_EDGE} m-0 divide-y divide-line`}>{rows.map(([label, value, of]) =>
    <div key={label} className="flex items-center justify-between gap-3 px-5 py-4 laptop:px-6">
      <dt className="text-body text-ink">{label}</dt>
      <dd className="m-0"><Count value={value} of={of} size="kit-row" /></dd>
    </div>)}
  </dl>
}
