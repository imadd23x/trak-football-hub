import type { CSSProperties, MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { Breadcrumb } from '@/components/arc/breadcrumb/breadcrumb'
import { ArcProvider, type ArcLinkProps } from '@/components/arc/lib/arc-provider'
import { useMedia } from '@/hooks/use-media'
import { useTranslation } from '@/lib/i18n'

/** The `tablet:` screen in tailwind.config.ts; change both together. */
const TABLET = '(min-width: 768px) and (min-height: 500px)'

/** A page on the way back. `onClick` can go back through the history instead of following the link (the coach's trail). */
export type BackCrumb = { label: string; href: string; onClick?: (event: MouseEvent<HTMLElement>) => void }

function RouterLink({ href, ...props }: ArcLinkProps) {
  return <Link to={href} {...props} />
}

/** Design standard (docs/design-system/navigation-and-basics.md, TRAK-982): an opened page's way back, above its title,
 *  on every role. On a phone, one link: the chevron and the name of the page it returns to, the last crumb. A tablet held
 *  upright has the back arrow, then the whole trail. A laptop's top bar holds the trail, so a page there shows none. */
export function BackTrail({ crumbs, current, label, className, style }: {
  crumbs: BackCrumb[]
  /** This page's name, the trail's last part on a tablet. */
  current: string
  /** The trail's name for a screen reader. */
  label?: string
  className?: string
  style?: CSSProperties
}) {
  const tablet = useMedia(TABLET)
  const { t } = useTranslation()
  const up = crumbs.at(-1)
  // TRAK-1071: the trail may be narrower than its words, so it stays on one line.
  const box = ['arc flex min-w-0 items-center gap-2 [&>nav]:min-w-0', className].filter(Boolean).join(' ')
  if (!tablet) return up ? <div data-trail="" className={box} style={style}>
    {/* The chevron's tip sits on the page's edge; the link's 44 px height overhangs its row, so the title stays put. */}
    <Link to={up.href} onClick={up.onClick}
      className="-my-2 -ml-1.5 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-body font-medium text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />{up.label}
    </Link>
  </div> : null
  return <div data-trail="" className={box} style={style}>
    {/* TRAK-498/563: a plain arrow, its 36 px tap area overhanging the row; its tip on the page's edge. */}
    {up && <Link to={up.href} onClick={up.onClick} aria-label={t('common:back')}
      className="-my-1 -ml-3.5 flex h-9 w-9 flex-none items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={{ color: 'var(--accent-strong)' }}>
      <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />
    </Link>}
    <ArcProvider link={RouterLink}>
      <Breadcrumb ariaLabel={label} items={[...crumbs.map(({ label, href, onClick }) => ({ label, href, onClick })), { label: current }]} />
    </ArcProvider>
  </div>
}
