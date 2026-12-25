import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { rosterRows } from '@/lib/games/shared-plans'
import { useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { Tile } from '@/components/trak/standard'

/** Matches = the coach's records of the child playing (old log or Matches); Starts = the published matches they started
 *  (TRAK-844: the line-up's starters, who started in their place, and with no line-up who the coach marked);
 *  Training = attended / counted on the coach's rules (child_training_attendance), or none while nothing counts. */
async function fetchSeasonSoFar(childId: string, signal: AbortSignal) {
  const ids = (await rosterRows(childId, signal)).map(row => row.id)
  const [matches, reviews, training] = await Promise.all([
    supabase.from('matches').select('id').eq('user_id', childId).eq('logged_by_role', 'coach').abortSignal(signal).retry(false),
    ids.length ? supabase.from('game_review_for_family').select('started').in('squad_player_id', ids).abortSignal(signal).retry(false) : null,
    supabase.rpc('child_training_attendance', { p_child: childId }).abortSignal(signal).retry(false),
  ])
  for (const read of [matches, reviews, training]) if (read?.error) throw read.error
  const counted = training.data?.[0]
  return {
    matches: matches.data?.length ?? 0,
    starts: (reviews?.data ?? []).filter(row => row.started).length,
    training: counted ? `${counted.attended}/${counted.total}` : null,
  }
}

export const useSeasonSoFar = (childId: string) =>
  useQuery({ queryKey: ['season-so-far', childId], queryFn: ({ signal }) => fetchSeasonSoFar(childId, signal) })

export type Attendance = { attended: number; total: number } | null

/** TRAK-705/706: trainings attended of the counted ones alone (Stats and My card); null while the read has no row. */
export const useTrainingAttendance = (childId: string | undefined) => useQuery({
  queryKey: ['player-training-attendance', childId],
  queryFn: async ({ signal }): Promise<Attendance> => {
    const { data, error } = await supabase.rpc('child_training_attendance', { p_child: childId! }).abortSignal(signal)
    if (error) throw error
    return data?.[0] ?? null
  },
  enabled: !!childId,
})

/** The tiles. */
export function SeasonSoFarTiles({ data }: { data: Awaited<ReturnType<typeof fetchSeasonSoFar>> }) {
  const { t } = useTranslation()
  const stats: [string, number | string][] = [[t('family:tileMatches'), data.matches], [t('family:tileStarts'), data.starts]]
  if (data.training) stats.push([t('family:tileTraining'), data.training])
  // TRAK-989: the counts in kit lettering; where three tiles are too narrow for "21/24", the last takes a row of its own.
  const cols = 'flex flex-wrap gap-3 [&>*]:min-w-[7.5rem] [&>*]:flex-1'
  return <dl className={cols}>{stats.map(([label, value]) => <Tile key={label} label={label}>{value}</Tile>)}</dl>
}

/**
 * TRAK-441 slice 2.5b (mockup, 12 Nov): the family Home's Season so far, as tiles. Counts, never a rating. A failed read
 * shows nothing rather than a zero that isn't true.
 */
export function SeasonSoFar({ childId }: { childId: string }) {
  const { t } = useTranslation()
  const { data } = useSeasonSoFar(childId)
  if (!data) return null
  return <section aria-labelledby="season-so-far">
    <h2 id="season-so-far" className={`mb-2 ${SECTION_LABEL}`}>{t('common:seasonSoFar')}</h2>
    <SeasonSoFarTiles data={data} />
  </section>
}
