import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from '@/lib/i18n'
import { CLUB_KIND_WORD, clubBookmarkId, clubDrillPath, playersAndTime, type ClubDrill } from '@/lib/training/club'
import { useClubDrillUses, useClubPictures } from '../useTraining'
import { CardBookmark } from '../library/BookmarkButton'

/* TRAK-638 (Club drills 2/7, parent TRAK-636): a club drill's card, in the Library card's look (DrillCard), with the
   club's own picture in place of Trak's pitch (Kostas, 28 Nov: his pictures, not redrawn). Players and time are in the
   staff's own wording. TRAK-639: and how many of the coach's trainings used it, and the bookmark (My drills). */

/** The club's picture, 16:9 and cropped to fill. Nothing drawn while its link loads, or if it can't be read. */
export function ClubPicture({ src, alt = '', className = '' }: { src: string | undefined; alt?: string; className?: string }) {
  return (
    <div className={`aspect-video overflow-hidden bg-raised leading-none ${className}`}>
      {src && <img src={src} alt={alt} loading="lazy" className="block h-full w-full object-cover" />}
    </div>
  )
}

export function ClubDrillCard({ drill, picture, used, footer }: { drill: ClubDrill; picture: string | undefined; used?: number
  /** TRAK-929: a button under the card (the Drills tab's Add, Swap in, In session), inside its border. */
  footer?: ReactNode }) {
  const { t } = useTranslation()
  const details = playersAndTime(drill)
  const box = 'overflow-hidden rounded-2xl border border-line bg-surface'
  const link = (
    <Link to={clubDrillPath(drill.id)}
      className={`flex flex-col transition-transform active:scale-[.98] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${footer ? 'flex-1 focus-visible:ring-inset' : `h-full ${box}`}`}>
      <ClubPicture src={picture} />
      <span className="grid gap-2 px-3 pt-2 pb-2.5 tablet:px-3.5 tablet:pb-3">
        <span className="text-[15px] font-medium leading-snug text-ink tablet:text-[17px]">{drill.name}</span>
        <span className="text-[13px] leading-snug text-ink-3">{t(CLUB_KIND_WORD[drill.kind])}</span>
        {details && <span className="mt-1 hidden text-[13px] leading-snug text-brand tablet:block">{details}</span>}
        {used !== undefined && <span className="text-[13px] leading-snug text-ink-3">{t('coachTraining:clubUsedIn', { count: used })}</span>}
      </span>
    </Link>
  )
  return footer ? <div className={`flex h-full flex-col ${box}`}>{link}{footer}</div> : link
}

/** Club drill cards in the Library's grid: two across on a phone, as many as fit on a laptop. Each has its bookmark. */
/** TRAK-935: `className` and `more` as DrillCards'. */
export function ClubDrillCards({ drills, label, action, className = 'grid grid-cols-2 gap-2.5 tablet:gap-3 tablet:[grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]', more }: { drills: readonly ClubDrill[]; label?: string; action?: (d: ClubDrill) => ReactNode
  className?: string; more?: ReactNode }) {
  const pictures = useClubPictures(drills.map(d => d.pictures[0] ?? ''))
  const uses = useClubDrillUses()
  return (
    <ul aria-label={label} className={className}>
      {drills.map(d => <li key={d.id} className="relative min-w-0">
        <ClubDrillCard drill={d} picture={d.pictures[0] ? pictures.data?.[d.pictures[0]] : undefined}
          used={uses.isSuccess ? (uses.data[d.id]?.length ?? 0) : undefined} footer={action?.(d)} />
        <CardBookmark drill={{ id: clubBookmarkId(d.id), name: d.name }} />
      </li>)}
      {more && <li className="min-w-0">{more}</li>}
    </ul>
  )
}
