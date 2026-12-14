import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlarmClock, ArrowBigUpDash, ArrowLeftRight, BadgeCheck, Cake, CalendarCheck, Check, ChevronRight, CloudRain, Compass, Crown, Flag,
  FlagTriangleRight, Hand, House, InfinityIcon, Leaf, MailOpen, MessageCircleMore, MessageSquareText, Move, PartyPopper, Pointer,
  Repeat, Rocket, Shirt, Snowflake, SquareCheckBig, Star, Target, TrendingUp, type LucideIcon,
} from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { headLink } from '@/components/player/HomeLook'
import { Section } from '@/components/player/Section'
import { familyH2 } from '@/components/trak/FamilyPage'
import { useFamilyFeature } from '@/components/trak/parked'
import { useAuth } from '@/contexts/AuthContext'
import {
  BADGES, BADGE_SETS, earned, freshBadges, markBadgesSeen, nextUp, progressOf, seenBadges, useBadgeCounts,
  type Badge, type BadgeCounts, type BadgeSet,
} from '@/lib/badges'
import { BADGE_ART as ART, BADGE_COLOURS } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'

/* TRAK-835 (IDP 25/27, index TRAK-810): the badges on My card and Home, where the academy's badges switch is on (the
   player only; the counts are TRAK-834's). My card: how many of all, Next up, then every badge by set; a badge opens its
   sheet. Home: each new badge (earned, not opened yet) until it's opened, else the last four and how many. The welcome to
   a squad shows Kick-off. Shapes per set from the v7 mockup, colours in fixed-colours.ts; lucide for its icons. */

const SHAPE: Record<BadgeSet, string> = {
  start: 'inset(9% 0 round 30%)',
  match: 'circle(50%)',
  train: 'polygon(50% 0,94% 25%,94% 75%,50% 100%,6% 75%,6% 25%)',
  obj: 'polygon(6% 2%,94% 2%,94% 60%,50% 100%,6% 60%)',
  hw: 'polygon(50% 0,100% 50%,50% 100%,0 50%)',
  look: 'inset(3% round 26%)',
  moment: 'polygon(50% 0,60.9% 9.4%,75% 6.7%,79.7% 20.3%,93.3% 25%,90.6% 39.1%,100% 50%,90.6% 60.9%,93.3% 75%,79.7% 79.7%,75% 93.3%,60.9% 90.6%,50% 100%,39.1% 90.6%,25% 93.3%,20.3% 79.7%,6.7% 75%,9.4% 60.9%,0 50%,9.4% 39.1%,6.7% 25%,20.3% 20.3%,25% 6.7%,39.1% 9.4%)',
  month: 'polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)',
}
/** The badges that show an icon; the rest show their number. */
const ICON: Record<string, LucideIcon> = {
  kickoff: Flag, about: MessageSquareText, task1: Check, report1: MailOpen,
  debut: Shirt, goal1: Target, assist1: Pointer, hat: Crown, above3: ArrowBigUpDash, homeaway: ArrowLeftRight,
  fullmonth: CalendarCheck, ever: InfinityIcon,
  obj1: FlagTriangleRight, all4: Star, up: TrendingUp,
  hw1: House, hwweek: SquareCheckBig, hwall: BadgeCheck,
  look1: MessageCircleMore, early: AlarmClock, choice: Hand, always: Repeat,
  bday: Cake, opener: PartyPopper, moved: Rocket, pos3: Move, pos4: Compass,
  moct: Leaf, mnov: CloudRain, mdec: Snowflake,
}

const card = 'rounded-2xl border border-line bg-surface'
const name = (badge: Badge) => `badges:${badge.id}_name` as 'badges:kickoff_name'

/** A badge as the mockup draws it: its set's shape and colour, its icon or number in a ring; grey until earned. `turn`:
 *  it turns in, as when it's opened. */
