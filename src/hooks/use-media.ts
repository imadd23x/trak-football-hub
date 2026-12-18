import { useEffect, useState } from 'react'

/** Whether a media query matches, following its changes. */
export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const list = window.matchMedia(query)
    const change = () => setMatches(list.matches)
    change()
    list.addEventListener?.('change', change)
    return () => list.removeEventListener?.('change', change)
  }, [query])
  return matches
}
