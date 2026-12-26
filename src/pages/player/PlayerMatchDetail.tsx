import { useContext, useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, BandPill, NavBar, LoadError } from '@/components/trak'
import { BackTrail } from '@/components/trak/standard/BackTrail'
import { INNER_TITLE } from '@/components/coach/PageTop'
import { FamilyLook, useFrameTrail } from '@/components/trak/FamilyFrame'
import { MatchOutline } from '@/components/trak/FamilyOutlines'
import { Bone } from '@/components/trak/Outline'
import { scoreToBand } from '@/lib/rating-engine'
import { parentMatchHref } from '@/lib/parent-data'
import { useReviews } from '@/lib/games/reviews'
import { ChevronLeft } from 'lucide-react'
import { ResultMark } from '@/components/trak/standard/ResultMark'
import { useTranslation } from '@/lib/i18n'
import { dateTag } from '@/lib/season-plan'
import { Button } from '@/components/arc/button/button'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/** TRAK-855: on a laptop the frame's top bar is the match's trail ("Events / vs …"), as an event page's; drawn once the
 *  match is known, so the bar never shows an empty title. */
function FrameTrail({ title }: { title: string }) {
  useFrameTrail(title)
  return null
}

/** TRAK-855: the trail other pages have, on a phone; on a laptop it's in the top bar. */
function MatchTrail({ role, title, heading = false, loading = false }: { role: 'player' | 'parent'; title: string; heading?: boolean; loading?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const list = `/${role}/matches`
  return <div className="mb-2 grid gap-1">
    <BackTrail current={title} crumbs={[{ label: t(role === 'parent' ? 'nav:events' : 'nav:matches'), href: list,
      onClick: click => { click.preventDefault(); navigate(list) } }]} />
    {heading && <h1 className={INNER_TITLE}>{title}</h1>}
    {loading && <Bone className="h-[31px] w-52 max-w-full tablet:h-[35px]" />}
  </div>
}

/** TRAK-990: a match before it's in: its way back, then its cards. */
export function MatchDetailLoading({ role }: { role: 'player' | 'parent' }) {
  const navigate = useNavigate()
  const inTopBar = !!useContext(FamilyLook).trail
  return <MobileShell>
    <div className="pt-6 pb-24 space-y-3">{!inTopBar && <MatchTrail role={role} title="…" loading />}<MatchOutline /></div>
    <NavBar role={role} activeTab={`/${role}/matches`} onNavigate={navigate} />
  </MobileShell>
}

/* Also the parent's match detail (TRAK-73): `role` picks the nav and the way
   back, and `limitedFor` says whether a child's match shows only what the
   parent already saw on their list (score, opponent, competition, venue, band). */
export default function PlayerMatchDetail({ role = 'player', limitedFor, playerUserId }: {
  role?: 'player' | 'parent'
  limitedFor?: (childId: string) => boolean
  playerUserId?: string
}) {
  const { t } = useTranslation()
  const matchesPath = `/${role}/matches`
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const inTopBar = !!useContext(FamilyLook).trail
  const ownerId = role === 'parent' ? playerUserId : user?.id
  // TRAK-289: a Games match has no rating; its coach's review is on the match's event page.
  const reviews = useReviews(ownerId)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<{
    id: string
    user: typeof user
    reloadKey: number
    ownerId: string
    match: any
    failed: boolean
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    setResult(null)
    if (!id || !user || !ownerId) return
    supabase.from('matches').select('*').eq('id', id).eq('user_id', ownerId).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        // An address that isn't a real id (a typo, a link cut short): the database refuses it as malformed (22P02). That's
        // not there, not a lost connection (TRAK-911).
        setResult({ id, user, reloadKey, ownerId, match: data, failed: !!error && error.code !== '22P02' })
      })
    return () => { cancelled = true }
  }, [id, user, reloadKey, ownerId])

  // Bind the displayed result to its request as well as cancelling old writes.
  // A new route or Auth refresh must hide the prior match before its effect runs.
  const currentResult = result && result.id === id && result.user === user && result.reloadKey === reloadKey && result.ownerId === ownerId
    ? result : null

  // Its link to the coach's review sits among the cards, so the page waits for that too.
  if (!currentResult || reviews.isLoading) return <MatchDetailLoading role={role} />

  const match = currentResult.match
  if (currentResult.failed || !match) return (
    <MobileShell>
      <div className="pt-12 pb-4 space-y-4">
        {currentResult.failed ? (
          <LoadError what={t('family:mdThisWhat')} onRetry={() => setReloadKey(k => k + 1)} />
        ) : (
          <p className="text-center text-meta text-ink-2" role="status">{t('family:mdUnavailable')}</p>
        )}
        <Button type="button" onClick={() => navigate(matchesPath)} variant="ghost" className="arc mx-auto">
          <ChevronLeft size={14} />
          {t('family:mdBack')}
        </Button>
      </div>
      <NavBar role={role} activeTab={matchesPath} onNavigate={navigate} />
    </MobileShell>
  )

  const limited = limitedFor?.(match.user_id) ?? false
  const band = match.computed_rating == null ? null : scoreToBand(match.computed_rating)
  const reviewEvent = match.session_id ? reviews.data?.bySession.get(match.session_id) : undefined
  const outcome: 'W' | 'L' | 'D' = match.team_score > match.opponent_score ? 'W'
    : match.team_score < match.opponent_score ? 'L' : 'D'
  const title = match.opponent ? t('events:vs', { opponent: match.opponent }) : t('coachSchedule:kindMatch')
  const formattedDate = new Date(match.created_at).toLocaleDateString(dateTag(), {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <MobileShell>
      <div className="pt-6 pb-24 space-y-3">
        {/* TRAK-855: the trail other pages have, naming the match (it was a grey back square, the name under the score), then
            the result on a plain white card (it had a grey glow and the date in capitals), the details under a heading, and
            Season so far's tiles. */}
        {/* TRAK-982: the way back names Matches (Events), and the match's name is the title under it. */}
        {inTopBar ? <FrameTrail title={title} /> : <MatchTrail role={role} title={title} heading />}

        <div className={CARD}>
          <div>
            <p className="text-caption text-ink-3">{formattedDate}</p>
            <div className="flex items-start justify-between mt-2">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-kit kit-card leading-none text-ink">
                    {match.team_score}–{match.opponent_score}
                  </span>
                  <ResultMark letter={outcome} />
                </div>
              </div>
              {band && <BandPill band={band} />}
            </div>
          </div>
        </div>

        {reviewEvent && <Link to={`/${role}/event/${reviewEvent}`}
          className="inline-flex min-h-11 items-center text-caption font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary">
          {t(role === 'parent' ? 'family:mdSeeEvaluation_parent' : 'family:mdSeeEvaluation_you')}</Link>}

        {/* Match info */}
        <section aria-labelledby="match-info" className={`grid gap-3 ${CARD}`}>
          <h2 id="match-info" className={SECTION_LABEL}>{t('family:mdMatchInfo')}</h2>
          {[
            { label: t('family:mdCompetition'), value: match.competition },
            { label: t('family:mdVenue'), value: match.venue },
            ...(limited ? [] : [
              { label: t('common:position'), value: match.position },
              { label: t('family:mdAgeGroup'), value: match.age_group },
              // TRAK-198: a quick-logged match has no minutes recorded; no row, never "0'".
              ...(match.minutes_played == null ? [] : [{ label: t('family:mdMinutes'), value: `${match.minutes_played}'` }]),
            ]),
          ].map(row => (
            <div key={row.label} className="flex items-center justify-between gap-3">
              <span className="text-caption text-ink-3">{row.label}</span>
              <span className="text-caption text-ink">{row.value || '—'}</span>
            </div>
          ))}
        </section>

        {/* Goal contributions */}
        {!limited && <dl className="grid grid-cols-2 gap-3">
          {[
            { label: t('common:goals'), value: match.goals ?? 0 },
            { label: t('common:assists'), value: match.assists ?? 0 },
          ].map(stat => (
            <div key={stat.label} className={CARD}>
              <dt className="text-caption text-ink-3">{stat.label}</dt>
              <dd className="mt-1 text-card font-medium leading-tight tracking-[-0.01em] text-ink tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>}

        {role === 'parent' && !reviewEvent && (match.session_id
          ? <Link to={parentMatchHref(match)} state={{ matchId: match.id, childId: ownerId }}
              className="inline-flex min-h-11 items-center text-caption text-primary focus-visible:ring-2 focus-visible:ring-primary">{t('family:mdCoachAssessment')}</Link>
          : <p className="text-caption text-muted-foreground">{t('family:mdNoAssessment')}</p>)}

      </div>
      <NavBar role={role} activeTab={matchesPath} onNavigate={navigate} />
    </MobileShell>
  )
}
