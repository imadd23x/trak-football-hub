import { createContext, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode, type Dispatch, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { supabase } from '@/integrations/supabase/client'
import { useFeature, useFeatureState } from '@/components/trak/parked'
import { PlayerFrame } from '@/components/player/PlayerFrame'
import { FAMILY_TABS, FamilyFramed } from '@/components/trak/NavBar'
import { SidebarRail } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { Avatar } from '@/components/arc/avatar/avatar'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useTranslation } from '@/lib/i18n'
import { ChildSwitcher } from '@/components/parent/ParentFamily'

/** Pages under no tab of their own, and the tab they sit under (the one their NavBar marks). */
const UNDER: [RegExp, string][] = [
  [/^\/player\/(match|event)\//, '/player/matches'],
  [/^\/player\/(season|calendar|feedback|report)/, '/player/home'],
  [/^\/parent\/(match|event|session)/, '/parent/matches'],
  // TRAK-530: All reports opens from Profile.
  [/^\/parent\/assessments/, '/parent/profile'],
  // TRAK-441 slice 5: an evaluation opens from Home's Latest evaluation, so it sits under Home (a match's stays under Events).
  // TRAK-529: a report opens from Home's Latest report.
  // TRAK-897: Consent with nothing to approve.
  [/^\/parent\/(season|assessment\/|report\/|consent)/, '/parent/home'],
]

/**
 * TRAK-441 slice 1 (Imad, 12 Nov): on a laptop a player and a parent get the coach's side menu (SidebarRail, as
 * CoachFrame), with Profile where the coach has Settings, and the coach's page widths. Behind the academy's
 * family_look switch until every family slice has landed. A phone gets the page with NavBar's glass tab bar, and with
 * the switch on, the pages' new look (useFamilyLook). An academy with the switch off, and everyone who isn't a player or
 * parent, get the page as it is. TRAK-990: at every size nothing shows until the switch has answered, so a page never
 * opens in its old look first.
 */
/** TRAK-441 slice 2: whether a page draws the family app in the coach's look (the academy's family_look switch),
 *  and, on a laptop, the top bar's place for a page's actions (Home's bell). */
export const FamilyLook = createContext<{ framed: boolean; actions: HTMLElement | null; trail: Dispatch<SetStateAction<FramePage | null>> | null
  /** TRAK-982: the player's frame, which on a phone draws a page's way back too. */
  player?: boolean }>({ framed: false, actions: null, trail: null })
/** `parent`: the page at `under`, when the page isn't one step in from its tab but two. `own`: the page draws its own title
 *  (FamilyPage), so the player's frame draws only the way back. */
export type FramePage = { title: string; under?: string; parent?: string; own?: boolean }
/** On a laptop the frame says so; on a phone a page that has a new look asks for itself. The answer is shared: one read
 *  per person, which the frame has waited for. */
export function useFamilyLook() {
  const { profile } = useAuth()
  const { framed } = useContext(FamilyLook)
  const family = profile?.role === 'player' || profile?.role === 'parent'
  const phone = useFeature(family && !framed ? 'family_look' : undefined)
  return framed || phone
}

/** A page's action in the laptop's top bar, where the coach has his bell; on a phone it stays where the page puts it. */
export function FrameActions({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const { actions } = useContext(FamilyLook)
  return actions ? createPortal(children, actions) : <>{fallback}</>
}

/** A page one step in (a match): on a laptop the top bar is its trail, "Matches / vs Parkview Athletic", as the coach's
 *  (TRAK-347), so the page draws none. True when the frame shows it; on a phone the page draws its own.
 *  TRAK-652: `under` is the tab the page sits under when its URL can't say (a player's training: Trainings). */
export function useFrameTrail(page: string, under?: string, parent?: string, own?: boolean) {
  const { trail } = useContext(FamilyLook)
  useEffect(() => {
    if (!trail) return
    const mine: FramePage = { title: page, under, parent, own }
    trail(mine)
    // TRAK-982: a page's outline fades out after the page is in, so it takes back only its own trail, never the page's.
    return () => trail(now => now === mine ? null : now)
  }, [trail, page, under, parent, own])
  return !!trail
}

export function FamilyFrame() {
  const { user, profile } = useAuth()
  const who = profile?.role === 'player' || profile?.role === 'parent' ? profile.role : null
  const wide = useSideMenuScreen()
  // TRAK-695: a player's academy may have the new player frame (player_frame), at every size. Until the switch has
  // answered, nothing shows, so a new section's link never bounces to Home first. A failed read counts as off.
  const asks = who === 'player' && !!user
  const frame = useFeatureState(asks ? 'player_frame' : undefined)
  // The answer is shared with the pages that ask for themselves on a phone (useFamilyLook).
  const look = useFeatureState(who && user ? 'family_look' : undefined)
  const blank = <div className="min-h-screen bg-ground" />
  if (asks && !frame.known) return blank
  if (asks && frame.on) return <PlayerFrame />
  if (who && user && !look.known) return blank
  if (!who || !look.on) return <Outlet />
  return <Framed who={who} name={profile?.full_name ?? ''} wide={wide} />
}

/** The child's academy, its name and logo (family_academy): the player's own, or the child the parent follows. */
export function useFamilyAcademy(who: 'player' | 'parent', needed = true) {
  const { user } = useAuth()
  const { selectedChild } = useParentChildren()
  const child = who === 'player' ? user?.id : selectedChild?.id
  return useQuery({
    queryKey: ['family-academy', user?.id, child],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('family_academy', { p_child: child! }).maybeSingle()
      if (error) throw error
      return data
    },
    enabled: needed && !!user && !!child,
    staleTime: 5 * 60_000,
  }).data
}

/** TRAK-1026: one tree for both widths, as the coach's frame (TRAK-301). The page sits at the same place in it on a phone
 *  and a laptop, so a tablet turned keeps what was typed. On a phone nothing is drawn around the page, and the page is
 *  told it has no frame: it draws its own title, way back and tab bar. */
const PHONE = { framed: false, actions: null, trail: null }

function Framed({ who, name, wide }: { who: 'player' | 'parent'; name: string; wide: boolean }) {
  const { t } = useTranslation()
  // Only the side menu names the academy.
  const academy = useFamilyAcademy(who, wide)
  const [actions, setActions] = useState<HTMLElement | null>(null)
  const [page, setPage] = useState<FramePage | null>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // The coach's page widths and laptop sizes (src/index.css), as the mockup draws them.
  // data-frame: on a big screen the column grows and full-width pages stop at 1,280 px (src/index.css, TRAK-772).
  useLayoutEffect(() => {
    if (!wide) return
    const root = document.documentElement
    root.dataset.layout = 'coach'
    root.dataset.frame = who
    return () => { delete root.dataset.layout; delete root.dataset.frame }
  }, [who, wide])
  // Fixed bars on a page centre beside the side menu (--rail-w), as in the coach's frame.
  const setRail = useCallback((width: number) => document.documentElement.style.setProperty('--rail-w', `${width}px`), [])
  useEffect(() => { if (!wide) document.documentElement.style.removeProperty('--rail-w') }, [wide])
  useEffect(() => () => { document.documentElement.style.removeProperty('--rail-w') }, [])

  const tabs = FAMILY_TABS[who].map(({ label, path, Icon }) => ({ id: path, label: t(`nav:${label}`), icon: Icon }))
  const active = page?.under ?? tabs.find(tab => pathname === tab.id || pathname.startsWith(`${tab.id}/`))?.id
    ?? UNDER.find(([page]) => page.test(pathname))?.[1] ?? ''
  // Slice 2: the academy's name and logo where the coach's frame has his club's; "Trak" until it's known.
  const brand = academy?.name || t('nav:trak')
  return <FamilyFramed.Provider value={wide}><FamilyLook.Provider value={wide ? { framed: true, actions, trail: setPage } : PHONE}>
    <SidebarRail label={t('nav:trak')} title={page?.title ?? tabs.find(tab => tab.id === active)?.label ?? ''} narrow={!wide} onWidthChange={setRail}
      trail={page ? [<Link key={active} to={active}>{tabs.find(tab => tab.id === active)?.label}</Link>] : undefined}
      brand={{ name: brand, logo: <Avatar name={brand} src={academy?.logo_url ?? undefined} size="sm" /> }}
      items={tabs.slice(0, -1)} footerItem={tabs[tabs.length - 1]}
      profile={{ name, detail: t(`nav:${who}`), avatar: <Avatar name={name} size="sm" /> }}
      active={active} onSelect={id => navigate(id)} afterBrand={who === 'parent' ? <ChildSwitcher /> : undefined}
      actions={<div ref={setActions} className="flex items-center gap-2" />}>
      <Suspense fallback={<div className="min-h-screen bg-ground" />}><Outlet /></Suspense>
    </SidebarRail>
  </FamilyLook.Provider></FamilyFramed.Provider>
}
