import { afterEach, beforeEach } from 'vitest'

/** TRAK-982: on a phone an opened page's way back names only the page it returns to; an upright tablet shows the back
 *  arrow and the whole trail. A test that reads the trail calls this at its top to run as an upright tablet. The query is
 *  BackTrail's, the `tablet:` screen in tailwind.config.ts. */
export function asUprightTablet() {
  const TABLET = '(min-width: 768px) and (min-height: 500px)'
  let real: typeof window.matchMedia
  beforeEach(() => {
    real = window.matchMedia
    window.matchMedia = ((query: string) => query === TABLET ? { ...real(query), matches: true } : real(query)) as typeof window.matchMedia
  })
  afterEach(() => { window.matchMedia = real })
}
