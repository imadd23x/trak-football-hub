import { useId, type ReactNode } from 'react'
import type { ChapterProps } from '@/components/player/story/chapters'
import { ChapterKicker, ReportPoster } from '@/components/player/story/ReportArt'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-1081 (Player reports 8/12, index TRAK-1073): the coach's message on a page of its own. The whole note as sent,
   its line breaks kept. Signed with the player's coach's real name and the squad; without a name, unsigned: never a
   made-up coach. A blank note has no chapter (reportChapters).
   TRAK-1115 (Report look 8/11): the report mockup's Coach's note on the iris slide. The kicker "A note from your coach",
   the note as a large quote (a long one smaller, so it still fits), then the signature scribble over the coach's name
   and "Coach, U16" (no title Trak doesn't hold). The clipboard poster on its cream circle: under the words on a phone,
   down the slide's right from a 740 px story, beside the words and never over them. */

/** Past this, the note is set smaller than a quote. */
const LONG = 160

export function CoachNote({ one, actions }: ChapterProps<'coach'> & { actions?: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  const note = one.note.trim(), name = one.coachName?.trim()
  return <section aria-labelledby={`${id}-kicker`} data-story="coach" className="grid min-w-0 [@container(min-width:740px)]:grid-cols-[minmax(0,48%)] [@container(min-width:740px)]:grid-rows-[1fr_auto_auto_1fr]">
    <figure className="relative z-[2] m-0 grid min-w-0 content-start [@container(min-width:740px)]:row-start-2">
      <ChapterKicker chapter="coach" id={`${id}-kicker`}>{t('common:noteFromYourCoach')}</ChapterKicker>
      <blockquote className="m-0 mt-[18px] [@container(min-width:740px)]:mt-5">
        <p className={cn('m-0 whitespace-pre-line break-words font-semibold text-report-ink [text-wrap:pretty]', note.length > LONG
          ? 'text-heading leading-[1.4]'
          : 'text-title leading-[1.18] tracking-[-.045em]')}>{t('common:noteQuote', { note })}</p>
      </blockquote>
      {name && <figcaption className="mt-[18px] flex items-center gap-4 [@container(min-width:740px)]:mt-6 [@container(min-width:740px)]:gap-5">
        {/* The mockup's signature scribble: drawn, never the coach's own. */}
        <svg viewBox="0 0 182 60" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
          className="w-[105px] flex-none [@container(min-width:740px)]:w-[130px]">
          <path d="M4 46C11 14 29-2 24 20S20 49 34 25Q55-15 48 17T49 46Q54 42 58 34M70 30Q64 23 57 38T68 36L74 28Q65 54 85 33T89 37Q81 48 100 30C104 23 92 55 80 57S95 34 114 29Q97 49 116 35L122 28Q108 53 142 30M45 53Q115 41 176 40" />
        </svg>
        <span className="grid min-w-0">
          <span className="break-words text-meta font-semibold [@container(min-width:740px)]:text-body">{name}</span>
          <span className="break-words text-note font-medium [@container(min-width:740px)]:text-meta">{t('common:coachOfSquad', { squad: one.report.squad })}</span>
        </span>
      </figcaption>}
    </figure>
    {/* A phone's bleeds to the slide's edges and takes the height left; a wide one fills the slide's right side. */}
    <ReportPoster coach className="-mx-[clamp(16px,5.4cqw,34px)] mt-1.5 min-h-[clamp(120px,calc(100dvh-532px),390px)] [@container(min-width:740px)]:absolute [@container(min-width:740px)]:inset-y-[5%] [@container(min-width:740px)]:left-[53%] [@container(min-width:740px)]:right-[1%] [@container(min-width:740px)]:m-0 [@container(min-width:740px)]:min-h-0" />
    {actions && <div className="relative z-[3] mt-3.5 [@container(min-width:740px)]:row-start-3 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}
