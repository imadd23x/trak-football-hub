import type { HTMLAttributes, ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CoachMenuButton } from '@/components/coach/CoachFrame'

/* TRAK-422 (Kostas, 13 Nov): ONE page title on every coach page. Its style is the design standard's (TRAK-768,
   docs/design-system/colour-and-type.md): 28 px on a phone, 32 px from a tablet, extra-bold. The title's row is at least
   40 px high, the avatar's height, so the title sits at the same height whether or not the avatar, a tab switch or a
   button shares its row; and every page's header starts 20 px below the top (below the laptop's top bar), so the gap
   above the title is the same everywhere. Inner pages (a match, a training, a player) keep their own header.
   TRAK-982 (23 Dec): on a laptop the title, its status and the page's buttons stay under the top bar as the page scrolls. */
export const PAGE_TITLE = 'flex min-h-10 min-w-0 items-center text-title font-extrabold leading-none tracking-[-0.02em] text-ink'

/** TRAK-422: the second style, an inner page's title (a match, a training, Who's here, Plan session): the match page's
 *  (Arc's Page header .title), 28 px on a phone, 36 px from 560 px wide, extra-bold (design standard). */
export const INNER_TITLE = 'text-title font-extrabold leading-[1.1] tracking-[-0.03em] text-ink'

export function PageTitle({ className, children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h1 className={cn(PAGE_TITLE, className)} {...rest}>{children}</h1>
}

/** The top of a coach page: the trail (a sub-page's way back, on a phone), the avatar that opens the menu (a phone),
 *  the title, what sits beside the title (`children`: a tab switch, buttons), and a line under it (`below`). */
export function PageTop({ title, subtitle, pill, trail, menu = !trail, below, titleId, className, children }: {
  title: ReactNode
  /** Beside the title, such as "U16 · 15 players". */
  subtitle?: ReactNode
  /** A StatusPill beside the subtitle, such as "Shared 22 Nov". */
  pill?: ReactNode
  trail?: ReactNode
  /** The avatar that opens the side menu on a phone. An opened page has the trail instead (TRAK-982); Season plan and
   *  Reports keep it too, for the menu's squad picker (TRAK-378). */
  menu?: boolean
  below?: ReactNode
  /** For a page that labels a region with its title, or moves focus to it. */
  titleId?: string
  className?: string
  children?: ReactNode
}) {
  const { profile } = useAuth()
  const { t } = useTranslation()
  return (
    // On a laptop the header's box goes (`contents`), so its title row can pin for the whole page, not only its own
    // height: 8 px of its 20 slip under the 64 px top bar, and it covers the column's 32 px sides.
    <header className={cn('grid gap-3 pt-5 pb-4 laptop:contents', className)}>
      {trail}
      <div data-title-row="" className={cn('flex flex-wrap items-center gap-x-6 gap-y-3 laptop:sticky laptop:top-14 laptop:z-[15] laptop:-mx-8 laptop:bg-ground laptop:px-8 laptop:pt-5', below ? 'laptop:pb-3' : 'laptop:pb-4')}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 self-start">
          {menu && <CoachMenuButton name={profile?.full_name || t('nav:coach')} />}
          <PageTitle id={titleId} tabIndex={titleId ? -1 : undefined} className={titleId ? 'outline-none' : undefined}>{title}</PageTitle>
          {subtitle && <span className="text-body font-medium text-ink-3 tabular-nums">{subtitle}</span>}
          {pill}
        </div>
        {children}
      </div>
      {below && <div className="laptop:pb-4">{below}</div>}
    </header>
  )
}
