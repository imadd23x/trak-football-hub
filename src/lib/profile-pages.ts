import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'

/** A switch on the person's notification_settings row: a family's event reminders, a coach's "Can't make it". */
export type SwitchColumn = 'event_reminders' | 'cant_make_it_alerts'

/** Whether a notification switch is on, for the value beside the Notifications row. No row means on, as the switch
 *  reads it. */
export const remindersKey = (userId: string, column: SwitchColumn = 'event_reminders') => ['notification-settings', userId, column]
export function useRemindersOn(userId: string, enabled: boolean, column: SwitchColumn = 'event_reminders') {
  return useQuery({
    queryKey: remindersKey(userId, column),
    enabled,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('notification_settings').select(column).eq('user_id', userId).abortSignal(signal).maybeSingle()
      if (error) throw error
      return (data as Partial<Record<SwitchColumn, boolean>> | null)?.[column] ?? true
    },
  })
}