export function BadgeMark({ badge, on = true, size = 72, turn }: { badge: Badge; on?: boolean; size?: number; turn?: boolean }) {
  const Icon = ICON[badge.id]
  const c = BADGE_COLOURS[badge.set]
  const ring = badge.set === 'hw' ? '50%' : '62%'
  return <span aria-hidden="true" className={`relative grid flex-none place-items-center ${turn ? 'motion-safe:animate-badge-turn' : ''}`}
    style={{ width: size, height: size, filter: on ? `drop-shadow(0 ${size < 48 ? 2 : 5}px ${size < 48 ? 3 : 8}px ${ART.shadow})` : undefined }}>
    <span className={`absolute inset-0 ${on ? '' : 'bg-raised'}`} style={{ clipPath: SHAPE[badge.set], background: on
      ? `radial-gradient(90% 90% at 28% 20%,${ART.shine} 0,${ART.clear} 55%),linear-gradient(160deg,color-mix(in srgb,${c} 78%,${ART.light}),${c} 48%,color-mix(in srgb,${c} 64%,${ART.dark}))`
      : undefined }} />
    <span className={`relative grid place-items-center rounded-full ${on ? '' : 'text-ink-3 ring-2 ring-inset ring-line'}`}
      style={{ width: ring, height: ring, transform: badge.set === 'obj' ? 'translateY(-9%)' : undefined,
        color: on ? ART.on : undefined, background: on ? `color-mix(in srgb,${c} 52%,${ART.ring})` : undefined,
        boxShadow: on ? `inset 0 0 0 ${size * 0.028}px ${ART.edge}` : undefined }}>
      {Icon ? <Icon size={size * 0.36} strokeWidth={2.25} /> : <span className="font-kit leading-none" style={{ fontSize: size * 0.4 }}>{badge.target}</span>}
    </span>
  </span>
}

function Progress({ value, target, wide }: { value: number; target: number; wide?: boolean }) {
  const { t } = useTranslation()
  return <span className={`grid w-full justify-items-center gap-1.5 ${wide ? 'max-w-[200px]' : 'max-w-[72px]'}`}>
    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <span className="block h-full rounded-full bg-brand" style={{ width: `${(value / target) * 100}%` }} />
    </span>
    <span className="text-xs text-ink-3">{t('badges:of', { n: value, total: target })}</span>
  </span>
}

function Grid({ badges, counts, onOpen }: { badges: readonly Badge[]; counts: BadgeCounts; onOpen: (badge: Badge) => void }) {
  const { t } = useTranslation()
  return <div className="grid grid-cols-3 gap-x-2 gap-y-5 laptop:grid-cols-6">
    {badges.map(badge => {
      const on = earned(badge, counts)
      return <button key={badge.id} type="button" onClick={() => onOpen(badge)} aria-label={on ? `${t(name(badge))}, ${t('badges:earned')}` : undefined}
        className="flex min-w-0 flex-col items-center gap-2 rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <BadgeMark badge={badge} on={on} />
        <span className="text-[13px] font-semibold leading-tight text-ink">{t(name(badge))}</span>
        {!on && badge.target > 1 && <Progress value={progressOf(badge, counts)} target={badge.target} />}
      </button>
    })}
  </div>
}

function BadgeSheet({ badge, counts, onClose }: { badge: Badge | null; counts: BadgeCounts; onClose: () => void }) {
  const { t } = useTranslation()
  const on = !!badge && earned(badge, counts)
  return <BottomSheet className="arc" detents={[0.62]} open={!!badge} onOpenChange={open => { if (!open) onClose() }} title={badge ? t(`badges:set_${badge.set}`) : ''}>
    {badge && <div className="grid justify-items-center gap-3.5 px-2 pb-2.5 pt-5 text-center [perspective:900px]">
      <BadgeMark key={badge.id} badge={badge} on={on} size={176} turn />
      <p className="m-0 font-kit text-[38px] uppercase leading-none text-ink">{t(name(badge))}</p>
      <p className="m-0 text-[15px] font-medium text-ink">{t(`badges:${badge.id}_how` as 'badges:kickoff_how')}</p>
      {on ? <p className="m-0 inline-flex items-center gap-2 text-sm font-semibold text-ink-2">
        <span aria-hidden="true" className="size-2 rounded-full bg-success" />{t('badges:earned')}
      </p> : badge.target > 1 && <Progress value={progressOf(badge, counts)} target={badge.target} wide />}
    </div>}
  </BottomSheet>
}

/** The player's badges where the switch is on. The first time they show, the ones already earned count as seen. */
function usePlayerBadges() {
  const { user } = useAuth()
  const read = useBadgeCounts(user?.id, useFamilyFeature('badges'))
  const [open, setOpen] = useState<Badge | null>(null)
  const counts = read.data
  // ponytail: on a new device whose seen marks haven't arrived yet this counts what's earned as seen, so a badge not yet
  // opened elsewhere loses its "New"; it stays on My card. Wait for pullSeenMarks if that matters.
  useEffect(() => {
    if (user && counts && !Object.keys(seenBadges(user.id)).length) markBadgesSeen(user.id, BADGES.filter(b => earned(b, counts)).map(b => b.id))
  }, [user, counts])
  const show = (badge: Badge) => { if (user) markBadgesSeen(user.id, [badge.id]); setOpen(badge) }
  return { userId: user?.id, read, open, show, close: () => setOpen(null) }
}

