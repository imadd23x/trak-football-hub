import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'

/** TRAK-1001: who this player can call: their own academy's contact and helpline, and the local emergency numbers. Asked
 *  for on every topic, not only the safety ones, so that asking says nothing about which one was opened. */
export function useHelpContacts(userId: string | undefined) {
  return useQuery({
    queryKey: ['help-contacts', userId],
    enabled: !!userId,
    staleTime: 60 * 60_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('my_help_contacts').abortSignal(signal)
      if (error) throw error
      return data?.[0] ?? null
    },
  }).data ?? null
}
export type HelpContacts = ReturnType<typeof useHelpContacts>
