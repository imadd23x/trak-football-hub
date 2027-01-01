import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { useAuth } from '@/contexts/AuthContext'
import { useFit } from '@/components/player/use-fit'
import { CATEGORIES } from '@/components/player/LatestEvaluation'
import { levelOf, movedUp, ratingsOn, reportDate, reportPeriod, type FamilyReport } from '@/lib/player-report'
import { usePlayerShirt } from '@/lib/player-shirt'
import { dateLocale, i18n, useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { KickerMark, ReportPoster, Scribble } from './ReportArt'

/* TRAK-1076 (Player reports 3/12): the story's first chapter, a poster: the real period, "Your game, Alex.", the
   player's jersey with his roster number now, and one takeaway the report itself supports: the band against the
   report before, else the areas that moved up, else a plain welcome. Never a made-up insight.
   TRAK-1089: a word too long for the line ("Konstantinos", Greek's "παιχνίδι") shrinks the title until it fits.
   TRAK-1111 (Report look 4/11): the report mockup's cover, on the slide's pine: the kicker mark and the period, "YOUR
   GAME, ALEX." on two lines with the name in lime over the scribble, the opening line, then the jersey poster and
   Start my story. Under 740 px of story (a phone) one under the other; from 740 px the words and Start my story on
   the left and the poster down the right, as the mockup's. */

/** The one line the report supports, or null when it is too thin to say anything: a band that moved, else the areas
 *  that moved up, else a band that held. TRAK-1084: `who`, the player's first name, words it for the coach and the
 *  family ("Alex moved up in …"); without it, to the player, and a band that held reads as a sentence (TRAK-1111). */
export function takeaway(one: Pick<FamilyReport, 'report'>, who?: string): string | null {
  const level = levelOf([one])
  if (level?.line && level.way !== 'same') return level.line
  const r = one.report
  const now = ratingsOn(r, r.report_day)
  const up = now ? movedUp(now, r.last_report_day ? ratingsOn(r, r.last_report_day) : null) : []
  if (!up.length) return level?.way === 'same' && !who ? i18n.t('common:storyHeld') : level?.line ?? null
  const words = CATEGORIES.filter(([, key]) => up.includes(key)).map(([word]) => i18n.t(word))
  return who ? i18n.t('common:storyMovedUpName', { name: who, areas: words.join(', ') }) : i18n.t('common:storyMovedUp', { areas: words.join(', ') })
}

/** The kicker's dates, as the mockup writes them: "26 Oct – 6 Dec 2026" (the start's year too when it differs). */
function periodDates(from: string, to: string) {
  const year = (day: string) => format(parseISO(day), 'yyyy', { locale: dateLocale() })
  return `${reportDate(from)}${year(from) === year(to) ? '' : ` ${year(from)}`} – ${reportDate(to)} ${year(to)}`
}

/** "Your game," then the name on its own line, in lime over the scribble. Said as one line ("Your game, Alex."). */
function Headline({ first }: { first: string }) {
  const { t } = useTranslation()
  const title = first ? t('common:yourGameName', { name: first }) : t('common:yourGame')
  // min-w-0 keeps a long word inside the line, where useFit can see it and shrink it, instead of widening the slide.
  const ref = useFit<HTMLHeadingElement>(undefined, title)
  const at = first ? title.lastIndexOf(first) : -1
  return <h2 ref={ref} id="story-overview" aria-label={title}
    className="m-0 mt-5 min-w-0 font-kit kit-cover [&:lang(el)]:leading-[1.02] [@container(min-width:740px)]:mt-[clamp(26px,2.3cqw,42px)] [@container(min-width:740px)]:whitespace-nowrap">
    {at < 0 ? title : <>
      {title.slice(0, at).trim()}<br />
      <span className="relative inline-block text-report-lime">{title.slice(at)}<Scribble /></span>
    </>}
  </h2>
}

function Poster({ one, className }: { one: Pick<FamilyReport, 'report'>; className: string }) {
  const { user } = useAuth()
  const shirt = usePlayerShirt(user?.id).data?.shirt
  return <ReportPoster name={one.report.player_name} shirt={shirt} className={cn(className,
    // The mockup's grass stripes under the jersey, in the report's greens.
    "before:absolute before:-right-[22%] before:bottom-[4%] before:h-[32%] before:w-[135%] before:-rotate-[10deg] before:opacity-55 before:content-['']",
    'before:bg-[repeating-linear-gradient(173deg,rgb(var(--t-report-mint)/0.3)_0_9px,rgb(var(--t-report-pine-2))_10px_12px,transparent_13px_20px)]',
    '[@container(min-width:740px)]:before:-bottom-[14%]')} />
}

/** The cover. In a story it lies on the chapter's slide (ChapterSlide gives the pine); a phone's Start my story is the
 *  story's own, under it, and a wide story passes its `actions` to go under the words. `card`, the player's Full
 *  report: the same cover on its own pine card, with no next step. */
export function Overview({ one, actions, card = false }: { one: Pick<FamilyReport, 'report'>; actions?: ReactNode; card?: boolean }) {
  const { t } = useTranslation()
  const r = one.report
  const first = r.player_name.trim().split(/\s+/)[0] ?? ''
  return <section aria-labelledby="story-overview" data-story="overview"
    className={cn('grid min-w-0 text-report-paper [@container(min-width:740px)]:grid-cols-[minmax(0,48%)]',
      // Its own container, so the cover lays out by the card's width; relative, so the poster keeps to the card.
      card && 'relative isolate overflow-clip rounded-2xl bg-report-pine bg-gradient-to-r from-report-pine from-10% to-report-pine-2 p-5 [container-type:inline-size] laptop:p-6')}>
    <div className="relative z-[2] grid min-w-0 content-start">
      <p className="m-0 flex items-center gap-2.5 text-[12px] font-bold uppercase leading-tight tracking-[.085em] [@container(min-width:740px)]:gap-[13px] [@container(min-width:740px)]:text-[13px] [@container(min-width:740px)]:tracking-[.115em]">
        <KickerMark chapter="overview" className="h-[13px] [@container(min-width:740px)]:h-4" />
        <span aria-hidden="true">{periodDates(r.period_from, r.report_day)}</span>
        <span className="sr-only">{reportPeriod(r.period_from, r.report_day)}</span>
      </p>
      <Headline first={first} />
      <p className="m-0 mt-[22px] max-w-[33ch] text-[16px] leading-[1.4] tracking-[-.012em] [text-wrap:pretty] [@container(min-width:740px)]:mt-[clamp(28px,2.7cqw,48px)] [@container(min-width:740px)]:max-w-[35ch] [@container(min-width:740px)]:text-[clamp(17px,1.45cqw,21px)] [@container(min-width:740px)]:leading-[1.45]">
        {takeaway(one) ?? t('common:storyWelcome')}
      </p>
    </div>
    {/* A phone's bleeds to the slide's edges and takes the height left; a wide one fills the slide's right side. */}
    <Poster one={one} className={cn('mt-1.5 [@container(min-width:740px)]:absolute [@container(min-width:740px)]:inset-y-0 [@container(min-width:740px)]:left-[45%] [@container(min-width:740px)]:right-0 [@container(min-width:740px)]:m-0 [@container(min-width:740px)]:min-h-0',
      card ? 'min-h-[clamp(160px,50cqw,300px)]' : '-mx-[clamp(16px,5.4cqw,34px)] min-h-[clamp(160px,calc(100dvh-532px),390px)]')} />
    {actions && <div className="relative z-[3] mt-3.5 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}
