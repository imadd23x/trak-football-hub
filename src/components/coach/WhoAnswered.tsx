import { useId, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { LoadError } from '@/components/trak/LoadError'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { answeredLine, useTaskAnswers } from '@/lib/task-answers'
import { TextButton } from '@/components/trak/standard'

/* TRAK-670 (Tarek's mockup, 1 Dec; Kostas's OK, 2 Dec): who answered, folded away until the coach opens it. Names
   only, newest first, each with its answer and day; never a count, and never who hasn't answered (Kostas, 25 Nov). It
   reads when it opens, so a page of cards doesn't read every list. `about` is the task, or the announcement or training
   it is about; `name` tells a screen reader which one; `note` sits under the names. */
export function WhoAnswered({ about, label, name, note }: { about: string; label?: string; name?: string; note?: ReactNode }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const listId = useId()
  const answers = useTaskAnswers(user?.id, about, open)
  const heading = label ?? t('coachTasks:whoAnswered')

  let body: ReactNode = null
  if (!open) body = null
  else if (answers.isError) body = <LoadError what={t('coachTasks:whoAnsweredWhat')} onRetry={() => void answers.refetch()} retrying={answers.isFetching} />
  else if (!answers.data) body = <Outline label={t('coachTasks:loadingAnswers')} className="grid gap-3">
    {[0, 1].map(i => <div key={i} className="flex items-center gap-3"><Bone className="size-7 flex-none rounded-full" /><span className="grid"><BoneText className="w-32 text-body" /><BoneText className="w-24 text-meta" /></span></div>)}
  </Outline>
  else if (!answers.data.length) body = <p className="text-caption text-ink-2">{t('coachTasks:noAnswersYet')}</p>
  else body = <ul className="grid gap-3">
    {answers.data.map(answer => <li key={answer.squad_player_id} className="flex min-w-0 items-center gap-3">
      <PlayerFace name={answer.player_name} playerId={answer.squad_player_id} size="sm" aria-hidden="true" />
      <span className="grid min-w-0">
        <span className="break-words text-body font-medium text-ink">{answer.player_name}</span>
        <span className="text-meta text-ink-3">{answeredLine(answer)}</span>
      </span>
    </li>)}
  </ul>

  return <div className="grid gap-2">
    <TextButton aria-expanded={open} aria-controls={listId} label={name ? `${heading}: ${name}` : undefined}
      onClick={() => setOpen(was => !was)}
      className="flex min-h-11 w-fit items-center gap-1.5 text-caption text-ink">
      {heading}
      <ChevronDown size={16} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
    </TextButton>
    <div id={listId} hidden={!open} className="grid gap-3 pb-1">
      {body}
      {open && note && <p className="text-meta text-ink-3">{note}</p>}
    </div>
  </div>
}
