import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { UseQueryResult } from '@tanstack/react-query'
import { CalendarDays, Check, Clock, MapPin, UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { academyLine, eventDay, eventHeading, type PlayerEvent } from '@/lib/player-events'
import { venueParts } from '@/lib/venue-link'
import { planBadge, useSharedPlan } from '@/lib/games/shared-plans'
import { useReview, whatWeAsked, type Review } from '@/lib/games/reviews'
import { useMarkOpened, wasOpened } from '@/lib/games/news'
import { RESULT_PILL, matchOutcome } from '@/lib/games/results'
import { useFrameTrail } from '@/components/trak/FamilyFrame'
import { EventOutline } from '@/components/trak/FamilyOutlines'
import { TOP_BAR } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { PageHeader, PageHeaderPanel } from '@/components/arc/blocks/page-header/page-header'
import { ArcProvider } from '@/components/arc/lib/arc-provider'
import { BackTrail } from '@/components/trak/standard/BackTrail'
import { LockIcon } from '@/components/icons/LockIcon'
import { EventDetails } from './EventDetails'
import { LineUpCard } from './LineUpCard'
import { useSeenMarks } from '@/lib/seen-marks'
import { shownObjective } from '@/lib/objective-words'
import { shownJob } from '@/lib/games/job-words'
import { LoadAlert } from '@/components/trak/LoadError'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-441 slice 3.3 (Imad, 12 Nov): a match as a player and a parent read it, in the coach's look: his match header
   (the match said once: who, day, kick-off, venue, and a badge) over tabs. A player: Logistics, Game plan, Evaluation.
   A parent: Logistics, Evaluation, and nothing about the job, the note or the line-up (TRAK-319). "New" marks the tab
   this device hasn't opened. Behind the academy's family_look switch. Slice 7: a training, or any event that isn't a
   match, is the same header over its Logistics alone: no tabs, and nothing from the coach's training plan. */

type Tab = 'logistics' | 'plan' | 'evaluation'
type Who = { id: string; name: string }

const h2 = SECTION_LABEL
const label = 'text-caption text-ink-3'
const split = 'grid grid-cols-[minmax(0,1fr)] gap-4 pt-4 laptop:gap-6'
const col = 'grid grid-cols-[minmax(0,1fr)] gap-4 laptop:gap-6'
const meta = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const
const RouterLink = ({ href, ...props }: { href: string; children?: ReactNode }) => <Link to={href} {...props} />

/** The trail's first crumb: the page this one was opened from. */
export function useBackCrumb(back: { href: string; go: () => void }, as: 'player' | 'parent') {
  const { t } = useTranslation()
  const { href, go } = back
  return { label: t(href.endsWith('/home') ? 'nav:home' : href.endsWith('/trainings') ? 'nav:trainings' : as === 'player' ? 'nav:matches' : 'nav:events'), href,
    onClick: (click: MouseEvent<HTMLElement>) => { click.preventDefault(); go() } }
}

/** TRAK-990: before the event is in. What it is (a match has tabs) from the list it was opened from, if that was read;
 *  otherwise a match. */
export function FamilyMatchOutline({ kind, as, back }: { kind?: PlayerEvent['kind']; as: 'player' | 'parent'; back: { href: string; go: () => void } }) {
  return <EventOutline from={useBackCrumb(back, as)} tabs={(kind ?? 'match') !== 'match' ? 0 : as === 'player' ? 3 : 2} />
}

export function FamilyMatch({ event, changes, updated, child, as, back, under, cantMakeIt, children }: {
  event: PlayerEvent
  /** TRAK-134: what moved since this device last saw it. */
  changes: string[]
  /** TRAK-671: the player's "Updated 12 Nov", in the header beside the title, on the visit that saw the change. */
  updated?: ReactNode
  /** The child, with the first name a parent reads. */
  child: Who
  as: 'player' | 'parent'
  /** Where the trail's first crumb goes: the page this one was opened from. */
  back: { href: string; go: () => void }
  /** TRAK-652: on a laptop, the side menu's tab it sits under; without it, the one its URL says. */
  under?: string
  cantMakeIt?: ReactNode
  /** TRAK-601: under the logistics, a training's plan. */
  children?: ReactNode
}) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const { user } = useAuth()
  const wide = useSideMenuScreen()
  const { hash } = useLocation()
  const asPlayer = as === 'player'
  const isMatch = event.kind === 'match'
  const plan = useSharedPlan(event, child.id, asPlayer)
  const review = useReview(event, child.id, asPlayer)
  const title = event.opponent ? t('events:vs', { opponent: event.opponent }) : eventHeading(event)
  const inTopBar = useFrameTrail(title, under)
  const crumb = useBackCrumb(back, as)
  const [picked, setPicked] = useState<Tab | null>(null)
  // The tab with news, as it was when the page opened: showing it marks it opened, and "New" stays for this visit.
  const news = useRef<Tab | null>()

  // Only a match reads a plan or a review (the hooks wait for nothing otherwise).
  if (isMatch && (plan.isPending || review.isPending)) return <FamilyMatchOutline kind="match" as={as} back={back} />

  if (news.current === undefined && user) {
    // ponytail: never opened on this device, whatever its age; a "since" per reader if old matches read New too long.
    const unseen = (what: 'plan' | 'review') => !wasOpened(user.id, child.id, what, event.id, new Date(0).toISOString())
    news.current = review.data ? (unseen('review') ? 'evaluation' : null) : asPlayer && plan.data && unseen('plan') ? 'plan' : null
  }
  const cancelled = event.status === 'cancelled'
  // Not attending never reaches a family: the database's copy reads Not selected (20261107100000).
  const role = plan.data && (plan.data.plan.role === 'not_attending' ? 'not_selected' : plan.data.plan.role)
  const [ours, theirs] = review.data ? [review.data.ourScore, review.data.theirScore] : [0, 0]
  // TRAK-967 (Mist): Cancelled is risk; Won good, Lost risk, Drew a fact; a starter good, any other place a fact.
  const status = cancelled ? <StatusPill tone="risk" on="page">{t('coachHome:noteCancelled')}</StatusPill>
    : review.data ? <span className="inline-flex items-center gap-2.5"><span className="font-kit kit-row leading-none text-ink">{ours}–{theirs}</span>
      <StatusPill on="page" tone={RESULT_PILL[matchOutcome(ours, theirs).tone]}>{matchOutcome(ours, theirs).word}</StatusPill></span>
    : role ? <StatusPill on="page" tone={role === 'starter' ? 'good' : 'fact'}>{asPlayer ? t(`common:you_${role}`) : t(`common:child_${role}`, { name: child.name })}</StatusPill>
    : undefined

  const place = event.venue ? venueParts(event.venue).text : null
  const side = event.homeAway === 'home' ? t('coachSchedule:home') : event.homeAway === 'away' ? t('coachSchedule:away') : null
  const academy = academyLine(event)
  const extra = (tab: Tab) => news.current === tab ? <StatusPill tone="needs" size="sm">{t('common:new')}</StatusPill>
    : tab === 'plan' && plan.data && planBadge(plan.data.plan.updated, event) === 'updated' ? <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>
    : undefined
  // An alert opens the page at the plan (#game-plan); otherwise at the latest thing the coach sent.
  const first: Tab = hash === '#game-plan' && asPlayer && plan.data ? 'plan' : review.data ? 'evaluation' : asPlayer && plan.data ? 'plan' : 'logistics'
  // TRAK-855: the details and Can't make it on a card, as the page's other sections (they sat on the page colour).
  const logistics = <div className="grid gap-4 pt-4"><section className={`${CARD} grid gap-4`}><EventDetails event={event} changes={changes} bare />{cantMakeIt}</section>{children}</div>

  return <ArcProvider link={RouterLink}>
    {/* On a laptop the trail is the top bar's; TRAK-982: the title and its status stay under it, as the coach's match page. */}
    <PageHeader className="[--ph-bleed:1.25rem] tablet:[--ph-bleed:2rem]" top={wide ? `${TOP_BAR}px` : '0px'} actionsAt={wide && inTopBar ? 'title' : 'bar'}
      title={title} status={updated && !cancelled ? <span className="flex flex-wrap items-center gap-2">{status}{updated}</span> : status}
      crumbs={inTopBar ? undefined : <BackTrail current={title} crumbs={[crumb]} />}
      details={<>
        <span><CalendarDays {...meta} /><strong>{eventDay(event)}</strong></span>
        {event.time && <span><Clock {...meta} />{t(isMatch ? 'coachSquad:kickOffAt' : 'coachSquad:startsAt', { time: event.time })}{academy && `, ${academy}`}</span>}
        {(place || side) && <span><MapPin {...meta} />{place && <strong>{place}</strong>}{place && side && ', '}{side}</span>}
        {!asPlayer && <span><UserRound {...meta} />{child.name}</span>}
      </>}
      tabsLabel={title} value={picked ?? first} onValueChange={next => setPicked(next as Tab)}
      tabs={cancelled || !isMatch ? [] : [
        { value: 'logistics', label: t('coachMatches:actLogistics') },
        ...(asPlayer ? [{ value: 'plan', label: t('coachHome:gamePlan'), extra: extra('plan') }] : []),
        { value: 'evaluation', label: t('nav:evaluation'), extra: extra('evaluation') },
      ]}>
      {cancelled || !isMatch ? logistics : <>
        <PageHeaderPanel value="logistics">{logistics}</PageHeaderPanel>
        {asPlayer && <PageHeaderPanel value="plan"><Plan query={plan} eventId={event.id} childId={child.id} /></PageHeaderPanel>}
        <PageHeaderPanel value="evaluation"><Evaluation query={review} eventId={event.id} child={child} asPlayer={asPlayer} /></PageHeaderPanel>
      </>}
    </PageHeader>
  </ArcProvider>
}

