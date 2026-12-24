import { Check } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { useOnline } from '@/lib/online'
import { useTranslation } from '@/lib/i18n'

/* TRAK-697 (Player frame 3/14, index TRAK-690, R8 "one answer per ask"; was TRAK-669's ConfirmButton, Makis's
   contract): the one answer a player gives to an ask, wherever it's asked. Until it's answered (or after the coach
   changed what it's about) it's the ask's word: Got it, Done or Ready for review. Once answered it says "You said …",
   with Undo beside it where the place allows one, until `undoUntil` (a task's due time, as My tasks has it).
   While the device is offline the button and Undo wait (R7); the page's one banner says why.
   `primary` marks the one main button of a view; every other answer is a secondary button. */

export function AnswerButton({ label, answered, outdated = false, onAnswer, onUndo, undoUntil, disabled = false, name, primary = false }: {
  /** The answer the coach asked for: "Got it", "Done" or "Ready for review" (answerWord). */
  label: string
  answered: boolean
  /** The coach changed what it's about since the answer: ask again. */
  outdated?: boolean
  onAnswer: () => void
  /** Leave out for no Undo. */
  onUndo?: () => void
  /** Undo goes at this time (ISO), as a task's Undo goes when it falls due. */
  undoUntil?: string | null
  disabled?: boolean
  /** The ask's title, so a screen reader hears which one each button answers ("Got it: Bring water"). */
  name?: string
  /** The view's one main button. */
  primary?: boolean
}) {
  const { t } = useTranslation()
  const online = useOnline()
  const waits = disabled || !online
  const of = name ? `: ${name}` : ''
  if (!answered || outdated) {
    return <span><Button size="sm" variant={primary ? 'primary' : 'secondary'} disabled={waits} aria-label={name ? `${label}${of}` : undefined}
      onClick={onAnswer}>{label}</Button></span>
  }
  const said = <span className="flex items-center gap-1.5 text-caption font-medium text-ink">
    <Check size={16} aria-hidden="true" />{t('common:taskYouSaid', { answer: label })}
  </span>
  const undoOpen = !!onUndo && !(undoUntil && Date.parse(undoUntil) <= Date.now())
  if (!undoOpen) return said
  return <span className="flex items-center gap-3">
    {said}
    <Button size="sm" variant="ghost" disabled={waits} aria-label={`${t('common:taskUndo')} ${label}${of}`} onClick={onUndo}>{t('common:taskUndo')}</Button>
  </span>
}

/** TRAK-669's name for it, in Makis's contract. */
export const ConfirmButton = AnswerButton
