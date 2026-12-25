import { useId, useState } from 'react'
import { useQuery, type Query, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { format, parseISO } from 'date-fns'
import { Button as ArcButton } from '@/components/arc/button/button'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { eventHeading, type PlayerEvent } from '@/lib/player-events'
import { ABSENCE_REASONS, absenceReasonWord, type AbsenceReason } from '@/lib/absence-reasons'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { useShowFirst } from '@/lib/show-first'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'

/** TRAK-949 (J4): the database's refusals say why (absence_target's 42501, a reason not on the list's 22023); anything
 *  else, such as no connection, is one clear line, not the browser's "TypeError: Failed to fetch". */
const problemText = (error: Error & { code?: string }, who: 'you' | 'parent', t: ReturnType<typeof useTranslation>['t']) =>
  error.code === '42501' || error.code === '22023' ? refusalText(error.message) : t(`family:couldntSendAnswer_${who}`)

/* TRAK-137 (J8.14, Imad 8 Oct): like a school register, everyone counts as
   coming; a guardian reports the exception (or, since TRAK-183, a player at or
   above their academy's consent age, for themselves). The database decides who may and
   until when (report_cant_make_it / undo_cant_make_it, kickoff), so this page
   only shows its answer. Hidden on cancelled and past days, like the lists. */
async function fetchAbsence(childId: string, eventId: string, signal: AbortSignal) {
  const squad = await supabase.from('squad_players').select('id').eq('linked_player_id', childId)
    .abortSignal(signal).retry(false)
  if (squad.error) throw squad.error
  const ids = (squad.data ?? []).map(row => row.id)
  if (!ids.length) return null
  const { data, error } = await supabase.from('event_absences').select('reason').eq('event_id', eventId)
    .in('squad_player_id', ids).abortSignal(signal).retry(false).maybeSingle()
  if (error) throw error
  return data
}

/** Cancelled and past days take no report, nor (TRAK-940) a timed event from kickoff, when the database starts refusing
 *  it (absence_target). An untimed event takes one all its day, as there. */
export const closed = (event: PlayerEvent) => event.status === 'cancelled' || event.date < new Date().toLocaleDateString('en-CA')
  || (event.time !== null && !!event.startsAt && Date.parse(event.startsAt) <= Date.now())

type Answer = { reason: string | null } | null
/** TRAK-991: the answer shows first, on the event's own page and on every list of the child's events (each reads its
 *  answers as a map, by event), and goes back to what it was when the save fails. */
function useAbsenceAnswer(child: string, eventId: string, onFailed: (error: Error & { code?: string }) => void) {
  const reads = ['parent', 'absence', child], own = [...reads, eventId]
  const lists = { queryKey: reads, predicate: (query: Query) => query.state.data instanceof Map }
  const put = (client: QueryClient, answer: Answer) => {
    client.setQueryData<Answer>(own, now => now === undefined ? undefined : answer)
    client.setQueriesData<Map<string, string | null>>(lists, now => {
      const next = new Map(now)
      if (answer) next.set(eventId, answer.reason); else next.delete(eventId)
      return next
    })
  }
  return useShowFirst<Answer>({
    reads, thing: () => eventId, onFailed,
    save: async answer => {
      const { error } = answer
        ? await supabase.rpc('report_cant_make_it', { p_event_id: eventId, p_child: child, p_reason: answer.reason || undefined })
        : await supabase.rpc('undo_cant_make_it', { p_event_id: eventId, p_child: child })
      if (error) throw error
    },
    show: (answer, client) => {
      const listed = client.getQueriesData<Map<string, string | null>>(lists).map(([, list]) => list).find(list => list?.has(eventId))
      const before: Answer = client.getQueryData<Answer>(own) ?? (listed ? { reason: listed.get(eventId) ?? null } : null)
      put(client, answer)
      return () => put(client, before)
    },
  })
}

/** `self`: the player reporting for themselves, at or above their academy's
 *  consent age (TRAK-183). The words say "you"; the database decides.
 *  `onDone`: inside CantMakeItButton's sheet, it opens on the reasons and closes the sheet when sent or cancelled. */
export function CantMakeIt({ event, child, self = false, onDone, full = false }: { event: PlayerEvent; child: { id: string; name: string }; self?: boolean; onDone?: () => void
  /** TRAK-729 (player look): the event pop-up's foot, where the answer is only a full-width Can't make it. */
  full?: boolean }) {
  const { t } = useTranslation()
  // TRAK-411: a player reporting for themselves reads "you" (σου in Greek); a guardian reads the child's name (σας).
  const who = self ? 'you' : 'parent'
  const reasonId = useId()
  const [writing, setWriting] = useState(!!onDone)
  const [reason, setReason] = useState<AbsenceReason | ''>('')
  const key = ['parent', 'absence', child.id, event.id]
  const absence = useQuery({ queryKey: key, queryFn: ({ signal }) => fetchAbsence(child.id, event.id, signal) })
  // In the sheet the reasons are gone by the time a save fails, so a toast says it; on the page the line sits by its button.
  const change = useAbsenceAnswer(child.id, event.id, error => { if (onDone) toast.error(problemText(error, who, t)) })
  const tell = () => { setWriting(false); change.mutate({ reason: reason || null }, { onSuccess: () => setReason(''), onError: () => setWriting(true) }); onDone?.() }

  if (closed(event)) return null
  const refusal = change.error && <p role="alert" className="text-caption text-destructive mt-2">{problemText(change.error, who, t)}</p>

  return (
    // No box: one line and its button (Imad, 16 Oct: the box took space for nothing).
    <section aria-label={t('family:attendance')} className="arc">
      {absence.isError ? <>
        <p className="text-caption text-foreground">{t(`family:checkFailed_${who}`, { name: child.name })}</p>
        <ArcButton type="button" onClick={() => { void absence.refetch() }} variant="secondary" className="mt-3">{t('common:retry')}</ArcButton>
      </> : absence.isPending ? <Outline label={t('common:loading')} className="flex h-11 items-center justify-between gap-3">
          {full ? <Bone className="h-11 w-full rounded-full" /> : <><BoneText className="w-40 text-caption" /><Bone className="h-11 w-32 flex-none rounded-full" /></>}</Outline>
        : absence.data ? <>
          <p className="text-caption text-foreground">{t(`family:told_${who}`, { name: child.name })}</p>
          {absenceReasonWord(absence.data.reason) && <p className="text-caption text-muted-foreground mt-1">{absenceReasonWord(absence.data.reason)}</p>}
          <ArcButton type="button" disabled={change.isPending} onClick={() => change.mutate(null)} variant="secondary" className="mt-3">{t('common:undoAnswer')}</ArcButton>
          {refusal}
        </> : writing ? <>
          {/* TRAK-249 (Imad, 21 Oct; list 13 Nov): a fixed choice, no text box, so no health details can be typed. */}
          <p id={reasonId} className="text-caption text-ink mb-2">{t('family:reasonLabel')}</p>
          <div role="radiogroup" aria-labelledby={reasonId} className="flex flex-wrap gap-2">
            {ABSENCE_REASONS.map(key => <label key={key} className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-caption text-ink focus-within:ring-2 focus-within:ring-primary ${reason === key ? 'border-brand bg-brand/10' : 'border-line'}`}>
              <input type="radio" name={reasonId} value={key} checked={reason === key} onChange={() => setReason(key)} className="sr-only" />
              {absenceReasonWord(key)}
            </label>)}
          </div>
          <div className="flex gap-2 mt-3">
            <ArcButton type="button" disabled={change.isPending} onClick={tell}>{t(`family:tellCoach_${who}`)}</ArcButton>
            <ArcButton type="button" onClick={() => { change.reset(); if (onDone) onDone(); else setWriting(false) }} variant="secondary">{t('common:cancel')}</ArcButton>
          </div>
          {refusal}
        </> : full ? <ArcButton variant="danger" data-cant-make-it="" className="w-full" onClick={() => setWriting(true)}>{t(`family:cantMakeIt_${who}`)}</ArcButton> : <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-caption text-muted-foreground">{t(`family:everyone_${who}`, { name: child.name })}</p>
            {/* Arc's danger button (Imad, 16 Oct): the one action here that changes the default. */}
            <ArcButton variant="danger" data-cant-make-it="" className="shrink-0" onClick={() => setWriting(true)}>{t(`family:cantMakeIt_${who}`)}</ArcButton>
          </div>
        </>}
    </section>
  )
}

/** TRAK-441 (mockup, 12 Nov): the family week's red Can't make it beside Details, for an event not yet reported.
 *  The reasons open in a sheet; Undo stays in Details. */
export function CantMakeItButton({ event, child, self = false }: { event: PlayerEvent & { absent?: boolean }; child: { id: string; name: string }; self?: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (event.absent || closed(event)) return null
  const word = t(self ? 'family:cantMakeIt_you' : 'family:cantMakeIt_parent')
  return <BottomSheet open={open} onOpenChange={setOpen} title={word} description={eventHeading(event)}
    aside={format(parseISO(event.date), 'EEE d MMM', { locale: dateLocale() })} className="arc"
    trigger={<ArcButton variant="danger" size="sm" data-cant-make-it="">{word}</ArcButton>}>
    <div className="pb-4"><CantMakeIt event={event} child={child} self={self} onDone={() => setOpen(false)} /></div>
  </BottomSheet>
}

/** TRAK-728 (player look): Undo on an event's row, beside "You can't make it". The same undo as in Details; the
 *  database refuses it after kick-off. Only the player's own rows show it, so its words say "you". */
export function UndoCantMakeIt({ event, child, label }: { event: PlayerEvent; child: { id: string }; label: string }) {
  const { t } = useTranslation()
  // The row says "Can't make it" again before the save is done, so this button is gone if it fails: a toast.
  const undo = useAbsenceAnswer(child.id, event.id, error => toast.error(problemText(error, 'you', t)))
  if (closed(event)) return null
  return <ArcButton variant="secondary" size="sm" loading={undo.isPending} onClick={() => undo.mutate(null)}>{label}</ArcButton>
}
