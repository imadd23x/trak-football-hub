/**
 * TRAK-227 (20 Oct live run): opened from a field low on a phone, a date
 * calendar or a time list dropped down past the end of the event sheet's
 * scroll area: cut off, over Next, and the coach had to scroll to reach it.
 *
 * Room is measured to the edges of what can be seen: the visible screen (which
 * the keyboard shrinks) and every scroll area the field sits in. A panel opens
 * below when there's `room` there, else on whichever side has more.
 */
/**
 * TRAK-880 (live check, 18 Dec): on a phone the floating tab bar covers the foot of the screen, and a date panel
 * opened down behind it, Done and all. A panel on the page treats the bar's top as the screen's edge; one in a dialog
 * or a sheet doesn't, as those sit over the bar.
 */
function barTop(node: HTMLElement): number {
  if (node.parentElement?.closest('[role="dialog"]')) return Infinity
  return document.querySelector('[data-floating-bar]')?.getBoundingClientRect().top ?? Infinity
}

function visibleBounds(field: HTMLElement): { top: number; bottom: number } {
  const visible = window.visualViewport
  let top = visible?.offsetTop ?? 0
  let bottom = Math.min(top + (visible?.height ?? window.innerHeight), barTop(field))
  for (let node = field.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY
    // `clip` cuts a panel off as surely as `hidden` (the "+" form's shape while it moves, Imad 23 Oct).
    if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'hidden' && overflow !== 'clip') continue
    const rect = node.getBoundingClientRect()
    top = Math.max(top, rect.top)
    bottom = Math.min(bottom, rect.bottom)
  }
  return { top, bottom }
}

export function sideWithRoom(field: HTMLElement | null, room: number): 'top' | 'bottom' {
  if (!field || typeof window === 'undefined') return 'bottom'
  const rect = field.getBoundingClientRect()
  const bounds = visibleBounds(field)
  const below = bounds.bottom - rect.bottom, above = rect.top - bounds.top
  return below >= room || below >= above ? 'bottom' : 'top'
}

/** Once a panel has finished opening: scroll it fully into view inside its scroll area, so nobody has to. */
export function revealPanel(panel: HTMLElement | null) {
  if (!panel) return
  const covered = window.innerHeight - barTop(panel) // TRAK-880: clear the tab bar, not only the screen's edge
  panel.style.scrollMarginBottom = covered > 0 ? `${Math.ceil(covered) + 8}px` : ''
  panel.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

/**
 * TRAK-713 (Send a task in Create's laptop pop-up): when neither side of the field has room for the whole panel, the
 * panel slides along until all of it is on screen, over its own field if it must, instead of running off an edge.
 * Measured from the layout, not the box, so an opening animation's scale and offset don't count.
 */
export function fitPanel(panel: HTMLElement | null, margin = 8) {
  if (!panel) return
  panel.style.translate = ''
  const parent = panel.offsetParent
  if (!parent) return
  const bounds = visibleBounds(panel)
  const top = parent.getBoundingClientRect().top + panel.offsetTop
  const bottom = top + panel.offsetHeight
  // The top edge wins when the panel is taller than the room: its month and arrows stay in reach.
  const shift = top < bounds.top + margin ? bounds.top + margin - top : bottom > bounds.bottom - margin ? Math.max(bounds.bottom - margin - bottom, bounds.top + margin - top) : 0
  if (shift) panel.style.translate = `0 ${Math.round(shift)}px`
}
