import { useId } from 'react'
import { words, type Review } from '@/lib/games/reviews'
import { useTranslation } from '@/lib/i18n'
import { shownJob } from '@/lib/games/job-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-289 (Games 7/8): After the match, on the player's and the parent's event page once the coach publishes the
   evaluation (TRAK-282). The player reads it all: their job, how it went against what was asked, and the coach's note
   to them. TRAK-319 (Imad, 30 Oct): the parent reads the score and how it went against what was asked: never the job,
   "did the job" or the note. The coach's Publish step previews with this same component. */

const panel = `${CARD_EDGE} px-4 py-3`

export function GameReviewSection({ review, as, childName }: {
  review: Review
  as: 'player' | 'parent'
  /** The child's first name, as the parent reads it. */
  childName: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const said = words(review)
  return (
    <section aria-labelledby={id} className="arc grid gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className={SECTION_LABEL}>{t('family:grAfter')}</h2>
        <span className="text-meta text-ink-2">{t('family:grFinal', { ours: review.ourScore, theirs: review.theirScore })}</span>
      </div>
      {as === 'player' && review.job && <div className={panel}>
        <h3 className="text-meta font-medium text-ink">{t('common:yourJob')}</h3>
        <p className="mt-2 whitespace-pre-line text-meta text-ink-2">{shownJob(review.job)}</p>
      </div>}
      <div className={`${panel} grid gap-1`}>
        {as === 'player' && said.didJob && <p className="text-body font-medium text-ink">{said.didJob}</p>}
        <p className="text-meta text-ink-2">{t('family:grAsked', { asked: said.asked })}</p>
        <p className="text-meta text-ink">{said.against}.</p>
      </div>
      {as === 'player' && review.note && <div className="rounded-2xl px-4 py-3" style={{ background: 'rgb(var(--t-attention) / 0.15)' }}>
        <h3 className="text-meta font-medium text-ink">{review.coachName ? t('family:gpFromCoach', { name: review.coachName }) : t('family:gpFromYourCoach')}</h3>
        <p className="mt-2 whitespace-pre-line text-meta text-ink">{review.note}</p>
      </div>}
    </section>
  )
}