function OnlyYou() {
  const { t } = useTranslation()
  return <span className="inline-flex flex-none items-center gap-1.5 text-meta text-ink-3"><LockIcon size={15} />{t('common:onlyYou')}</span>
}

/** A tab with nothing in it yet, or one that didn't load. */
function Quiet({ query, loadFailed, empty }: { query: UseQueryResult<unknown>; loadFailed: string; empty: string }) {
  return query.isError ? <LoadAlert className="mt-4" title={loadFailed} onRetry={() => void query.refetch()} retrying={query.isFetching} />
    : <p className="pt-4 text-body text-ink-2">{empty}</p>
}

function FromCoach({ name, note }: { name: string | null; note: string }) {
  const { t } = useTranslation()
  return <section className={CARD}>
    <div className="flex items-center justify-between gap-3"><h2 className={h2}>{name ? t('common:fromCoach', { name }) : t('common:fromYourCoach')}</h2><OnlyYou /></div>
    <p className="mt-2 whitespace-pre-line text-body text-ink-2">{note}</p>
  </section>
}

/** The player's own: his job (or, left out, that he is), the coach's note, the team's instructions and the line-up. */
function Plan({ query, eventId, childId }: { query: ReturnType<typeof useSharedPlan>; eventId: string; childId: string }) {
  const { t } = useTranslation()
  useMarkOpened(childId, 'plan', eventId, !!query.data)
  if (!query.data) return <Quiet query={query} loadFailed={t('common:couldntLoadPlan')} empty={t('common:planNotShared')} />
  const { plan, coachName, lineUp } = query.data
  const goals = plan.player?.goals ?? []
  const job = shownJob(plan.player?.job)
  return <div className={split}>
    <div className={col}>
      {plan.role === 'not_selected' ? <section className={CARD}><h2 className={h2}>{t('common:notInSquadThisWeek')}</h2></section>
        : job && <section className="rounded-2xl border border-brand/25 bg-brand/[.06] p-5 laptop:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className={h2}>{t('common:yourJob')}</h2><OnlyYou /></div>
          <p className="mt-2 whitespace-pre-line text-card font-medium leading-snug tracking-[-0.01em] text-ink">{job}</p>
        </section>}
      {plan.player?.note && <FromCoach name={coachName} note={plan.player.note} />}
      {goals.length > 0 && <section className={CARD}>
        <h2 className={h2}>{t('common:teamInstructions')}</h2>
        <ol className="mt-3 grid gap-4">{goals.map((goal, i) => <li key={i} className="flex gap-3">
          <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-ink text-meta font-medium text-surface">{i + 1}</span>
          <span className="grid"><span className="text-body font-medium text-ink">{shownObjective(goal.title || goal.looksLike)}</span>
            {goal.title && goal.looksLike && <span className="text-caption text-ink-2">{shownObjective(goal.looksLike)}</span>}</span>
        </li>)}</ol>
      </section>}
    </div>
    {lineUp && <LineUpCard lineUp={lineUp} />}
  </div>
}

