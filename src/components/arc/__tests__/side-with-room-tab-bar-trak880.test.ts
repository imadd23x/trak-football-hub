import { afterEach, describe, expect, it } from 'vitest'
import { revealPanel, sideWithRoom } from '../lib/side-with-room'

// TRAK-880 (live check, 18 Dec): on a phone the floating tab bar covers the foot of the screen. A panel on the page
// counts the bar's top as the screen's edge, both to choose its side and to scroll itself clear; in a dialog it doesn't.
const at = (el: HTMLElement, top: number, bottom: number) => { el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect; return el }
const field = (inside: HTMLElement = document.body) => inside.appendChild(at(document.createElement('button'), 400, 440))
const bar = (top: number) => { const el = at(document.createElement('div'), top, top + 64); el.setAttribute('data-floating-bar', ''); return document.body.appendChild(el) }

describe('TRAK-880: panels clear the phone tab bar', () => {
  afterEach(() => { document.body.innerHTML = '' })
  const below = window.innerHeight - 440 // jsdom's screen: 768 tall, so 328 below the field and 400 above it

  it('opens below when the room is there, with no bar', () => {
    expect(sideWithRoom(field(), below - 8)).toBe('bottom')
  })

  it('counts the bar: the same panel opens above, where there is more room', () => {
    bar(window.innerHeight - 100)
    expect(sideWithRoom(field(), below - 8)).toBe('top')
  })

  it('in a dialog or sheet, which sits over the bar, the bar does not count', () => {
    bar(window.innerHeight - 100)
    const dialog = document.body.appendChild(document.createElement('div'))
    dialog.setAttribute('role', 'dialog')
    expect(sideWithRoom(field(dialog), below - 8)).toBe('bottom')
  })

  it('scrolls a panel clear of the bar, with 8 px to spare', () => {
    const panel = document.body.appendChild(document.createElement('div'))
    revealPanel(panel)
    expect(panel.style.scrollMarginBottom).toBe('')
    bar(window.innerHeight - 100)
    revealPanel(panel)
    expect(panel.style.scrollMarginBottom).toBe('108px')
  })
})
