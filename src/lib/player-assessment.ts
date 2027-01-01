import { useQuery } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/integrations/supabase/client'
import type { Tables } from '@/integrations/supabase/types'

/* TRAK-974 (Imad, 22 Dec, on TRAK-946): the player's newest published assessment that wasn't sent in a report (report
   day's own rows carry evaluation_id), for Home's "Your new assessment" and My card's Your game (TRAK-1088). Read through the
   player's roster rows, as awards are; the player reads the bands and the coach's message (TRAK-585), never the private
   note. A later report replaces it: it shows only while newer than the latest sent report. */
export type PlayerAssessment = Pick<Tables<'coach_assessments'>, 'id' | 'work_rate' | 'tactical' | 'attitude' | 'technical' | 'physical' | 'coachability' | 'scale'>
  & { published_at: string; coach: string | null; message: string | null }

export async function fetchLatestAssessment(userId: string, signal: AbortSignal): Promise<PlayerAssessment | null> {
  const { data, error } = await supabase.from('coach_assessments')
    .select('id, work_rate, tactical, attitude, technical, physical, coachability, scale, published_at, coach_name_snapshot, squad_players!inner(linked_player_id)')
    .eq('squad_players.linked_player_id', userId).is('evaluation_id', null).not('published_at', 'is', null)
    .order('published_at', { ascending: false }).order('id', { ascending: false }).limit(1).abortSignal(signal)
  if (error) throw error
  const row = data?.[0]
  if (!row?.published_at) return null
  // Not in the generated types yet (as PlayerFeedback reads it); only the coach's published words.
  const feedback = await (supabase as SupabaseClient).from('coach_shared_feedback').select('body')
    .eq('assessment_id', row.id).not('published_at', 'is', null).limit(1).abortSignal(signal).returns<{ body: unknown }[]>()
  if (feedback.error) throw feedback.error
  const body = feedback.data?.[0]?.body
  const { squad_players: _roster, coach_name_snapshot, ...scores } = row
  return { ...scores, published_at: row.published_at, coach: coach_name_snapshot?.trim() || null,
    message: typeof body === 'string' && body.trim() ? body.trim() : null }
}

export const useLatestAssessment = (userId: string | undefined) => useQuery({
  queryKey: ['player-latest-assessment', userId],
  queryFn: ({ signal }) => fetchLatestAssessment(userId!, signal),
  enabled: !!userId,
})

/** The assessment, while it's newer than the latest sent report; otherwise null. */
export const newerThanReport = (assessment: PlayerAssessment | null | undefined, reportSentAt: string | undefined) =>
  assessment && (!reportSentAt || Date.parse(assessment.published_at) > Date.parse(reportSentAt)) ? assessment : null
