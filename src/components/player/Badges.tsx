import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Award, ChevronRight } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { headLink } from '@/components/player/HomeLook'
import { Section, type SectionRead } from '@/components/player/Section'
import { LoadError } from '@/components/trak/LoadError'
import { useArrived } from '@/components/trak/Outline'
import { useFamilyFeature } from '@/components/trak/parked'
import { useAuth } from '@/contexts/AuthContext'
import { useMedia } from '@/hooks/use-media'
import {
  BADGES, badgesIn, earned, earnedOn, freshBadges, markBadgesSeen, nextUp, seenBadges, stepsOf, useBadgeCounts,
  type Badge, type BadgeCounts, type Step,
} from '@/lib/badges'
import { BADGE_EDGE, BADGE_METAL } from '@/lib/fixed-colours'
import { markOpened, openedAt } from '@/lib/games/news'
import { frontNow, pinFront, pinsWork, turnPin } from '@/components/player/badge-pin'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { canonicalAwardType, useAwardName, usePlayerAwards, type PlayerAward } from '@/lib/player-awards'
import type { PlayerMatch } from '@/lib/player-matches'
import { CARD_EDGE, RowButton, SectionCard } from '@/components/trak/standard'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'

/* TRAK-835 (IDP 25/27, index TRAK-810): the badges on My card and Home, where the academy's badges switch is on (the
   player only; the counts are TRAK-834's). My card: how many of all and one row of what the player has, with "See all" to
   every badge and award on their own page (TRAK-1092, PlayerFrameBadges); a badge opens its sheet. Home: each new badge
   (earned, not opened yet) until it's opened, else the last four and how many. Kick-off opens once over Home when a
   squad's questions are sent (TRAK-1047), and the end of a Play It Right lesson shows each of its badges the lesson
   earned (TRAK-1021). */

const badgeArt = import.meta.glob<string>(
  ['./badge-art/*.webp', './badge-art/monthly/*.webp', './badge-art/awards/*.webp'],
  { eager: true, import: 'default', query: '?url&no-inline' },
)

// These illustrations show a full pitch. The centre mark sits on the halfway line.
const centreMarkTop: Partial<Record<string, string>> = { homeaway: '45.4%', pos3: '44.5%', pos4: '44.5%' }

const name = (badge: Badge) => `badges:${badge.id}_name` as 'badges:kickoff_name'

/** TRAK-887: the premium pin (badge-pin.ts), turning where `turn` asks and motion is allowed, else its still front;
 *  the flat artwork where pins can't be drawn. The same pin in both states, with a muted metal finish until earned. */
