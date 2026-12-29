import { Did, Objectives } from '@/components/player/story/steps'
import { Tile } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the Training chapter, hosting the story's current steps until TRAK-1080 replaces it: with idp the
   objectives in the coach's and the player's words, else the counts and the paths; and the home practice done. */
export function Training({ one, chapter, idp }: ChapterProps<'training'>) {
  const { t } = useTranslation()
  return <div className="grid content-start gap-6">
    {idp && one.report.objectives.length ? <Objectives one={one} /> : <Did one={one} />}
    {chapter.practice && <dl className="m-0 grid grid-cols-2 gap-3">
      <Tile label={t('common:homePracticeDone')}>{chapter.practice.done}<span className="ml-1.5 font-sans text-caption font-normal tracking-normal text-ink-3">{t('common:ofTotal', { total: chapter.practice.of })}</span></Tile>
    </dl>}
  </div>
}
