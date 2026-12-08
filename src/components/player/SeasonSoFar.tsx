import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { rosterRows } from '@/lib/games/shared-plans'
import { useTranslation } from '@/lib/i18n'

/** Matches = the coach's records of the child playing (old log or Matches); Starts = those the shared plan said "starter";
 *  Training = attended / counted on the coach's rules (child_training_attendance), or none while nothing counts. */
async function fetchSeasonSoFar(childId: string, signal: AbortSignal) {
  const ids = (await rosterRows(childId, signal)).map(row => row.id)
  const [matches, reviews, plans, training] = await Promise.all([
    supabase.from('matches').select('id').eq('user_id', childId).eq('logged_by_role', 'coach').abortSignal(signal).retry(false),
    ids.length ? supabase.from('game_review_for_family').select('event_id').in('squad_player_id', ids).abortSignal(signal).retry(false) : null,
    ids.length ? supabase.from('game_for_family').select('event_id, role').in('squad_player_id', ids).abortSignal(signal).retry(false) : null,
    supabase.rpc('child_training_attendance', { p_child: childId }).abortSignal(signal).retry(false),
  ])
  for (const read of [matches, reviews, plans, training]) if (read?.error) throw read.error
  const played = new Set((reviews?.data ?? []).map(row => row.event_id))
  const counted = training.data?.[0]
  return {
    matches: matches.data?.length ?? 0,
    starts: (plans?.data ?? []).filter(row => row.role === 'starter' && played.has(row.event_id)).length,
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

/** The tiles. TRAK-698: with `to`, each tile is a link there (the player frame's Home, to Stats). */
export function SeasonSoFarTiles({ data, to }: { data: Awaited<ReturnType<typeof fetchSeasonSoFar>>; to?: string }) {
  const { t } = useTranslation()
  const stats: [string, number | string][] = [[t('family:tileMatches'), data.matches], [t('family:tileStarts'), data.starts]]
  if (data.training) stats.push([t('family:tileTraining'), data.training])
  const cols = `grid gap-3 ${stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`
  const tile = 'block rounded-2xl border border-line bg-surface p-5 laptop:p-6'
  const name = 'block text-sm text-ink-3'
  const number = 'mt-1 block text-[22px] font-medium leading-tight tracking-[-0.01em] text-ink tabular-nums'
  // A link can't sit inside a <dl>, so linked tiles are a list, each tile one link ("Matches 0").
  if (to) return <ul className={`${cols} m-0 list-none p-0`}>{stats.map(([label, value]) => <li key={label}>
    <Link to={to} className={`${tile} hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
      <span className={name}>{label}</span><span data-figure="" className={number}>{value}</span>
    </Link>
  </li>)}</ul>
  return <dl className={cols}>{stats.map(([label, value]) => <div key={label} className={tile}>
    <dt className={name}>{label}</dt>
    <dd data-figure="" className={number}>{value}</dd>
  </div>)}</dl>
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
    <h2 id="season-so-far" className="mb-2 text-lg font-medium text-ink">{t('common:seasonSoFar')}</h2>
    <SeasonSoFarTiles data={data} />
  </section>
}
