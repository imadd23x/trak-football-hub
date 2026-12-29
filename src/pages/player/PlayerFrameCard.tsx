import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { familyH2 } from '@/components/trak/FamilyPage'
import { ShirtCard } from '@/components/player/ShirtCard'
import { CardBadges } from '@/components/player/Badges'
import { Arriving } from '@/components/trak/Outline'
import { CardOutline } from '@/components/player/PlayerOutlines'
import { Section, type SectionRead } from '@/components/player/Section'
import { BandBars } from '@/components/player/LatestEvaluation'
import { markOpened, openedAt } from '@/lib/games/news'
import { seasonYears, useMySeason } from '@/lib/my-season'
import { againstOf, matchDay, matchTitle, seasonTotals, usePlayerMatches, type PlayerMatch } from '@/lib/player-matches'
import { bandChange, overallOf, reportMonth, reportSummary, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { newerThanReport, useLatestAssessment, type PlayerAssessment } from '@/lib/player-assessment'
import { usePlayerShirt } from '@/lib/player-shirt'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-706 (Player frame 11/14, index TRAK-690; Imad, 2 Dec, bringing back the Card tab parked on 23 Sep): My card in the
   player frame, from card.js (cardFront, cardBackFace, cardPage, the reveal). The front: the academy and season; the
   player's face, name, position, shirt number and squad; Level, the latest report's overall band, and its six
   categories. The back: the best match (the latest the coach rated Above), goals and assists this season, and trainings
   attended. Flip turns it over. "Your card was updated" shows once, the first visit after a new report changes the
   level; the opened marks remember it, on the account since TRAK-681, so it shows once across devices. Below: the report behind it. No numbers, comparisons, tiers, character values,
   streak or badges (TRAK-691; R1). Switch off: no Card tab (PlayerSection opens Home); /player/passport stays parked.
   TRAK-1066: coach awards live in the Badges collection, alongside the milestone badges (TRAK-835). TRAK-1092: here
   that is one row; every one of them is on /player/card/badges (PlayerFrameBadges). */

const link = 'rounded-md font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** The card's facts that aren't the report's: the coach's position and season (season plan), shirt number and squad
 *  (the roster), the academy. Each shows when it's there; none holds up the card. */
type Who = { name: string; academy?: string; season?: string | null; position?: string | null; shirt?: number | null; squad?: string | null }

/** A new report changed the level, and the player hasn't been shown that yet. */
function cardUpdateDue(readerId: string, latest: FamilyReport) {
  const way = bandChange(latest.report)?.way
  return (way === 'up' || way === 'down') && openedAt(readerId, readerId, 'card', latest.evaluation_id) === undefined
}


/** TRAK-974: the latest standalone assessment, under Your game while it's newer than the latest report: its day, its
 *  bands and the coach's message. Shown here is opened (Home's row goes). Home's row opens it at #assessment, as the
 *  bell opens Awards. Its own read: a failure says so here and leaves the card alone. */
function LatestAssessment({ read, readerId }: { read: SectionRead<PlayerAssessment | null>; readerId: string }) {
  const { t } = useTranslation()
  const { hash, key } = useLocation()
  const shown = read.data
  useEffect(() => { if (shown) markOpened(readerId, readerId, 'evaluation', shown.id) }, [shown, readerId])
  const ready = read.data !== undefined || read.isError
  useEffect(() => {
    if (hash !== '#assessment' || !ready) return
    const frame = requestAnimationFrame(() => document.getElementById('assessment')?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash, key, ready])
  if (!shown && !read.isError) return null
  return <section aria-labelledby="assessment" className="grid gap-3">
    <div className="flex items-baseline justify-between gap-3">
      <h2 id="assessment" className={`${familyH2} m-0`}>{t('common:latestAssessment')}</h2>
      {shown && <span className="text-caption text-ink-2">{format(parseISO(shown.published_at), 'd MMM', { locale: dateLocale() })}</span>}
    </div>
    <Section read={read} what={t('common:yourLatestAssessment')} empty="" isEmpty={() => false}>
      {a => a && <div className={`${CARD} grid gap-5`}>
        <BandBars assessment={a} steps />
        {a.message && <div className="grid gap-1 border-t border-line pt-4">
          <p className="m-0 text-caption font-medium text-ink-2">{a.coach ? t('common:fromCoach', { name: a.coach }) : t('common:fromYourCoach')}</p>
          <p className="m-0 whitespace-pre-wrap break-words text-body text-ink-2">{a.message}</p>
        </div>}
      </div>}
    </Section>
  </section>
}

/** TRAK-727 (player look 4/15): the card as the back of the shirt, then Your game (the latest report's six parts in
 *  steps; its name opens it), Badges and Best match, under it on every screen (TRAK-752). No flip; trainings
 *  are in Stats. Before the first report: the card with no level, Badges and Best match. */
function LookCard({ who, latest, matches, assessment }: { who: Who; latest?: FamilyReport; matches: PlayerMatch[]; assessment?: ReactNode }) {
  const { t } = useTranslation()
  const { now, before } = latest ? reportSummary(latest.report) : { now: null, before: null }
  const best = matches.find(m => againstOf(m) === 'above')
  const c = seasonTotals(matches)
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
    <ShirtCard name={who.name} academy={who.academy} squad={who.squad} shirt={who.shirt} position={who.position}
      level={(now && overallOf(now)) ?? undefined} counts={{ matches: c.played, goals: c.goals, assists: c.assists }} />
    <div className="grid gap-6">
      {latest && now && <section aria-labelledby="your-game" className="grid gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="your-game" className={`${familyH2} m-0`}>{t('common:yourGame')}</h2>
          <Link to={`/player/development/reports/${encodeURIComponent(latest.evaluation_id)}`} className={`${link} inline-flex min-h-11 items-center text-caption text-ink-2 hover:underline`}>
            {t('coachSquad:sentReportName', { month: reportMonth(latest.report.report_day) })}
          </Link>
        </div>
        <div className={CARD}><BandBars assessment={now} before={before} steps /></div>
      </section>}
      {assessment}
      <CardBadges />
      {best && <section aria-labelledby="best-match" className="grid gap-3">
        <h2 id="best-match" className={`${familyH2} m-0`}>{t('common:bestMatch')}</h2>
        <Link to={`/player/matches/${encodeURIComponent(best.event_id)}`} className={`${CARD} ${link} flex items-center justify-between gap-3 text-body text-ink`}>
          {matchTitle(best)}, {matchDay(best, 'd MMM')} <ChevronRight size={18} aria-hidden="true" className="flex-none text-ink-3" />
        </Link>
      </section>}
    </div>
  </div>
}

function MyCard({ who, latest, matches, readerId, assessment }: { who: Who; latest: FamilyReport; matches: PlayerMatch[]; readerId: string; assessment?: ReactNode }) {
  const { t } = useTranslation()
  // Decided once, on arriving: marking it shown below mustn't swap it for the card before the player moves on.
  // Not when Home opens My card at its assessment (TRAK-974); it waits for the next visit.
  const { hash } = useLocation()
  const [reveal, setReveal] = useState(() => hash !== '#assessment' && cardUpdateDue(readerId, latest))
  useEffect(() => { if (reveal) markOpened(readerId, readerId, 'card', latest.evaluation_id) }, [reveal, readerId, latest.evaluation_id])
  const change = bandChange(latest.report)

  if (reveal && change) return <div className={`${CARD} grid justify-items-start gap-4`}>
    <h2 className="m-0 text-card font-medium tracking-[-0.01em] text-ink">{t('common:yourCardUpdated')}</h2>
    <p className="m-0 text-body text-ink-2">{t(change.way === 'up' ? 'common:levelUp' : 'common:levelDown', { band: bandWord(change.before.word), month: change.month })}</p>
    <Button onClick={() => setReveal(false)}>{t('common:seeMyCard')}</Button>
  </div>

  return <LookCard who={who} latest={latest} matches={matches} assessment={assessment} />
}

export default function PlayerFrameCard() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const reports = useFamilyReports(user?.id, true)
  const matches = usePlayerMatches(user?.id)
  const academy = useFamilyAcademy('player')
  const plan = useMySeason().data
  // TRAK-726: the same number as the frame's badge: the roster's, else the one given at sign-up.
  const roster = usePlayerShirt(user?.id)
  const wide = useSideMenuScreen()
  const assessmentRead = useLatestAssessment(user?.id)
  const { hash, state } = useLocation()
  if (!user) return null
  // TRAK-1092: Awards moved to the badge page; a link from before still finds them.
  if (hash === '#awards') return <Navigate to="/player/card/badges#awards" state={state} replace />

  // One section over two reads: the card shows once all are in, and its Retry reads them all again.
  const read = {
    data: reports.data && matches.data ? { reports: reports.data, matches: matches.data } : undefined,
    isError: reports.isError || matches.isError,
    isFetching: reports.isFetching || matches.isFetching,
    refetch: () => Promise.all([reports.refetch(), matches.refetch()]),
  }
  const who: Who = { name: profile?.full_name ?? '', academy: academy?.name, season: plan ? seasonYears(plan) : null,
    position: plan?.position, ...roster.data }

  // TRAK-727: a laptop's one column takes the frame's wide page, as Home's does.
  return <MobileShell width={wide ? 'wide' : 'page'}>
    <Arriving outline={<CardOutline />}><div className="arc grid pb-4">
      {/* TRAK-727: the card shows before the first report too. */}
      <Section read={read} empty={t('common:noReportYet')} isEmpty={() => false} lines={6}>
        {/* Keyed by the report, so a newer one arriving while open is decided afresh. */}
        {data => {
          const assessment = <LatestAssessment readerId={user.id}
            read={{ data: assessmentRead.data === undefined ? undefined : newerThanReport(assessmentRead.data, data.reports[0]?.sent_at),
              isError: assessmentRead.isError, isFetching: assessmentRead.isFetching, refetch: assessmentRead.refetch }} />
          return data.reports[0]
            ? <MyCard key={data.reports[0].evaluation_id} who={who} latest={data.reports[0]} matches={data.matches} readerId={user.id} assessment={assessment} />
            : <LookCard who={who} matches={data.matches} assessment={assessment} />
        }}
      </Section>
    </div></Arriving>
  </MobileShell>
}
