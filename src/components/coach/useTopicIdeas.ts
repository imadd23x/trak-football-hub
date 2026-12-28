import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import type { Tables } from '@/integrations/supabase/types'
import { usePlayerObjectives } from '@/components/coach/season-plan/usePlayerObjectives'
import { ageFromDateOfBirth } from '@/lib/consent'
import { localTodayISO } from '@/lib/event-time'
import { i18n, useLanguage } from '@/lib/i18n'
import { loadCurriculum } from '@/lib/library/curriculum'
import { loadObjectiveTopics } from '@/lib/library/objective-topics'
import { objectiveKey, shownObjective } from '@/lib/objective-words'
import { squadAs, squadWeek, stillOpen, topicIdeas, type OpenHomework, type SuggestedTopic } from '@/lib/play-it-right-homework'
import { loadSeasonPlan, seasonPlanKey } from '@/lib/season-plan'

/* TRAK-1003 (Play It Right, new look 11/15): what New task suggests a coach sends. To the whole squad, the topics of
   the squad's week. To one player, the three that fit their first ready-made objective (TRAK-1015), each with its line
   on why it helps; a player with none, or with one in the coach's own words (Trak keeps no rating band for those),
   gets the week's. Nothing above an age, Goalkeeping to a goalkeeper only (play-it-right-homework.ts). `on`: nothing
   is read until the form is on Play It Right. */

type Player = Pick<Tables<'squad_players'>, 'id' | 'age' | 'position'>

export function useTopicIdeas(coachId: string | undefined, squad: string, players: Player[], to: Player | null, on: boolean) {
  const { language } = useLanguage()
  const today = localTodayISO()
  const enabled = on && !!coachId && !!squad
  // The same keys as the player's pages, so the topics are read once.
  const curriculum = useQuery({ queryKey: ['play-it-right-curriculum'], queryFn: loadCurriculum, staleTime: Infinity, enabled })
  const fits = useQuery({ queryKey: ['play-it-right-objective-topics'], queryFn: loadObjectiveTopics, staleTime: Infinity, enabled })
  const plan = useQuery({ queryKey: seasonPlanKey(coachId, squad), queryFn: () => loadSeasonPlan(coachId!, squad), enabled })
  const objectives = usePlayerObjectives(coachId, enabled)
  // The roster's date of birth, where the academy gave one; else the age on the squad row.
  const born = useQuery({
    queryKey: ['coach', coachId, 'birth-dates'], enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('coach_player_birth_dates', {})
      if (error) throw error
      return new Map((data ?? []).map(row => [row.squad_player_id, row.date_of_birth]))
    },
  })
  // Homework whose day hasn't passed: the same topic can't go out again until it has.
  const open = useQuery({
    queryKey: ['coach', coachId, 'play-it-right-open', squad, today], enabled,
    queryFn: async (): Promise<OpenHomework[]> => {
      const { data, error } = await supabase.from('play_it_right_homework').select('part, squad_player_id').eq('squad', squad).gte('due_on', today)
      if (error) throw error
      return data ?? []
    },
  })

  const reads = [curriculum, fits, plan, objectives, born, open]
  const failed = reads.some(read => read.isError)
  const base = { failed, retrying: reads.some(read => read.isError && read.isFetching), retry: () => reads.forEach(read => read.isError && void read.refetch()),
    /** After a send: what is open has changed. */
    sentNow: () => void open.refetch() }
  if (failed || !curriculum.data || !fits.data || plan.data === undefined || !objectives.data || !born.data || !open.data) {
    return { ...base, ready: false as const, label: '', ideas: [] as SuggestedTopic[], sent: () => false, curriculum: undefined, reader: undefined }
  }

  const ageOf = (player: Player) => { const day = born.data.get(player.id); return day ? ageFromDateOfBirth(day) : player.age }
  const week = squadWeek(plan.data?.starts_on, today)
  const fitsOf = (title: string) => { const key = objectiveKey(title); return key ? fits.data[key] : undefined }
  const objective = to ? objectives.of(to.id).find(o => fitsOf(o.title)) : undefined
  const ofObjective = (objective ? fitsOf(objective.title)! : []).map(fit => ({ topic: fit.topic, why: fit[language] }))
  const reader = to ? { age: ageOf(to), position: to.position } : squadAs(players.map(ageOf))
  return {
    ...base, ready: true as const,
    label: objective ? i18n.t('coachTasks:forObjective', { objective: shownObjective(objective.title) }) : i18n.t('coachTasks:thisWeeksTopics'),
    ideas: topicIdeas(curriculum.data, week, reader, !!to, ofObjective),
    sent: (topic: string) => stillOpen(open.data, topic, to?.id ?? null),
    /** For All topics: every topic, and who they'd go to. */
    curriculum: curriculum.data, reader,
  }
}
