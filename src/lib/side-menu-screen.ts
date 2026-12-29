import { useSyncExternalStore } from 'react'
import { useMedia } from '@/hooks/use-media'

/* TRAK-254: a laptop, or a tablet held sideways: wide enough for the coach's side
   menu, and tall enough not to be a phone turned sideways. The same query as the
   side menu in src/index.css; change both together. */
export const SIDE_MENU_QUERY = '(min-width: 1024px) and (min-height: 500px)'

function media() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(SIDE_MENU_QUERY) : null
}

/** True on a screen where a coach's tabs stand in the side menu. Callers check the role. */
export function useSideMenuScreen(): boolean {
  return useSyncExternalStore(
    onChange => {
      const query = media()
      query?.addEventListener?.('change', onChange)
      return () => query?.removeEventListener?.('change', onChange)
    },
    () => media()?.matches ?? false,
    () => false,
  )
}

/** TRAK-1068: a tablet held upright, an iPad mini (744 px) included: wider than a phone, below the side menu's width. The
 *  same query as the player's page width in src/index.css; change both together. */
export const UPRIGHT_QUERY = '(min-width: 600px) and (max-width: 1023.98px) and (min-height: 500px)'

export const useUprightTablet = () => useMedia(UPRIGHT_QUERY)
