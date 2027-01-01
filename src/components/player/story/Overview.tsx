import type { ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { Jersey } from '@/components/player/Jersey'
import { useFit } from '@/components/player/use-fit'
import { CATEGORIES } from '@/components/player/LatestEvaluation'
import { levelOf, movedUp, ratingsOn, reportPeriod, type FamilyReport } from '@/lib/player-report'
import { usePlayerShirt } from '@/lib/player-shirt'
import { i18n, useTranslation } from '@/lib/i18n'

/* TRAK-1076 (Player reports 3/12): the story's first chapter, a poster: the real period, "Your game, Alex.", the
   player's jersey with his roster number now, and one takeaway the report itself supports: the band against the
   report before, else the areas that moved up, else a plain welcome. Never a made-up insight.
   TRAK-1089: a word too long for the line ("Konstantinos", Greek's "παιχνίδι") shrinks the title until it fits.
   TRAK-1077: a wide story shows the words and its next step beside the jersey, in the one card. */

/** The one line the report supports, or null when it is too thin to say anything: a band that moved, else the areas
 *  that moved up, else a band that held. TRAK-1084: `who`, the player's first name, words it for the coach and the
 *  family ("Alex moved up in …"); without it, to the player. */
export function takeaway(one: Pick<FamilyReport, 'report'>, who?: string): string | null {
  const level = levelOf([one])
  if (level?.line && level.way !== 'same') return level.line
  const r = one.report
  const now = ratingsOn(r, r.report_day)
  const up = now ? movedUp(now, r.last_report_day ? ratingsOn(r, r.last_report_day) : null) : []
  if (!up.length) return level?.line ?? null
  const words = CATEGORIES.filter(([, key]) => up.includes(key)).map(([word]) => i18n.t(word))
  return who ? i18n.t('common:storyMovedUpName', { name: who, areas: words.join(', ') }) : i18n.t('common:storyMovedUp', { areas: words.join(', ') })
}

/** The words: the period, "Your game, Alex." and the takeaway. */
function Lead({ one }: { one: Pick<FamilyReport, 'report'> }) {
  const { t } = useTranslation()
  const first = one.report.player_name.trim().split(/\s+/)[0] ?? ''
  const title = first ? t('common:yourGameName', { name: first }) : t('common:yourGame')
  // min-w-0 keeps the long word inside the line, where useFit can see it, instead of widening the card.
  const titleRef = useFit<HTMLHeadingElement>(undefined, title)
  return <div className="grid min-w-0 gap-3">
    <p className="m-0 flex items-center gap-2 text-caption font-medium">
      <span aria-hidden="true" className="h-1 w-6 rounded-full bg-you" />
      {reportPeriod(one.report.period_from, one.report.report_day)}
    </p>
    <h2 ref={titleRef} id="story-overview" className="m-0 min-w-0 font-kit kit-hero leading-[0.9] [@media(max-height:700px)]:kit-card [&:lang(el)]:leading-[1.1]">
      {title}
    </h2>
    <p className="m-0 text-heading font-medium">{takeaway(one) ?? t('common:storyWelcome')}</p>
  </div>
}

function Shirt({ one, className }: { one: Pick<FamilyReport, 'report'>; className: string }) {
  const { user } = useAuth()
  const shirt = usePlayerShirt(user?.id).data?.shirt
  return <Jersey name={one.report.player_name} shirt={shirt} className={className} />
}

/** A phone's Overview: the words over the jersey. With `actions` (TRAK-1077, a wide story), the words and the
 *  story's next step beside the jersey. */
export function Overview({ one, actions }: { one: Pick<FamilyReport, 'report'>; actions?: ReactNode }) {
  if (actions !== undefined) return <section aria-labelledby="story-overview" data-story="overview"
    className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-center gap-6 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
    <div className="grid min-w-0 content-center gap-6"><Lead one={one} />{actions}</div>
    <Shirt one={one} className="mx-auto block w-[min(100%,22rem,50svh)]" />
  </section>
  return <section aria-labelledby="story-overview" data-story="overview"
    className="grid content-start gap-4 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
    <Lead one={one} />
    {/* Capped by the height too, so Start my story stays in view on a short phone. */}
    <Shirt one={one} className="mx-auto block w-[min(100%,18rem,30svh)] [@media(max-height:600px)]:w-[24svh]" />
  </section>
}