/** After the match, in words: what was asked and how it went. The player also reads his job, whether he did it and the
 *  coach's note; a parent never does. */
function Evaluation({ query, eventId, child, asPlayer }: { query: UseQueryResult<Review | null>; eventId: string; child: Who; asPlayer: boolean }) {
  const { t } = useTranslation()
  useMarkOpened(child.id, 'review', eventId, !!query.data)
  if (!query.data) return <Quiet query={query} loadFailed={t('common:couldntLoadReview')} empty={t('coachMatches:afterMatch')} />
  const review = query.data
  const asked = whatWeAsked(review.expectation, review.context, review.contextCustom)
  const against = <StatusPill tone={review.against === 'above' ? 'good' : 'fact'}>{t(`coachMatches:against_${review.against}`)}</StatusPill>
  if (!asPlayer) return <div className={split}><section className={CARD}>
    <h2 className={h2}>{t('common:howItWentFor', { name: child.name })}</h2>
    <p className={`mt-3 ${label}`}>{t('common:whatWeAsked')}</p>
    <div className="mt-0.5 flex items-start justify-between gap-3"><p className="text-body text-ink">{asked}</p>{against}</div>
  </section></div>
  return <div className={split}>
    <div className={col}>
      {review.job && <section className={CARD}>
        <p className={label}>{t('common:yourJob')}</p>
        <p className="mt-0.5 whitespace-pre-line text-heading font-medium text-ink">{shownJob(review.job)}</p>
        {review.didJob && <p className="mt-3 flex items-center gap-2.5 text-body text-ink">
          {review.didJob === 'yes' && <span className="grid size-6 flex-none place-items-center rounded-full bg-success text-on-brand"><Check size={14} strokeWidth={2.4} aria-hidden="true" /></span>}
          {t(`common:didJob_${review.didJob}`)}
        </p>}
      </section>}
      <section className={CARD}>
        <p className={label}>{t('common:againstExpected')}</p>
        <div className="mt-0.5 flex items-start justify-between gap-3"><p className="text-heading font-medium text-ink">{asked}</p>{against}</div>
      </section>
    </div>
    {review.note && <FromCoach name={review.coachName} note={review.note} />}
  </div>
}
