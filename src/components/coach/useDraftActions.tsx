import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { publishEvent } from '@/lib/event-publish'
import { canDelete, type EventRow } from '@/lib/coach-events'
import { failed } from '@/lib/event-edit'
import { useParked } from '@/components/trak/parked'
import type { PageHeaderAction } from '@/components/arc/blocks/page-header/page-header'
import { useTranslation } from '@/lib/i18n'
import { shownTitle } from '@/lib/event-title'

const icon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const

/** A draft's own actions, for its page's header: Publish (the main button on Logistics) and Delete draft (the "…" menu).
 *  Deleting leaves for `back`, the list the event was in. A published event is cancelled, never deleted. */
export function useDraftActions(row: EventRow, back: string): { publish?: PageHeaderAction; remove?: PageHeaderAction } {
  const { t } = useTranslation()
  const client = useQueryClient()
  const navigate = useNavigate()
  // TRAK-85: on a parked screen an action says Coming soon and sends nothing.
  const { parked, comingSoon } = useParked()
  const publish = useMutation({
    mutationFn: () => publishEvent(row.id),
    onSuccess: () => { toast.success(t('coachHome:publishedToSquad')); void client.invalidateQueries({ queryKey: ['coach'] }) },
    onError: error => toast.error(error.message),
  })
  const remove = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('coach_calendar_events').delete().eq('id', row.id).select('id')
      if (failed(error, data)) throw new Error(t('coachSchedule:couldntDelete', { title: shownTitle(row) }))
    },
    onSuccess: () => { toast.success(t('coachSchedule:draftDeleted')); navigate(back, { replace: true }); void client.invalidateQueries({ queryKey: ['coach'] }) },
    onError: error => toast.error(error.message),
  })
  if (!canDelete(row)) return {}
  return {
    publish: { key: 'publish', label: t('coachHome:publish'), icon: <Send {...icon} />, onSelect: () => (parked ? comingSoon() : publish.mutate()), loading: publish.isPending },
    remove: { key: 'delete', label: t('coachSchedule:deleteDraft'), icon: <Trash2 {...icon} />, onSelect: () => { if (parked) return comingSoon(); if (window.confirm(t('coachSchedule:deleteDraftAsk', { title: shownTitle(row) }))) remove.mutate() }, loading: remove.isPending },
  }
}
