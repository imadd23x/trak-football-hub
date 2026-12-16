import { useLayoutEffect } from 'react'

/** TRAK-853: the light Pine look on <html> while `on`, so sheets, dialogs and toasts portalled to <body> take it too;
 *  gone when the frame closes, as the player frame does (TRAK-724). The coach frame calls it for coaches; TRAK-855
 *  reuses it for parents, and TRAK-858 deletes it once light Pine is the only look. */
export function useLightPine(on: boolean) {
  useLayoutEffect(() => {
    if (!on) return
    const root = document.documentElement
    root.classList.add('trak-pine')
    root.dataset.theme = 'light'
    return () => { root.classList.remove('trak-pine'); delete root.dataset.theme }
  }, [on])
}
