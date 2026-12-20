import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useFeatureState } from '@/components/trak/parked'
import { useGameEvaluations, useGames, type Game } from '@/components/coach/games/useGames'
import type { SeasonPlan } from '@/lib/season-plan'

const dayOf = (game: Game) => game.event_date ?? game.starts_at.slice(0, 10)
export type Scores = { ourScore: number | null; theirScore: number | null }
export type MatchPlan = { goals: unknown; planWorked: (string | null)[] | null }

/** TRAK-362: the squad's published matches this season, newest first, from the reads Matches home's Previous matches
 *  makes. Drafts, cancelled matches, other squads and last season never show. */
export function useSquadMatches(squad: string, plan: SeasonPlan) {
  const games = useFeatureState('games')
  const matches = useGames(games.on)
  const evaluations = useGameEvaluations(games.on)
  const published = (matches.data ?? [])
    .filter(game => game.status !== 'cancelled' && (game.squad == null || game.squad === squad) && !!evaluations.data?.get(game.id)?.publishedAt
      && (!plan.starts_on || dayOf(game) >= plan.starts_on) && (!plan.ends_on || dayOf(game) <= plan.ends_on))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
  return {
    on: games.on, published, scores: (id: string): Scores => evaluations.data?.get(id) ?? { ourScore: null, theirScore: null },
    isPending: games.on && (matches.isPending || evaluations.isPending), error: matches.error ?? evaluations.error ?? null,
    retry: () => { void matches.refetch(); void evaluations.refetch() },
  }
}

/** TRAK-363: those matches' instructions and how each went, read once for the measure and the results. */
export function useMatchPlans(coachId: string, ids: string[]) {
  return useQuery({
    queryKey: ['coach', coachId, 'match-instructions', ids],
    enabled: ids.length > 0,
    queryFn: async (): Promise<Map<string, MatchPlan>> => {
      const [plans, evaluations] = await Promise.all([
        supabase.from('game_plans').select('event_id, goals').in('event_id', ids),
        supabase.from('game_evaluations').select('event_id, plan_worked').in('event_id', ids),
      ])
      if (plans.error) throw plans.error
      if (evaluations.error) throw evaluations.error
      const worked = new Map((evaluations.data ?? []).map(row => [row.event_id, row.plan_worked as (string | null)[] | null]))
      return new Map(ids.map(id => [id, { goals: (plans.data ?? []).find(row => row.event_id === id)?.goals ?? [], planWorked: worked.get(id) ?? null }]))
    },
  })
}
