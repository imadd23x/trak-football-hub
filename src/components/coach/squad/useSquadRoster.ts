import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { consentPendingIds } from '@/lib/consent-pending'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import type { Tables } from '@/integrations/supabase/types'
import type { AssessmentRow } from '@/lib/squad/snapshot'

/**
 * TRAK-250: the reads every Squad tab shares, so switching tab asks for nothing
 * again. The roster is the coach's own children (a departed one drops out) in
 * the squad picked; consent and assessments are asked for that roster only.
 * A failed read is an `error`, never an empty squad.
 */
const NONE: never[] = []
const ROOT = (userId: string | undefined) => ['coach', userId, 'squad-roster'] as const

async function loadPlayers(coachId: string): Promise<Tables<'squad_players'>[]> {
  const { data, error } = await supabase.from('squad_players').select('*').eq('coach_user_id', coachId).order('player_name')
  if (error) throw error
  return (data ?? []).filter(row => row.status !== 'coach_departed')
}

/** The same predicate the RLS policy evaluates: the children still waiting for consent. One request for the whole
 *  roster (TRAK-312); a failed check fails the read. */
async function loadConsentPending(ids: string[]): Promise<string[]> {
  const pending = await consentPendingIds(ids)
  return ids.filter(id => pending.has(id))
}

async function loadAssessments(ids: string[]): Promise<AssessmentRow[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('coach_assessments')
    .select('squad_player_id, coach_rating, created_at, work_rate, technical, physical, coachability, attitude, tactical, published_at, scale')
    .in('squad_player_id', ids)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(row => ({ ...row, created_at: row.created_at ?? '' }))
}

/** The coach's players and nothing else: the roster's own read, shared with it (TRAK-947: Home's Preview plan names a
 *  line-up with it, so it waits on no consent or assessments). */
export function useRosterPlayers() {
  const { user } = useAuth()
  return useQuery({ queryKey: [...ROOT(user?.id), 'players'], queryFn: () => loadPlayers(user!.id), enabled: !!user })
}

/** `everySquad`: every squad whatever the frame's pick (Games' line-ups); the frame's All (TRAK-305) counts too. */
export function useSquadRoster({ everySquad: always = false }: { everySquad?: boolean } = {}) {
  const { user } = useAuth()
  const userId = user?.id
  const client = useQueryClient()
  const { squad, squads, setSquad, inSquad, ready, failed, retry: retrySquads, everySquad: allPicked } = useCoachSquad(userId)
  const everySquad = always || allPicked

  const all = useRosterPlayers()
  // Until the squads are known the squad in view is a guess, so nothing is shown (no flash of every squad).
  // Memoized on the data, so the returned values keep their identity between renders and tabs can use them as deps.
  const players = useMemo(() => (ready && all.data ? all.data.filter(p => everySquad || inSquad(p.age_group)) : NONE),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `inSquad` is a new function each render and depends only on `squad`
    [ready, all.data, squad, everySquad])
  const ids = useMemo(() => players.map(p => p.id).sort(), [players])
  const idsKey = ids.join(',')
  const dependent = !!userId && ready && all.isSuccess

  const consent = useQuery({ queryKey: [...ROOT(userId), 'consent', idsKey], queryFn: () => loadConsentPending(ids), enabled: dependent })
  const assessments = useQuery({ queryKey: [...ROOT(userId), 'assessments', idsKey], queryFn: () => loadAssessments(ids), enabled: dependent })

  const consentPending = useMemo(() => new Set(consent.data ?? NONE), [consent.data])

  // TRAK-368: a player's page needs the players and consent; it says on its own when only the assessments failed.
  const rosterError = (failed ? new Error("Couldn't load your squads") : null) ?? all.error ?? consent.error ?? null
  const error = rosterError ?? assessments.error ?? null

  return {
    /** The squad in view: none when every squad is (TRAK-266's All), so a view asks for them all. */
    squad: everySquad ? null : squad,
    squads,
    setSquad,
    players,
    consentPending,
    assessments: assessments.data ?? NONE,
    /** TRAK-368: the players or consent failed; `error` also counts a failed assessments read. */
    rosterError,
    assessmentsFailed: assessments.isError,
    /** True until every read has answered; a failed read is `error`, not pending. */
    isPending: !error && (!ready || all.isPending || consent.isPending || assessments.isPending),
    error,
    retry: () => {
      retrySquads()
      void client.invalidateQueries({ queryKey: ROOT(userId) })
    },
  }
}

export type SquadRoster = ReturnType<typeof useSquadRoster>
