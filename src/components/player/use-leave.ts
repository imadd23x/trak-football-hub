import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { historyIndex } from '@/lib/history-index'

/** Out of a full screen (a lesson, TRAK-1053's match moment), to where the player came from; to `page` when it was the
 *  first thing opened. */
export function useLeave(page: string) {
  const navigate = useNavigate()
  const { key } = useLocation()
  // Going back takes a moment: a second press in it would go back twice.
  const left = useRef(false)
  useEffect(() => { left.current = false }, [key])
  return () => {
    if (left.current) return
    left.current = true
    if (historyIndex()) navigate(-1)
    else navigate(page, { replace: true })
  }
}
