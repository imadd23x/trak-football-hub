import { Homework, Next } from '@/components/player/story/steps'
import { useTranslation } from '@/lib/i18n'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the last chapter, hosting the story's current steps until TRAK-1081 and TRAK-1083 replace it: the
   homework given and the next period's objectives, each when the report has them, else a closing line. The story's
   own Full report and See my card follow it. */
export function UpNext({ one, chapter }: ChapterProps<'next'>) {
  const { t } = useTranslation()
  const homework = !!chapter.homework, next = !!chapter.objectives
  return <div className="grid content-start gap-6">
    {homework && <Homework one={one} />}
    {next && <Next one={one} />}
    {!homework && !next && <section aria-labelledby="story-next-up" data-story="next-up" className="grid content-start gap-3">
      <h2 id="story-next-up" className="m-0 text-title font-medium leading-tight text-ink">{chapter.label}</h2>
      <p className="m-0 text-body text-ink-2">{t('common:storyEnd')}</p>
    </section>}
  </div>
}
