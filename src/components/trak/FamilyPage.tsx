import { useContext, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { TOP_BAR } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { PageHeader } from '@/components/arc/blocks/page-header/page-header'
import { ArcProvider } from '@/components/arc/lib/arc-provider'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { cn } from '@/lib/utils'
import { FamilyLook, useFrameTrail } from './FamilyFrame'
import { Bone, Outline } from '@/components/trak/Outline'
import { CARD, CARD_EDGE, RowButton } from '@/components/trak/standard'
import { BackTrail } from '@/components/trak/standard/BackTrail'
import { useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-441 slices 5 and 6 (mockup, 12 Nov): the family pages' shared parts, the coach's. */

export const familyH2 = SECTION_LABEL
/** One column on a phone, two on a laptop; the page's sections are 24 px apart, 32 px on a laptop. */
export const familyColumns = 'grid grid-cols-[minmax(0,1fr)] gap-6 laptop:grid-cols-2 laptop:items-start laptop:gap-8'
export const familyStack = 'grid grid-cols-[minmax(0,1fr)] content-start gap-6 laptop:gap-8'

const RouterLink = ({ href, ...props }: { href: string; children?: ReactNode }) => <Link to={href} {...props} />

/** A page one step in (My season, an evaluation): the coach's page header. On a phone the way back is in the page
 *  (TRAK-982: the chevron and the tab's name); on a laptop the trail is the top bar's, and the title and its status stay
 *  under it as the page scrolls, as on the coach's match page. */
export function FamilyPage({ title, status, details, from, children }: {
  title: string
  status?: ReactNode
  details?: ReactNode
  /** The trail's first crumb: the tab this page sits under. */
  from: { label: string; href: string }
  children: ReactNode
}) {
  const wide = useSideMenuScreen()
  // In the player's frame the way back is the frame's on a phone too, and names `from`; the title is still this header's.
  const { player } = useContext(FamilyLook)
  const inTopBar = useFrameTrail(title, player ? from.href : undefined, player ? from.label : undefined, player)
  return <ArcProvider link={RouterLink}>
    <PageHeader className={cn('[--ph-bleed:1.25rem] tablet:[--ph-bleed:2rem]', inTopBar && !wide && '![--ph-bar:0px]')} top={wide ? `${TOP_BAR}px` : '0px'} actionsAt={wide && inTopBar ? 'title' : 'bar'}
      title={title} status={status} details={details}
      crumbs={inTopBar ? undefined : <BackTrail crumbs={[from]} current={title} />}>
      <div className="pt-4">{children}</div>
    </PageHeader>
  </ArcProvider>
}

/** TRAK-990: a page one step in (FamilyPage, a match or a training) before it's in, as tall as the header it becomes. The
 *  way back works from the start (on a laptop it's the side menu's); then the title, `facts` lines under it on a phone and
 *  one on a laptop, the `tabs`, and what's in the page. */
export function FamilyPageOutline({ from, facts = 0, tabs = 0, children }: {
  from: { label: string; href: string; onClick?: (click: MouseEvent<HTMLElement>) => void }
  facts?: number
  tabs?: number
  children: ReactNode
}) {
  const { t } = useTranslation()
  const wide = useSideMenuScreen()
  // The player's frame has the way back while the page loads too; its name comes with the page.
  const { player } = useContext(FamilyLook)
  useFrameTrail('', player ? from.href : undefined, player ? from.label : undefined, player)
  return <ArcProvider link={RouterLink}>
    {!wide && !player && <div className="arc flex h-14 items-center"><BackTrail label={t('common:back')} crumbs={[from]} current="…" /></div>}
    <Outline label={t('common:loading')}>
      {/* On a laptop the title is in the pinned row, 56 px, with the facts right under it; without facts, the page is. */}
      <div className={cn('grid gap-3.5 pb-5 pt-2 laptop:gap-0 laptop:pt-0', !facts && 'laptop:pb-0')}>
        <div className="laptop:flex laptop:h-14 laptop:items-center"><Bone className="h-[31px] w-52 max-w-full tablet:h-10" /></div>
        {facts > 0 && <span className="grid gap-2">{Array.from({ length: facts }, (_, i) => <Bone key={i} className={`h-[17px] laptop:h-[19px] ${i ? 'w-28 laptop:hidden' : 'w-52'}`} />)}</span>}
      </div>
      {tabs > 0 && <div className="flex h-11 items-center justify-around border-b border-line">{Array.from({ length: tabs }, (_, i) => <Bone key={i} className="h-4 w-20" />)}</div>}
      <div className="pt-4">{children}</div>
    </Outline>
  </ArcProvider>
}

export type FamilyRow = { key?: string; label: string; value?: ReactNode; to?: string; onClick?: () => void; expanded?: boolean; controls?: string
  /** TRAK-735: an icon before the label, and a line under it. */
  icon?: ReactNode; line?: string }

/** Profile's lists: a row that opens a page, does something, or only says something. */
export function FamilyRows({ rows }: { rows: FamilyRow[] }) {
  const body = (row: FamilyRow, open: boolean) => {
    // Words beside the label wrap as they always have. A status (a pill) keeps its size: one too long for the line sits
    // under the label (TRAK-992; Greek's "In your calendar" broke into two lines inside its pill on a phone).
    const status = row.value != null && typeof row.value !== 'string'
    return <>
    {row.icon && <span aria-hidden="true" className="flex-none text-ink-2 [&>svg]:size-[18px]">{row.icon}</span>}
    <span className={`flex min-w-0 flex-1 items-center gap-x-3 gap-y-1.5 ${status ? 'flex-wrap' : ''}`}>
      {row.line ? <span className="grid flex-1 gap-0.5"><span className="font-medium text-ink">{row.label}</span><span className="text-caption text-ink-3">{row.line}</span></span>
        : <span className={`text-ink ${status ? 'flex-auto' : 'flex-1'}`}>{row.label}</span>}
      {row.value != null && <span className={`text-ink-3 ${status ? 'max-w-full flex-none' : ''}`}>{row.value}</span>}
    </span>
    {open && <ChevronRight size={16} aria-hidden="true" className={`flex-none text-ink-3 transition-transform ${row.expanded ? 'rotate-90' : ''}`} />}
    </>
  }
  const line = 'flex min-h-[52px] w-full items-center gap-3 px-5 py-3 text-left text-body'
  const press = `${line} hover:bg-raised focus-visible:bg-raised`
  return <ul className={`divide-y divide-line overflow-hidden ${CARD_EDGE}`}>
    {rows.map(row => <li key={row.key ?? row.label}>
      {row.to ? <Link to={row.to} className={press}>{body(row, true)}</Link>
        : row.onClick ? <RowButton onClick={row.onClick} aria-expanded={row.expanded} aria-controls={row.controls} className={press}>{body(row, true)}</RowButton>
        // No chevron: its value lines up with the others' (20 px side, 16 px chevron, 12 px gap).
        : <div className={`${line} pr-12`}>{body(row, false)}</div>}
    </li>)}
  </ul>
}
