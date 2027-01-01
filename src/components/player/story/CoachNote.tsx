import { StepHeading } from '@/components/player/story/StepHeading'
import type { ChapterProps } from '@/components/player/story/chapters'
import { CARD } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import clipboard from '@/components/player/art/clipboard.webp'

/* TRAK-1081 (Player reports 8/12, index TRAK-1073): the coach's message on a page of its own. The whole note as sent,
   its line breaks kept, under the tactics board (art/clipboard.webp, from the reference mockup). Signed with the
   player's coach's real name and the squad; without a name, unsigned: never a made-up coach or signature. A blank note
   has no chapter (reportChapters). A long note reads at body size, so 600 characters still fit a short phone. */

/** Past this, the note is set at body size rather than as a quote. */
const LONG = 160
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')

export function CoachNote({ one, headed }: ChapterProps<'coach'>) {
  const { t } = useTranslation()
  const note = one.note.trim(), name = one.coachName?.trim()
  return <section aria-labelledby={headed ? 'story-lead' : 'story-coach'} data-story="coach" className="grid min-w-0 content-start gap-4">
    <div className="flex items-end justify-between gap-4">
      {!headed && <StepHeading><span id="story-coach">{t('common:fromYourCoach')}</span></StepHeading>}
      <img src={clipboard} alt="" draggable={false} className="ml-auto w-28 flex-none -rotate-6 select-none laptop:w-36" />
    </div>
    <figure className={`m-0 grid gap-4 ${CARD}`}>
      <blockquote className="m-0">
        <p className={`m-0 whitespace-pre-line break-words text-ink ${note.length > LONG ? 'text-body' : 'text-card'}`}>{note}</p>
      </blockquote>
      {name && <figcaption className="flex items-center gap-3">
        <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full border border-line bg-raised text-note text-ink-2">{initials(name)}</span>
        <span className="grid min-w-0">
          <span className="break-words text-body font-medium text-ink">{t('common:coachNamed', { name })}</span>
          <span className="break-words text-caption text-ink-3">{one.report.squad}</span>
        </span>
      </figcaption>}
    </figure>
  </section>
}