/** Home's Badges: each new one until it's opened; else the last four earned and how many, to My card. */
export function HomeBadges() {
  const { t } = useTranslation()
  const { userId, read, open, show, close } = usePlayerBadges()
  if (!userId || read.data === null) return null
  return <Section label={t('badges:title')} action={<Link to="/player/card" className={headLink}>{t('nav:myCard')}</Link>}
    read={{ ...read, data: read.data }} what={t('badges:yours')} empty="" isEmpty={() => false} lines={1}>
    {counts => {
      const fresh = freshBadges(seenBadges(userId), counts)
      const got = BADGES.filter(badge => earned(badge, counts))
      return <>
        {fresh.length ? <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${card}`}>
          {fresh.map(badge => <li key={badge.id}>
            <button type="button" onClick={() => show(badge)} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-raised focus-visible:bg-raised focus-visible:outline-none">
              <BadgeMark badge={badge} size={56} />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="text-sm text-ink-3">{t('badges:newBadge')}</span>
                <span className="text-[15px] font-medium text-ink">{t(name(badge))}</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
            </button>
          </li>)}
        </ul>
          : <Link to="/player/card" aria-label={`${t('badges:title')}, ${t('badges:of', { n: got.length, total: BADGES.length })}`}
            className={`${card} flex items-center gap-3 px-5 py-3 hover:bg-raised focus-visible:bg-raised focus-visible:outline-none`}>
            <span className="flex gap-1.5">{got.slice(-4).map(badge => <BadgeMark key={badge.id} badge={badge} size={40} />)}</span>
            <span className="flex-1" />
            <span className="text-sm text-ink-3">{t('badges:of', { n: got.length, total: BADGES.length })}</span>
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </Link>}
        <BadgeSheet badge={open} counts={counts} onClose={close} />
      </>
    }}
  </Section>
}

/** My card's Badges: how many of all, Next up, then every badge by set. */
export function CardBadges() {
  const { t } = useTranslation()
  const { userId, read, open, show, close } = usePlayerBadges()
  const counts = read.data
  if (!userId || counts === null) return null
  const box = `${card} grid p-5 laptop:p-6`
  return <section aria-labelledby="badges" className="grid gap-3">
    <div className="flex items-baseline justify-between gap-3">
      <h2 id="badges" className={`${familyH2} m-0`}>{t('badges:title')}</h2>
      {counts && <span className="text-sm text-ink-3">{t('badges:of', { n: BADGES.filter(badge => earned(badge, counts)).length, total: BADGES.length })}</span>}
    </div>
    <Section read={{ ...read, data: counts }} what={t('badges:yours')} empty="" isEmpty={() => false} lines={6}>
      {counts => <div className="grid gap-3">
        {nextUp(counts).length > 0 && <div className={`${box} gap-3.5`}>
          <h3 className="m-0 text-sm font-normal text-ink-3">{t('badges:nextUp')}</h3>
          <Grid badges={nextUp(counts)} counts={counts} onOpen={show} />
        </div>}
        <div className={`${box} gap-[22px]`}>
          {BADGE_SETS.map(set => <div key={set} className="grid gap-3">
            <h3 className="m-0 text-sm font-normal text-ink-3">{t(`badges:set_${set}`)}</h3>
            <Grid badges={BADGES.filter(badge => badge.set === set)} counts={counts} onOpen={show} />
          </div>)}
        </div>
        <BadgeSheet badge={open} counts={counts} onClose={close} />
      </div>}
    </Section>
  </section>
}

/** The welcome to a squad: Kick-off, the player's first badge. */
export function FirstBadge() {
  const { t } = useTranslation()
  if (!useFamilyFeature('badges')) return null
  return <div className="grid justify-items-center gap-3.5 pt-6 text-center [perspective:900px]">
    <BadgeMark badge={BADGES[0]} size={176} turn />
    <p className="m-0 text-sm text-ink-3">{t('badges:firstBadge')}</p>
    <p className="m-0 font-kit text-[46px] uppercase leading-none text-ink">{t('badges:kickoff_name')}</p>
  </div>
}