function BadgeMark({ badge, on = true, size = 72, turn, lazy, date }: {
  badge: { id: string; set: Badge['set'] | 'awards' }; on?: boolean; size?: number; turn?: boolean; lazy?: boolean; date?: readonly number[]
}) {
  const folder = badge.set === 'month' ? './badge-art/monthly' : badge.set === 'awards' ? './badge-art/awards' : './badge-art'
  const src = badgeArt[`${folder}/${badge.id}.webp`]
  const centreTop = centreMarkTop[badge.id]
  const [loadedArt, setLoadedArt] = useState<string>()
  const ready = !!src && loadedArt === src
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const turning = !!turn && !still
  const px = Math.round(size * Math.min(window.devicePixelRatio || 1, 2))
  const metal = BADGE_EDGE[badge.id] ?? BADGE_EDGE.apps50
  const dot = centreTop ? parseFloat(centreTop) / 100 : undefined
  const canvas = useRef<HTMLCanvasElement>(null)
  const day = date?.join('-')
  // A picture of the still front, 'turning', null for the flat artwork, undefined while the pin is drawn.
  const [pin, setPin] = useState<string | null | undefined>(() => !src || !pinsWork() ? null : turning ? undefined : frontNow(src, px))
  useEffect(() => {
    if (!src || !pinsWork()) return
    let gone = false, stop: (() => void) | null = null
    if (turning && canvas.current) void turnPin(canvas.current, src, px, metal, dot, day?.split('-').map(Number)).then(drawing => {
      if (gone) drawing?.()
      else { stop = drawing; setPin(drawing ? 'turning' : null) }
    })
    else void pinFront(src, px, metal, dot).then(front => { if (!gone) setPin(front) })
    return () => { gone = true; stop?.() }
  }, [turning, src, px, metal, dot, day])
  const flat = pin === null
  const reveal = flat && turn && ready

  return <span aria-hidden="true" data-pin={flat ? 'flat' : pin === undefined ? 'drawing' : pin === 'turning' ? 'turning' : 'still'}
    className={`relative grid flex-none place-items-center ${on ? 'drop-shadow-sm' : 'opacity-60 grayscale'} ${reveal ? 'motion-safe:animate-badge-turn' : ''}`}>
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading={lazy ? 'lazy' : undefined}
      onLoad={turn || centreTop ? () => setLoadedArt(src) : undefined}
      draggable={false}
      className={`object-contain ${flat ? '' : 'invisible'}`}
    />
    {pin && pin !== 'turning' && !turning && <img src={pin} alt="" draggable={false} className="absolute inset-0 size-full" />}
    {turning && !flat && <canvas ref={canvas} className="absolute inset-0 size-full" />}
    {flat && centreTop && ready && <span className="absolute left-1/2 aspect-square w-[1.5%] min-w-px -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{ top: centreTop, backgroundColor: BADGE_METAL.centre }} />}
    {on && reveal && <span
      className="pointer-events-none absolute inset-0 opacity-0 motion-safe:animate-badge-sheen"
      style={{
        mask: `url("${src}") center / contain no-repeat`,
        backgroundImage: `linear-gradient(117deg, transparent 41%, ${BADGE_METAL.sheen} 49%, transparent 58%)`,
        backgroundSize: '260% 100%',
      }}
    />}
  </span>
}

/** `wide` on the sheet, where a badge with two ways to earn it names each. */
function Progress({ step: { by, n: value, of: target }, wide }: { step: Step; wide?: boolean }) {
  const { t } = useTranslation()
  return <span className={`grid w-full justify-items-center gap-1.5 ${wide ? 'max-w-[200px]' : 'max-w-[72px]'}`}>
    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <span className="block h-full rounded-full bg-brand" style={{ width: `${(value / target) * 100}%` }} />
    </span>
    <span className="text-note text-ink-3">{t(wide && by ? `badges:of_${by}` : 'badges:of', { n: value, total: target })}</span>
  </span>
}

/** The badge page's badges and awards: three to a row on a phone, five on an upright tablet, six on a laptop. */
const GRID = 'grid grid-cols-3 gap-x-2 gap-y-5 tablet:grid-cols-5 laptop:grid-cols-6'

export function Grid({ badges, counts, onOpen }: { badges: readonly Badge[]; counts: BadgeCounts; onOpen: (badge: Badge) => void }) {
  const { t } = useTranslation()
  return <div className={GRID}>
    {badges.map(badge => {
      const on = earned(badge, counts)
      return <RowButton key={badge.id} onClick={() => onOpen(badge)} label={on ? `${t(name(badge))}, ${t('badges:earned')}` : undefined}
        className="flex min-w-0 flex-col items-center gap-2 rounded-xl text-center">
        <BadgeMark badge={badge} on={on} lazy />
        <span className="text-meta font-semibold leading-tight text-ink">{t(name(badge))}</span>
        {!on && stepsOf(badge, counts).slice(0, 1).map((step, i) => <Progress key={i} step={step} />)}
      </RowButton>
    })}
  </div>
}

/** A badge just earned, to open. `large` at the end of a lesson. */
function NewBadge({ badge, large, onOpen }: { badge: Badge; large?: boolean; onOpen: (badge: Badge) => void }) {
  const { t } = useTranslation()
  return <RowButton onClick={() => onOpen(badge)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-raised focus-visible:bg-raised">
    <BadgeMark badge={badge} size={large ? 72 : 56} />
    <span className="grid min-w-0 flex-1 gap-0.5">
      <span className="text-caption text-ink-3">{t('badges:newBadge')}</span>
      <span className={`${large ? 'text-heading' : 'text-body'} font-medium text-ink`}>{t(name(badge))}</span>
    </span>
    <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
  </RowButton>
}

/** `returnFocusTo`: what opened it, where that is still there when it closes. */
export function BadgeSheet({ badge, counts, onClose, returnFocusTo }: { badge: Badge | null; counts: BadgeCounts; onClose: () => void; returnFocusTo?: RefObject<HTMLElement | null> }) {
  const { t } = useTranslation()
  const on = !!badge && earned(badge, counts)
  const steps = badge ? stepsOf(badge, counts) : []
  const need = (by: Step['by']) => steps.find(step => step.by === by)?.of
  return <BottomSheet className="arc" centred open={!!badge} onOpenChange={open => { if (!open) onClose() }} returnFocusTo={returnFocusTo} title={badge ? t(`badges:set_${badge.set}`) : ''}>
    {badge && <div className="grid justify-items-center gap-3.5 px-2 pb-2.5 pt-5 text-center [perspective:900px]">
      <BadgeMark key={badge.id} badge={badge} on={on} size={176} turn date={earnedOn(badge, counts)} />
      <p className="m-0 font-kit kit-card uppercase leading-none text-ink">{t(name(badge))}</p>
      <p className="m-0 text-body font-medium text-ink">
        {t(`badges:${badge.id}_how` as 'badges:mjun_how', { matches: need('matches'), trainings: need('trainings'), weeks: need('weeks') })}</p>
      {/* TRAK-960: no "● Earned" line; the badge lights up once earned. One not earned yet keeps its progress bar. */}
      {!on && steps.map((step, i) => <Progress key={i} step={steps.length > 1 ? step : { ...step, by: undefined }} wide />)}
    </div>}
  </BottomSheet>
}

/** The player's badges where the switch is on. The first time they show, the ones already earned count as seen, but for
 *  `justEarned`. `sheet` is for the BadgeSheet of the badge that's open. */
export function usePlayerBadges(enabled = true, justEarned?: string) {
  const { user } = useAuth()
  const read = useBadgeCounts(user?.id, useFamilyFeature('badges') && enabled)
  const [open, setOpen] = useState<Badge | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const counts = read.data
  // ponytail: on a new device whose seen marks haven't arrived yet this counts what's earned as seen, so a badge not yet
  // opened elsewhere loses its "New"; it stays on My card. Wait for pullSeenMarks if that matters.
  useEffect(() => {
    if (user && counts && !Object.keys(seenBadges(user.id)).length) markBadgesSeen(user.id, BADGES.filter(b => earned(b, counts) && b.id !== justEarned).map(b => b.id))
  }, [user, counts, justEarned])
  // Only one already earned is seen: a badge looked up before then is still new once it's earned (TRAK-1024).
  const show = (badge: Badge) => {
    opener.current = document.activeElement as HTMLElement | null
    if (user && counts && earned(badge, counts)) markBadgesSeen(user.id, [badge.id])
    setOpen(badge)
  }
  return { userId: user?.id, read, show, sheet: { badge: open, onClose: () => setOpen(null), returnFocusTo: opener } }
}

/** Home's Badges: each new one until it's opened; else the last four earned and how many, to My card. `answersSent`: the
 *  answers on joining were sent just now, so the badge they earn is new, even on a first visit. */
export function HomeBadges({ answersSent }: { answersSent?: boolean }) {
  const { t } = useTranslation()
  const justEarned = answersSent ? 'about' : undefined
  const { userId, read, show, sheet } = usePlayerBadges(true, justEarned)
  if (!userId || read.data === null) return null
  return <Section label={t('badges:title')} action={<Link to="/player/card" className={headLink}>{t('nav:myCard')}</Link>}
    read={{ ...read, data: read.data }} what={t('badges:yours')} empty="" isEmpty={() => false} lines={1}>
    {counts => {
      const fresh = freshBadges(seenBadges(userId), counts, justEarned)
      const got = BADGES.filter(badge => earned(badge, counts)), total = badgesIn(counts).length
      return <>
        {fresh.length ? <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
          {fresh.map(badge => <li key={badge.id}><NewBadge badge={badge} onOpen={show} /></li>)}
        </ul>
          : <Link to="/player/card" aria-label={`${t('badges:title')}, ${t('badges:of', { n: got.length, total })}`}
            className={`${CARD_EDGE} flex items-center gap-3 px-5 py-3 hover:bg-raised focus-visible:bg-raised focus-visible:outline-none`}>
            <span className="flex gap-1.5">{got.slice(-4).map(badge => <BadgeMark key={badge.id} badge={badge} size={40} />)}</span>
            <span className="flex-1" />
            <span className="text-caption text-ink-3">{t('badges:of', { n: got.length, total })}</span>
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </Link>}
        <BadgeSheet counts={counts} {...sheet} />
      </>
    }}
  </Section>
}

function AwardMark({ type, size = 72, turn, date }: { type: string; size?: number; turn?: boolean; date?: Date }) {
  const id = canonicalAwardType(type)
  if (!id) return <span aria-hidden="true" className="grid place-items-center rounded-xl bg-raised text-brand" style={{ width: size, height: size }}>
    <Award size={size * 0.4} />
  </span>
  return <BadgeMark badge={{ id, set: 'awards' }} size={size} lazy={!turn} turn={turn}
    date={date && [date.getFullYear(), date.getMonth() + 1, date.getDate()]} />
}

function awardDay(award: PlayerAward) {
  const value = award.fixture?.date ?? award.at
  const day = value ? parseISO(value) : undefined
  return day && isValid(day) ? day : undefined
}

/** Awards on the badge page, where the bell and My card's row land (`#awards`), with the award in the link's state open. */
export function AwardBadges({ read, matches }: { read: SectionRead<PlayerAward[]>; matches: readonly PlayerMatch[] }) {
  const { t } = useTranslation()
  const awardName = useAwardName()
  const location = useLocation()
  const navigate = useNavigate()
  const arrived = useArrived()
  const category = useRef<HTMLSpanElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const [selectedId, select] = useState<string>()
  const linkedId = location.hash === '#awards' ? location.state?.awardId : undefined
  const selected = read.data?.find(award => award.id === (selectedId ?? linkedId))
  const ready = arrived && (read.data !== undefined || read.isError)
  useEffect(() => {
    if (location.hash !== '#awards' || !ready) return
    // Let the page finish its own arrival and scroll before taking the player to the category.
    const frame = requestAnimationFrame(() => category.current?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [location.hash, location.key, ready])

  const close = () => {
    select(undefined)
    if (linkedId) navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true })
  }
  const fixture = selected?.fixture
  const day = selected && awardDay(selected)
  const matchHref = fixture && (matches.some(match => match.event_id === fixture.id)
    ? `/player/matches/${encodeURIComponent(fixture.id)}`
    : `/player/events/${encodeURIComponent(fixture.id)}`)
  return <SectionCard titleAs="h2" title={<span ref={category} tabIndex={-1} className="scroll-mt-8 laptop:scroll-mt-[148px]">{t('common:awards')}</span>}>
    <Section read={read} what={t('common:yourAwards')} empty={t('common:firstAwardWaiting')}>
      {awards => <ul className={`${GRID} m-0 list-none p-0`}>
        {awards.map(award => {
          const title = awardName(award.type)
          const date = awardDay(award)
          const context = award.fixture?.title
          const shortDay = date && format(date, 'd MMM', { locale: dateLocale() })
          return <li key={award.id} className="min-w-0">
            <RowButton label={[title, award.match ?? shortDay].filter(Boolean).join(', ')}
              onClick={event => { opener.current = event.currentTarget; select(award.id) }}
              className="flex w-full min-w-0 flex-col items-center gap-1 rounded-xl text-center">
              <AwardMark type={award.type} />
              <span className="text-meta font-semibold leading-tight text-ink">{title}</span>
              {context && <span className="w-full break-words text-note leading-tight text-ink-2">{context}</span>}
              {shortDay && <span className="text-note leading-tight text-ink-3">{shortDay}</span>}
            </RowButton>
          </li>
        })}
      </ul>}
    </Section>
    <BottomSheet className="arc" centred narrow open={ready && !!selected} focusTitle
      returnFocusTo={opener.current ? opener : category} onOpenChange={open => { if (!open) close() }} title={t('common:awards')}>
      {selected && <div className="grid justify-items-center gap-2.5 px-2 pb-2.5 pt-4 text-center [perspective:900px]">
        <AwardMark key={selected.id} type={selected.type} size={176} turn date={day} />
        <p className="m-0 font-kit kit-card uppercase leading-none text-ink">{awardName(selected.type)}</p>
        {(fixture || selected.match) && <p className="m-0 break-words text-body font-semibold text-ink">{fixture?.title ?? selected.match}</p>}
        {fixture && day && <p className="m-0 text-caption text-ink-2">{format(day, 'd MMMM yyyy', { locale: dateLocale() })}</p>}
        {selected.why && <p className="m-0 max-w-full break-words text-body text-ink-2">{selected.why}</p>}
        {!fixture && day && <p className="m-0 text-caption text-ink-3">{t('badges:awardedOn', { date: format(day, 'd MMMM yyyy', { locale: dateLocale() }) })}</p>}
        {matchHref && <Link to={matchHref} className={`${headLink} flex min-h-11 items-center gap-1.5`}>
          {t('common:openMatch')} <ChevronRight size={16} aria-hidden="true" />
        </Link>}
      </div>}
    </BottomSheet>
  </SectionCard>
}

/** My card's row: the badges and awards the player has, newest first, up to 12. One with no day comes last. */
function newestFirst(counts: BadgeCounts | null | undefined, awards: readonly PlayerAward[]) {
  const won: { on: number; badge?: Badge; award?: PlayerAward }[] = []
  if (counts) for (const badge of BADGES) if (earned(badge, counts)) {
    const on = earnedOn(badge, counts)
    won.push({ badge, on: on ? new Date(on[0], on[1] - 1, on[2]).getTime() : 0 })
  }
  for (const award of awards) won.push({ award, on: awardDay(award)?.setHours(0, 0, 0, 0) ?? 0 })
  return won.sort((a, b) => b.on - a.on).slice(0, 12)
}

const BADGE_PAGE = '/player/card/badges'
const TILE = 'flex w-28 flex-none snap-start flex-col items-center gap-2 rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
const TILE_NAME = 'w-full break-words text-meta font-semibold leading-tight text-ink'

/** TRAK-1092 (Imad, 29 Dec): My card's Badges, one row that swipes sideways. A badge opens its sheet; an award opens the
 *  badge page with it open. With nothing earned yet, the badges that are next. Each read has its own Retry. */
export function CardBadges() {
  const { t } = useTranslation()
  const awardName = useAwardName()
  const { userId, read, show, sheet } = usePlayerBadges()
  const awardsOn = useFamilyFeature('awards')
  const awards = usePlayerAwards(awardsOn ? userId : undefined)
  const counts = read.data
  if (!userId || (!awardsOn && counts === null)) return null
  const reading = (counts === undefined && !read.isError) || (awardsOn && awards.data === undefined && !awards.isError)
  const won = newestFirst(counts, awards.data ?? [])
  const next = counts && !won.length ? nextUp(counts) : []
  return <section aria-labelledby="badges" className="grid grid-cols-[minmax(0,1fr)] gap-3">
    <SectionLabel action={<Link to={BADGE_PAGE} className={`${headLink} inline-flex min-h-11 items-center`}>{t('badges:seeAll')}</Link>}>
      <span id="badges">{t('badges:title')}</span>
      {counts && <span className="ml-2 text-caption font-normal text-ink-3">{t('badges:of', { n: BADGES.filter(badge => earned(badge, counts)).length, total: badgesIn(counts).length })}</span>}
    </SectionLabel>
    <Section read={{ data: reading ? undefined : true, isError: false, refetch: read.refetch }} empty="">
      {() => <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {won.length + next.length > 0 && <div className={`${CARD_EDGE} overflow-hidden`}>
          <ul className="m-0 flex list-none snap-x scroll-px-5 gap-2 overflow-x-auto overscroll-x-contain p-5 [scrollbar-width:none]">
            {won.map(({ badge, award }) => <li key={badge?.id ?? award!.id} className="contents">
              {badge ? <RowButton onClick={() => show(badge)} className={TILE}>
                <BadgeMark badge={badge} size={84} /><span className={TILE_NAME}>{t(name(badge))}</span>
              </RowButton> : <Link to={`${BADGE_PAGE}#awards`} state={{ awardId: award!.id }} className={TILE}>
                <AwardMark type={award!.type} size={84} /><span className={TILE_NAME}>{awardName(award!.type)}</span>
              </Link>}
            </li>)}
            {counts && next.map(badge => <li key={badge.id} className="contents">
              <RowButton onClick={() => show(badge)} className={TILE}>
                <BadgeMark badge={badge} on={false} size={84} /><span className={TILE_NAME}>{t(name(badge))}</span>
                <Progress step={stepsOf(badge, counts)[0]} />
              </RowButton>
            </li>)}
          </ul>
        </div>}
        {counts === null && awards.data?.length === 0 && <p className="m-0 text-caption text-ink-3">{t('common:firstAwardWaiting')}</p>}
        {read.isError && !counts && <LoadError what={t('badges:yours')} onRetry={() => { read.refetch() }} retrying={read.isFetching} />}
        {awards.isError && !awards.data && <LoadError what={t('common:yourAwards')} onRetry={() => { void awards.refetch() }} retrying={awards.isFetching} />}
      </div>}
    </Section>
    {counts && <BadgeSheet counts={counts} {...sheet} />}
  </section>
}

/** TRAK-1021: the Play It Right badges a lesson earned, for its end, each until they leave; null when there are none.
 *  Called from the lesson's start, so it knows which they had. Not `enabled`: nothing is asked for. */
export function useLessonBadges(enabled: boolean) {
  const { read: { data: counts }, show, sheet } = usePlayerBadges(enabled)
  const [had, setHad] = useState<ReadonlySet<string>>()
  const set = counts ? badgesIn(counts).filter(badge => badge.set === 'pir') : []
  if (counts && set.length && !had) setHad(new Set(set.filter(badge => earned(badge, counts)).map(badge => badge.id)))
  const won = had && counts ? set.filter(badge => earned(badge, counts) && !had.has(badge.id)) : []
  if (!counts || !won.length) return null
  // After the cheer has started.
  return <Reveal delay={0.9} className="grid gap-3">
    {won.map(badge => <div key={badge.id} className={`${CARD_EDGE} overflow-hidden`}>
      <NewBadge badge={badge} large onOpen={show} />
    </div>)}
    <BadgeSheet counts={counts} {...sheet} />
  </Reveal>
}

/** TRAK-1047: Kick-off, the player's first badge, over Home once their answers on joining are sent. It opens once ever.
 *  `focus`: Home under it shows My focus (TRAK-1053). */
export function FirstBadge({ returnFocusTo, focus }: { returnFocusTo: RefObject<HTMLElement | null>; focus: boolean }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const [open, setOpen] = useState(() => !!user && openedAt(user.id, user.id, 'badge', 'kickoff') == null)
  const shown = useFamilyFeature('badges') && open
  useEffect(() => { if (shown && user) markOpened(user.id, user.id, 'badge', 'kickoff') }, [shown, user])
  // Its back carries today.
  const [today] = useState(() => { const now = new Date(); return [now.getFullYear(), now.getMonth() + 1, now.getDate()] })
  const first = profile?.full_name?.trim().split(/\s+/)[0]
  return <BottomSheet className="arc" centred narrow open={shown} onOpenChange={setOpen}
    returnFocusTo={returnFocusTo} title={t('badges:setupComplete')}>
    <div className="pine-buttons grid justify-items-center gap-3.5 text-center [perspective:900px]">
      <BadgeMark badge={BADGES[0]} size={176} turn date={today} />
      <p className="m-0 text-body text-ink-2">{t('badges:earnedFirst')}</p>
      <p className="m-0 font-kit kit-card uppercase leading-none text-ink">{t('badges:kickoff_name')}</p>
      <p className="m-0 text-body text-ink-2">{first ? t('badges:allSet', { name: first }) : t('badges:allSetUnnamed')}{focus && ` ${t('badges:focusWaiting')}`}</p>
      <Button size="lg" className="mt-1 w-full" onClick={() => setOpen(false)}>{t('badges:goHome')}</Button>
    </div>
  </BottomSheet>
}
