import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'
import { currentLanguage, i18n } from '@/lib/i18n'

/* TRAK-670 (Imad, 1 Dec: build it; Kostas, 25 Nov: names, no counts): the coach sees who answered. task_answers()
   reads who answered one thing the coach asked (a task sent from "+", or the announcement or training it is about);
   coach_tasks() lists the tasks sent from "+" for the Sent tasks page. The database makes every check (only the coach
   who asked, with the tasks switch on); this only reads and words it. Nothing here counts the answers. */

export type TaskAnswer = Database['public']['Functions']['task_answers']['Returns'][number]
export type SentTask = Database['public']['Functions']['coach_tasks']['Returns'][number]

const locale = () => (currentLanguage() === 'el' ? 'el-GR' : 'en-GB')

/** "Tue 1 Dec", in the language showing, on the academy's clock when it is given (else the phone's). */
export function shortDay(at: string | number, timeZone?: string): string {
  return new Date(at).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', ...(timeZone ? { timeZone } : {}) })
}

/** The coach's word for an answer, as Send a task names them: Got it, Done, Ready for review. */
export function answerName(kind: string): string {
  if (kind === 'done') return i18n.t('coachTasks:done')
  if (kind === 'ready_for_review') return i18n.t('coachTasks:readyForReview')
  return i18n.t('coachTasks:gotIt')
}

/** Under a name: "Got it · Tue 1 Dec", the day the player answered, on the academy's clock. */
export function answeredLine(answer: Pick<TaskAnswer, 'answer_kind' | 'answered_at' | 'time_zone'>): string {
  return `${answerName(answer.answer_kind)}, ${shortDay(answer.answered_at, answer.time_zone)}`
}

/** Above a sent task's words: "Whole squad · Got it · due Fri 4 Dec", or "Paolo Maldini · Done · ended Sun 29 Nov" once
 *  its day is over. The day is the last one the player can answer, as their card says (a task closes at the academy's
 *  midnight after it). With every squad showing, the squad comes first. */
export function sentLine(task: SentTask, showSquad: boolean, now = Date.now()): string {
  const who = task.player_name || i18n.t('coachTasks:wholeSquad')
  let when: string | null = null
  if (task.due_at) {
    const day = shortDay(Date.parse(task.due_at) - 1, task.time_zone)
    when = Date.parse(task.due_at) <= now ? i18n.t('coachTasks:endedOn', { day }) : i18n.t('coachTasks:dueOn', { day })
  }
  return [showSquad ? task.squad : null, who, answerName(task.answer_kind), when].filter(Boolean).join(', ')
}

/** Who answered `about` (a task, an announcement or a training), read once the coach opens the list. Kept per coach,
 *  so another account signed in on the same phone never sees this one's. */
export function useTaskAnswers(coachId: string | undefined, about: string, enabled: boolean) {
  return useQuery({
    queryKey: ['coach', coachId, 'task-answers', about],
    enabled: enabled && !!coachId,
    queryFn: async (): Promise<TaskAnswer[]> => {
      const { data, error } = await supabase.rpc('task_answers', { p_about: about })
      if (error) throw error
      return data ?? []
    },
  })
}

/** The coach's tasks sent from "+", newest first, past ones included. */
export function useSentTasks(coachId: string | undefined) {
  return useQuery({
    queryKey: ['coach', coachId, 'sent-tasks'],
    enabled: !!coachId,
    queryFn: async (): Promise<SentTask[]> => {
      const { data, error } = await supabase.rpc('coach_tasks')
      if (error) throw error
      return data ?? []
    },
  })
}
