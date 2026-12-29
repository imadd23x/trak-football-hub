import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Award, Crown, Medal, Star, Target, TrendingUp, Trophy, type LucideIcon } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { toPlayerEvent } from '@/lib/player-events'
import { currentLanguage, dateLocale, i18n, useTranslation } from '@/lib/i18n'
import { shownTitle } from '@/lib/event-title'

/* TRAK-747 (Awards 4/5, index TRAK-743): the player's own awards for My card, newest first. Read through the player's
   roster rows ("Family reads awards only with consent" already allows it). A Player of the match names its match through
   the family's read of events (child_events, as games/news.ts), so it is named even before the coach shares the match's
   evaluation. Only why it was given is shown, never the coach's note. */

export const AWARD_ICON = {
  player_of_match: Star, player_of_week: Trophy, player_of_month: Medal, player_of_season: Crown,
  most_improved: TrendingUp, top_scorer: Target,
} satisfies Record<string, LucideIcon>
export type AwardType = keyof typeof AWARD_ICON
export const isAwardType = (type: string): type is AwardType => Object.prototype.hasOwnProperty.call(AWARD_ICON, type)
/** Awards from before the current coach form used player_of_the_week (and the same spelling for other periods). */
export function canonicalAwardType(type: string): AwardType | undefined {
  const canonical = type.replace(/^player_of_the_/, 'player_of_')
  return isAwardType(canonical) ? canonical : undefined
}

export const awardIcon = (type: string): LucideIcon => (isAwardType(type) ? AWARD_ICON[type] : Award)

/** Give an award, as far as the coach has filled it in; until a squad is selected here it is the one last picked. */
export interface AwardDraft { squad?: string; player: string; type: AwardType; why: string; note: string }
export const BLANK_AWARD: AwardDraft = { player: '', type: 'player_of_week', why: '', note: '' }

/** An award's name in the language showing; a type Trak doesn't know is "Award". */
export function useAwardName() {
  const { t } = useTranslation()
  return (type: string) => {
    const canonical = canonicalAwardType(type)
    return canonical ? t(`common:award_${canonical}`) : t('common:award')
  }
}

type AwardFixture = { id: string; title: string; date: string }

/** TRAK-748: `at` and `coach` (the name the coach gave it under) are for the bell. */
export type PlayerAward = {
  id: string; type: string; why: string | null; match: string | null; at: string | null; coach: string | null
  fixture?: AwardFixture
}

/** Use the fixture's player-visible day and opponent, even before its evaluation is shared. */
const awardFixture = (row: Record<string, unknown>): AwardFixture | null => {
  const e = toPlayerEvent(row)
  if (!e || e.kind !== 'match') return null
  const title = e.opponent ? i18n.t(e.homeAway === 'away' ? 'common:atOpponent' : 'events:vs', { opponent: e.opponent })
    : shownTitle(e)?.trim() || i18n.t('events:kindMatch')
  return { id: e.id, title, date: e.date }
}

export async function fetchPlayerAwards(userId: string, signal: AbortSignal): Promise<PlayerAward[]> {
  const { data, error } = await supabase.from('recognition_awards')
    .select('id, award_type, awarded_for, created_at, event_id, coach_name_snapshot, squad_players!inner(linked_player_id)')
    .eq('squad_players.linked_player_id', userId)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .abortSignal(signal)
  if (error) throw error
  const rows = data ?? []
  const ids = [...new Set(rows.map(r => r.event_id).filter((id): id is string => !!id))]
  const fixtures = new Map<string, AwardFixture>()
  if (ids.length) {
    const events = await supabase.rpc('child_events', { p_child: userId }).in('id', ids).abortSignal(signal)
    if (events.error) throw events.error
    for (const row of events.data ?? []) {
      const fixture = awardFixture(row as Record<string, unknown>)
      if (fixture) fixtures.set(fixture.id, fixture)
    }
  }
  return rows.map(row => {
    const fixture = row.event_id ? fixtures.get(row.event_id) : undefined
    return {
      id: row.id, type: row.award_type, why: row.awarded_for?.trim() || null,
      match: fixture ? `${fixture.title}, ${format(parseISO(fixture.date), 'd MMM', { locale: dateLocale() })}` : null,
      at: row.created_at, coach: row.coach_name_snapshot?.trim() || null, fixture,
    }
  })
}

export const usePlayerAwards = (userId: string | undefined) => useQuery({
  queryKey: ['player-awards', userId, currentLanguage()],
  queryFn: ({ signal }) => fetchPlayerAwards(userId!, signal),
  enabled: !!userId,
})

/** TRAK-767: of these squad players, the ones the coach can't give an award to: no consent, no yes to Recognition
 *  awards from their family, or not on the coach's roster. No data until known, so a screen offers nobody meanwhile. */
export const useAwardsBlocked = (coachId: string | undefined, ids: string[]) => useQuery({
  queryKey: ['coach', coachId, 'awards-blocked', [...ids].sort().join(',')],
  queryFn: async ({ signal }) => {
    const { data, error } = await supabase.rpc('coach_squad_players_awards_blocked' as never, { p_squad_player_ids: ids } as never)
      .abortSignal(signal)
    if (error) throw error
    if (!Array.isArray(data)) throw new Error('The awards check gave no answer')
    return new Set(data as string[])
  },
  enabled: !!coachId && ids.length > 0,
})
