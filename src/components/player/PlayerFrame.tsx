import { createContext, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, ChartColumn, ChevronRight, Ellipsis, House, IdCard, Settings, type LucideIcon } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useMedia } from '@/hooks/use-media'
import { SidebarRail } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { GlassTabBar } from '@/components/arc/glass-tabbar/glass-tabbar'
import { BottomSheet, CentredPopUps } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Avatar } from '@/components/arc/avatar/avatar'
import { PitchIcon } from '@/components/icons/PitchIcon'
import { PlayerRunIcon } from '@/components/icons/PlayerRunIcon'
import { PageTitle } from '@/components/coach/PageTop'
import { PlayerHomeBell } from '@/components/player/PlayerAlertsBell'
import { FamilyLook, useFamilyAcademy, type FramePage } from '@/components/trak/FamilyFrame'
import { FamilyFramed } from '@/components/trak/NavBar'
import { PagesWide } from '@/components/trak/MobileShell'
import { OfflineBanner, PageSaysOffline } from '@/components/player/OfflineBanner'
import { useSideMenuScreen, useUprightTablet } from '@/lib/side-menu-screen'
import { useUpcomingEvents, type PlayerEvent } from '@/lib/player-events'
import { useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { lineWord } from '@/lib/position-words'
import { usePlayerShirt } from '@/lib/player-shirt'
import { bandOfScore, overallOf, ratingsOn, useFamilyReports } from '@/lib/player-report'
import { useMySeason } from '@/lib/my-season'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { usePageTop } from '@/components/player/use-page-top'
import { BackTrail } from '@/components/trak/standard/BackTrail'
import { usePlayerPalette, usePlayerTheme } from '@/lib/player-theme'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-695 (Player frame 1/14, index TRAK-690; Imad, 2 Dec): the player app's seven sections in one frame, from
   shell.js in player_app_proposal_gold.html, behind the academy's player_frame switch. Structure only: today's look,
   Trak's names (R2: Schedule is Events, Games is Matches). R5, three sizes:
   - a laptop: the side menu with all seven, the academy at the top, the player at the bottom, the bell in the top bar;
   - a tablet held sideways (1,024–1,279 px): the same menu, starting folded to its icon rail;
   - a tablet held upright and a phone: Home, Events, Development and Matches in the tab bar, and More, a sheet with
     Stats, My card and Profile. More stays marked on those three. TRAK-1068: on the tablet the page takes 640 px and
     scrolls in its own box above the bar, so the bar never covers it and never moves.
   The sections themselves are Phase 2 (slices 4–13): until then each page is only its title. */

export type PlayerSectionId = 'home' | 'events' | 'development' | 'matches' | 'stats' | 'card' | 'profile'

type Section = { id: PlayerSectionId; path: string; word: 'home' | 'events' | 'development' | 'matches' | 'stats' | 'myCard' | 'settings'; Icon: LucideIcon | typeof PitchIcon }

/** The seven sections, in the menu's order. Matches keeps Trak's pitch (TRAK-265) and Events its calendar;
 *  Development is a little player running onto the ball (TRAK-766). */
export const PLAYER_SECTIONS: Section[] = [
  { id: 'home', path: '/player/home', word: 'home', Icon: House },
  { id: 'events', path: '/player/events', word: 'events', Icon: CalendarDays },
  { id: 'development', path: '/player/development', word: 'development', Icon: PlayerRunIcon },
  { id: 'matches', path: '/player/matches', word: 'matches', Icon: PitchIcon },
  { id: 'stats', path: '/player/stats', word: 'stats', Icon: ChartColumn },
  { id: 'card', path: '/player/card', word: 'myCard', Icon: IdCard },
  // TRAK-992: the player's own page is Settings, under the coach's gear; its address stays /player/profile.
  { id: 'profile', path: '/player/profile', word: 'settings', Icon: Settings },
]

/** A tablet held upright and a phone: these four in the tab bar; the rest sit behind More. */
export const PORTRAIT_TABS: PlayerSectionId[] = ['home', 'events', 'development', 'matches']

/** Below this width a laptop-size screen is a tablet held sideways, where the menu starts as its icon rail. */
const FOLDED_BELOW = '(max-width: 1279px)'

/** Today's player pages that sit one step in, and the section each belongs to, until slice 14 moves their links. */
const UNDER: [RegExp, PlayerSectionId][] = [
  [/^\/player\/match\//, 'matches'],
  [/^\/player\/(event\/|calendar|trainings)/, 'events'],
  [/^\/player\/(feedback|report)\//, 'development'],
  [/^\/player\/(season|passport)/, 'home'],
  // TRAK-992: How Trak works opens from a row of Settings.
  [/^\/how-it-works$/, 'profile'],
]

/** The section a page belongs to: its own, or the one it sits under. */
export function sectionOf(pathname: string): PlayerSectionId {
  const own = PLAYER_SECTIONS.find(section => pathname === section.path || pathname.startsWith(`${section.path}/`))
  return own?.id ?? UNDER.find(([page]) => page.test(pathname))?.[1] ?? 'home'
}

/** True inside the new frame: a section's route shows the new section, not today's page. */
const InPlayerFrame = createContext(false)

/**
 * A section's route. In the new frame, `framed`, the section's page (only its title, which the frame draws, until its
 * slice builds it). Outside it, today's page for the routes a player already has (Home, Matches, Profile), and Home for
 * the new ones, so a new link never opens an empty page for an academy with the switch off.
 */
export function PlayerSection({ children, framed }: { children?: ReactNode; framed?: ReactNode }) {
  if (useContext(InPlayerFrame)) return framed ?? null
  return children ? <>{children}</> : <Navigate to="/player/home" replace />
}

const NO_EVENTS: PlayerEvent[] = []

export function PlayerFrame() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const upcoming = useUpcomingEvents(user?.id ?? '')
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const wide = useSideMenuScreen()
  const upright = useUprightTablet() && !wide
  usePageTop(upright)
  const folded = useMedia(FOLDED_BELOW)
  const academy = useFamilyAcademy('player')
  // A page one step in (an event, a match) names itself; the header then leads back to its section (useFrameTrail).
  const [page, setPage] = useState<FramePage | null>(null)
  const [more, setMore] = useState(false)

  // The coach's page widths and laptop sizes (src/index.css), as today's family frame; data-frame lets the player's one
  // column grow on a big screen (Imad, 6 Dec) and take an upright tablet's width (TRAK-1068).
  useLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.frame = 'player'
    return () => { delete root.dataset.frame }
  }, [])
  useLayoutEffect(() => {
    if (!wide) return
    const root = document.documentElement
    root.dataset.layout = 'coach'
    return () => { delete root.dataset.layout }
  }, [wide])
  // TRAK-724: the look, on <html>, so sheets, dialogs and toasts portalled to <body> take it too; gone when the frame
  // closes. TRAK-856: always on in the frame (the academy's player_look switch is retired). TRAK-726: data-theme="dark"
  // gives Arc's own materials (the tab bar's glass, scrims, badges) their dark set; Tailwind's dark: needs .dark, untouched.
  // The Application theme (Profile, src/lib/player-theme.ts) chooses the colours: Trak, the default, is Pine as
  // TRAK-723 planned it (.trak-pine); Next-gen, Hellenic Olympic and Gold are .trak-nextgen, the last two with data-palette.
  // Light, chosen beside it in Profile (TRAK-754), is each theme's look in day colours: Trak's since TRAK-762 (Imad,
  // 5 Dec), the other three's since TRAK-799 (Kostas, 12 Dec), with data-theme="light" beside the theme's class.
  const palette = usePlayerPalette()
  const mode = usePlayerTheme()
  useLayoutEffect(() => {
    const root = document.documentElement
    const theme = palette === 'trak' ? 'trak-pine' : 'trak-nextgen'
    root.classList.add(theme)
    root.dataset.theme = mode
    if (palette === 'hellenic' || palette === 'gold') root.dataset.palette = palette
    return () => { root.classList.remove(theme); delete root.dataset.theme; delete root.dataset.palette }
  }, [mode, palette])
  // TRAK-726: in the look the frame carries the player: his shirt number (the badge), squad and academy, and in More his
  // latest level and position.
  const { data: shirt, isError: noShirt } = usePlayerShirt(user?.id)
  const latest = useFamilyReports(user?.id, true).data?.[0]
  const saved = useMySeason(undefined, true).data?.position
  // TRAK-1102: the season plan saves the position in English; it shows in the language showing.
  const position = saved ? lineWord(saved) : saved
  const setRail = useCallback((width: number) => document.documentElement.style.setProperty('--rail-w', `${width}px`), [])
  useEffect(() => { if (!wide) document.documentElement.style.removeProperty('--rail-w') }, [wide])
  useEffect(() => () => { document.documentElement.style.removeProperty('--rail-w') }, [])
  // A page changing closes the More sheet.
  useEffect(() => setMore(false), [pathname])

  const name = profile?.full_name ?? ''
  const where = [shirt?.squad, academy?.name].filter(Boolean).join(', ')
  const badge = (small?: boolean) => <ShirtBadge shirt={noShirt && !shirt ? null : shirt?.shirt} name={name} small={small} />
  const toCard = <Link to="/player/card" aria-label={t('nav:myCard')} className="grid min-h-11 min-w-11 flex-none place-items-center rounded-xl">{badge()}</Link>
  const rated = latest ? ratingsOn(latest.report, latest.report.report_day) : null
  const overall = rated ? overallOf(rated) : null
  const band = overall != null ? bandWord(bandOfScore(overall).word) : null
  const cardLine = band ? [band, position?.toLowerCase()].filter(Boolean).join(', ') : position
  const label = (section: Section) => t(`nav:${section.word}`)
  const active = page?.under ? sectionOf(page.under) : sectionOf(pathname)
  const current = PLAYER_SECTIONS.find(section => section.id === active)!
  const title = page ? page.title || page.parent! : label(current)
  // TRAK-1017: a page two steps in (a Play It Right topic) leads back to the one between, and names itself in its card.
  const parent = page?.under === current.path ? undefined : page?.parent
  const back = parent ? { to: page!.under!, label: parent } : { to: current.path, label: label(current) }
  // TRAK-707: the bell has his events from today on (as Home and Events read them), each opening its pop-up.
  const bell = user ? <PlayerHomeBell key={user.id} userId={user.id} look frame events={upcoming.data ?? NO_EVENTS} /> : null
  const go = (id: string) => { const section = PLAYER_SECTIONS.find(s => s.id === id); if (section) navigate(section.path) }
  const brand = academy?.name || t('nav:trak')
  // TRAK-697 (R7): one offline banner at the top of every page; the page's parts don't say it again.
  const body = <PageSaysOffline.Provider value={true}>
    <div className={wide ? 'mx-auto w-full trak-wide px-5 tablet:px-8 pt-4 empty:hidden' : 'mx-auto trak-page px-5 pb-3 empty:hidden'}><OfflineBanner /></div>
    <Suspense fallback={<div className="min-h-screen bg-ground" />}><Outlet /></Suspense>
  </PageSaysOffline.Provider>
  const context = { framed: true, actions: null, trail: setPage, player: true }

  const inMore = !PORTRAIT_TABS.includes(active)
  const tabs = PLAYER_SECTIONS.filter(section => PORTRAIT_TABS.includes(section.id))
  const behind = PLAYER_SECTIONS.filter(section => !PORTRAIT_TABS.includes(section.id))
  // TRAK-726: in the look, My card leads More.
  const rest = [...behind.filter(section => section.id === 'card'), ...behind.filter(section => section.id !== 'card')]
  // TRAK-726: in the look, Home's top bar is the player (badge, first name, squad and academy) with the bell; every other
  // section has its title and the badge, and My card and Profile only their title. TRAK-982: the badge is at the left on
  // every tab, as on Home.
  const lookHome = active === 'home' && !page
  const badgeLeft = active === 'card' || active === 'profile' ? null : toCard
  const header = lookHome ? <header className="arc mx-auto flex trak-page items-center justify-between gap-3 px-5 pb-4 pt-3">
    <h1 className="sr-only">{title}</h1>
    <div className="flex min-w-0 items-center gap-3">
      {toCard}
      <div className="min-w-0">
        <p className="truncate text-heading font-semibold text-ink">{name.trim().split(/\s+/)[0]}</p>
        {where && <p className="truncate text-caption text-ink-2">{where}</p>}
      </div>
    </div>
    <div className="flex flex-none items-center">{bell}</div>
  </header> : <header className={`arc mx-auto flex trak-page items-end gap-3 px-5 pt-3 ${page?.own ? 'pb-3' : 'pb-4'}`}>
    {/* TRAK-982: an opened page has its way back and the title under it; a tab has the badge at the left, as Home. */}
    {page ? <div className="min-w-0">
      <BackTrail className="mb-1" current={title}
        crumbs={[...(parent && page.title ? [{ label: label(current), href: current.path }] : []), { label: back.label, href: back.to }]} />
      {page.own ? null : parent ? <h1 className="sr-only">{parent}</h1> : <PageTitle>{title}</PageTitle>}
    </div> : <div className="flex min-w-0 items-center gap-3">{badgeLeft}<PageTitle>{title}</PageTitle></div>}
  </header>
  const items = PLAYER_SECTIONS.map(section => ({ id: section.id, label: label(section), icon: section.Icon }))
  // TRAK-1026: one tree for both widths, as the coach's frame (TRAK-301). The page sits at the same place in it on a phone
  // and a laptop, and only the parts around it come and go, so a tablet turned keeps a call made and words not yet saved.
  // TRAK-1068: an upright tablet is a column as tall as the screen: the page, which scrolls, then the bar.
  // TRAK-1070: there every pop-up is centred too, as wide as the page.
  return <InPlayerFrame.Provider value={true}><FamilyFramed.Provider value={true}><FamilyLook.Provider value={context}><CentredPopUps.Provider value={upright}>
    <div className={upright ? 'flex h-dvh flex-col' : 'contents'}>
    <SidebarRail label={t('nav:player')} title={title} narrow={!wide} onWidthChange={setRail} startFolded={folded}
      trail={page?.title || parent ? [<Link key={current.id} to={current.path}>{label(current)}</Link>,
        ...(parent && page!.title ? [<Link key="parent" to={back.to}>{back.label}</Link>] : [])] : undefined}
      brand={{ name: brand, logo: <Avatar name={brand} src={academy?.logo_url ?? undefined} size="sm" /> }}
      items={items.slice(0, -1)} footerItem={items[items.length - 1]}
      // TRAK-804: the menu's top already names the academy, so the foot says only his squad.
      profile={{ name, detail: shirt?.squad || t('nav:player'), avatar: badge(true) }}
      active={active} onSelect={go} actions={<div className="flex items-center gap-2">{bell}</div>}>
      <div data-page-scroll={upright ? '' : undefined} className={wide ? 'contents' : upright ? 'relative min-h-0 flex-1 overflow-y-auto overscroll-contain' : 'min-h-screen bg-ground pb-28'}>
        {/* A laptop's top bar shows the title; the page still has its one heading. */}
        {wide ? !page?.own && <h1 className="sr-only">{parent ?? title}</h1> : header}
        {/* TRAK-782: every tab takes My card's wide page beside the menu, not a phone-like column. */}
        <PagesWide.Provider value={wide}>{body}</PagesWide.Provider>
      </div>
    </SidebarRail>
    {!wide && <div data-floating-bar className={upright ? 'arc flex-none px-5 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3' : 'arc fixed inset-x-0 bottom-[calc(12px+env(safe-area-inset-bottom,0px))] z-50 px-3 pointer-events-none'}>
      <div className={`mx-auto ${upright ? 'max-w-[640px]' : 'max-w-[406px]'}`}>
        <GlassTabBar label={t('nav:player')} collapseOnScroll={!upright} value={inMore ? 'more' : active}
          onValueChange={value => value === 'more' ? setMore(true) : go(value)}
          onReselect={value => value === 'more' ? setMore(true) : pathname !== current.path && go(value)}
          style={{ ['--glass-active' as string]: 'rgb(var(--t-brand))' }}
          items={[
            ...tabs.map(section => ({ value: section.id, label: label(section), icon: <section.Icon /> })),
            { value: 'more', label: t('nav:more'), icon: <Ellipsis /> },
          ]} />
      </div>
    </div>}
    </div>
    {!wide && <BottomSheet className="arc" open={more} onOpenChange={setMore} title={t('nav:more')}>
      <ul className={`divide-y divide-line overflow-hidden ${CARD_EDGE} mb-4`}>
        {rest.map(section => <li key={section.id}>
          <Link to={section.path} aria-current={section.id === active ? 'page' : undefined} onClick={() => setMore(false)}
            className="flex min-h-[52px] w-full items-center gap-3 px-5 py-3 text-left text-body text-ink hover:bg-raised focus-visible:bg-raised">
            {section.id === 'card' ? <>
              {badge()}
              <span className="flex-1"><span className="block">{label(section)}</span>{cardLine && <span className="block text-caption text-ink-2">{cardLine}</span>}</span>
            </> : <>
              <section.Icon size={22} aria-hidden="true" className="flex-none" />
              <span className="flex-1">{label(section)}</span>
            </>}
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </Link>
        </li>)}
      </ul>
    </BottomSheet>}
  </CentredPopUps.Provider></FamilyLook.Provider></FamilyFramed.Provider></InPlayerFrame.Provider>
}
