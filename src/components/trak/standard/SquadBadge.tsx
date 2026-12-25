import type { ReactNode } from 'react'
import { useSideMenuScreen } from '@/lib/side-menu-screen'

/** The squad badge beside a page's title ("U16 · 15 Players"). */
export const BADGE = 'inline-flex items-center gap-1.5 rounded-lg border-2 border-ink bg-surface px-3 py-1.5 text-note font-extrabold tracking-tight text-ink'

/** TRAK-594–598 (Kostas, 25 Nov): the squad beside a coach page's title ("U18", "All squads", "U18 · 26 players") shows
 *  only where the side menu, and its squad picker, is off screen: a phone, a tablet held upright. On a laptop the
 *  picker already says it. A printed page keeps it, since paper has no side menu. */
export function SquadBadge({ children }: { children: ReactNode }) {
  const sideMenu = useSideMenuScreen()
  return <span data-squad-badge="" className={sideMenu ? `${BADGE.replace('inline-flex ', '')} hidden print:inline-flex` : BADGE}>{children}</span>
}
