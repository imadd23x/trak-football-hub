import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { isPosition, POSITIONS, type Position } from '@/lib/positions'
import { POSITION_WORD, shortWord } from '@/lib/position-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-830 (IDP 20/27, index TRAK-810, v7 "the player page"): where a player has played this season, from the match
   evaluations the coach published (coach_player_lines, TRAK-828): a line they came on at or moved to counts once a match.
   The coach's page only; players and families see no change. */

export type LinesPlayed = Partial<Record<Position, number>>

/** Undefined while loading, and always with idp off, cached or not. */
export function useLinesPlayed(coachId: string, id: string, enabled: boolean) {
  const query = useQuery({
    queryKey: ['coach', coachId, 'lines-played', id], enabled,
    queryFn: async (): Promise<LinesPlayed> => {
      const { data, error } = await supabase.rpc('coach_player_lines', { p_squad_player_id: id })
      if (error) throw error
      return Object.fromEntries((data ?? []).filter(row => isPosition(row.line)).map(row => [row.line, row.matches]))
    },
  })
  return enabled ? query.data : undefined
}

/** Can also play on the coach's page: the coach's own list and every line played, never the main position, in the pitch's order. */
export const alsoWithPlayed = (also: Position[], played: LinesPlayed | undefined, main: string | null) =>
  POSITIONS.map(p => p.value).filter(line => line !== main && (also.includes(line) || !!played?.[line]))

/** The four lines on a small pitch, own goal on the left: each one's count, shaded by how often, the main position outlined. */
export function MatchesByPosition({ played, main }: { played: LinesPlayed; main: string | null }) {
  const { t } = useTranslation()
  const most = Math.max(1, ...Object.values(played))
  return <div className="grid gap-2">
    <p className="text-caption font-semibold text-ink-2" aria-hidden="true">{t('coachSquad:matchesByPosition')}</p>
    <div role="img" aria-label={`${t('coachSquad:matchesByPosition')}: ${POSITIONS.map(p => `${t(POSITION_WORD[p.value])} ${played[p.value] ?? 0}`).join(', ')}`}
      className="relative grid h-[118px] grid-cols-[.75fr_1fr_1fr_1fr] overflow-hidden rounded-xl border-2 border-pitch/40 bg-pitch/10">
      <i aria-hidden="true" className="absolute inset-y-0 left-1/2 -ml-px w-0.5 bg-pitch/40" />
      <i aria-hidden="true" className="absolute left-1/2 top-1/2 -ml-[23px] -mt-[23px] size-[46px] rounded-full border-2 border-pitch/40" />
      <i aria-hidden="true" className="absolute -left-0.5 top-[24%] h-[52%] w-[11%] border-2 border-pitch/40" />
      <i aria-hidden="true" className="absolute -right-0.5 top-[24%] h-[52%] w-[11%] border-2 border-pitch/40" />
      {POSITIONS.map(({ value }) => {
        const count = played[value] ?? 0
        return <div key={value} aria-hidden="true" data-line={value}
          className={`relative z-[1] flex flex-col items-center justify-center gap-px p-1 text-center text-ink [&+&]:border-l [&+&]:border-dashed [&+&]:border-pitch/40 ${value === main ? 'rounded-lg ring-2 ring-inset ring-brand' : ''}`}
          style={{ background: count ? `rgb(var(--t-pitch) / ${(0.12 + (count / most) * 0.33).toFixed(2)})` : undefined }}>
          <span className="whitespace-nowrap text-note font-semibold tracking-wide text-ink-2">{shortWord(value)}{value === main ? ` (${t('coachSquad:mainShort').toLocaleLowerCase()})` : ''}</span>
          <b className="text-title font-semibold leading-none tracking-tight">{count || '–'}</b>
          <span className="min-h-[13px] text-note text-ink-2">{count ? t('coachSquad:matchWord', { count }) : ''}</span>
        </div>
      })}
    </div>
  </div>
}
