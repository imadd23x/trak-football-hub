import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, type LinkProps } from 'react-router-dom'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'

/* TRAK-696 (Player frame 2/14, R6 on TRAK-690; Imad, 2 Dec): an event, report, objective or match opens over its list,
   at a link of its own (modal.js in player_app_proposal_gold.html). The list's route ends in `/:id?`, so the list stays
   drawn, at its scroll, while the pop-up opens over it; a cold link draws the same. Close, Escape, a click outside and
   Back return to the list. A laptop and a tablet, either way up (TRAK-1070), get the centred pop-up, a phone the 92% sheet
   (BottomSheet, TRAK-450/566). The bell panel and More are layers of their own, so Escape shuts the top one
   first. What each pop-up shows is slices 6–9. */

export const FROM_LIST = { overList: true }

/** A row that opens its detail over this list. Closing then steps Back, so Back never reopens the pop-up. */
export function DetailLink(props: Omit<LinkProps, 'state'>) {
  return <Link {...props} state={FROM_LIST} />
}

export function DetailOverList({ list, title, description, wide = false, children }: {
  list: string; title: string; description?: string
  /** TRAK-1077: the pop-up's wide card (BottomSheet's `wide`), for a report told in two columns. */
  wide?: boolean; children?: ReactNode
}) {
  const { id } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const open = !!id
  // The row that opened the pop-up, read before the pop-up takes focus, so focus goes back to it (none on a cold link).
  const opener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!open) return
    const active = document.activeElement
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null
  }, [open])
  // Opened from the list: Back. A cold link, or one from elsewhere (Home, the bell): the list takes its place.
  const close = () => (state as typeof FROM_LIST | null)?.overList ? navigate(-1) : navigate(list, { replace: true })
  return <BottomSheet className="arc" open={open} onOpenChange={next => { if (!next) close() }} title={title} description={description} wide={wide}
    detents={[0.92]} focusTitle returnFocusTo={opener}>
    {children}
  </BottomSheet>
}
