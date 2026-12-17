import { useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/lib/i18n'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { TakeRegister } from '@/components/coach/TakeRegister'
import { NotesForm } from '@/components/coach/training/NotesForm'

/* TRAK-875 (Imad, 17 Dec): "allow me to take register without having to click on the session … a centered popover …
   include the notes question after i take the register and click 'done'". The register in Arc's sheet, a centred card on
   a laptop and a sheet from the bottom on a phone; for a training, saving it turns the pop-up into "How did it go?"
   (Notes), which can be skipped. The same pop-up from Home's to-do, Events, the Training card and Past trainings; the
   register inside the session is unchanged. Opened by its `trigger`, or by `open` from the page. */
export function RegisterPopUp({ event, coachId, sessionId, description, trigger, open: shown, onOpenChange, onSaved, onNotesSaved }: {
  event: { id: string; squad?: string | null; event_type?: string | null }
  coachId: string
  /** The completed session this event already has, if the register was taken. */
  sessionId: string | null
  description: string
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The register was saved and the pop-up has closed: the page reads it again. */
  onSaved: () => void
  /** "How did it go?" is saved or skipped with Skip and close (closing the pop-up instead leaves Notes for later). */
  onNotesSaved?: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [own, setOwn] = useState(false)
  const [notes, setNotes] = useState(false)
  const taken = useRef(false)
  const open = shown ?? own
  const setOpen = (next: boolean) => {
    if (!next) setNotes(false)
    setOwn(next)
    onOpenChange?.(next)
    // The page reads the register again only once the pop-up has closed: Home's to-do row holds this pop-up, and the
    // row goes when the register is in, so reading it at Save took "How did it go?" away with the row.
    if (!next && taken.current) {
      taken.current = false
      void client.invalidateQueries({ queryKey: ['coach', coachId, 'training-registers'] })
      void client.invalidateQueries({ queryKey: ['coach', coachId, 'training-here'] })
      onSaved()
    }
  }
  const saved = () => {
    taken.current = true
    if (event.event_type === 'training') setNotes(true)
    else setOpen(false)
  }
  return <BottomSheet className="arc" open={open} onOpenChange={setOpen} trigger={trigger} detents={[0.62, 0.92]}
    title={notes ? t('coachTraining:howDidItGo') : t('coachHome:takeRegister')} description={description}>
    <div className="pb-4">{open && (notes
      ? <NotesForm training={event} planned={false} onReview={() => {}} onClosed={() => { setOpen(false); onNotesSaved?.() }} />
      : <TakeRegister eventId={event.id} coachId={coachId} sessionId={sessionId} squad={event.squad ?? null} onSaved={saved} />)}</div>
  </BottomSheet>
}
