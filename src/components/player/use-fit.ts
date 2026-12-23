import { useLayoutEffect, useRef } from 'react'

/** Kit lettering at `max` px (or at its classes' size with no `max`), shrunk to the line when it's wider: never cut,
 *  never on two lines. Again once the font has loaded and when the card's width changes. */
export function useFit<T extends HTMLElement>(max: number | undefined, text: string) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = max ? `${max}px` : ''
      if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth) {
        const full = max ?? parseFloat(getComputedStyle(el).fontSize)
        el.style.fontSize = `${Math.floor(full * el.clientWidth / el.scrollWidth)}px`
      }
    }
    fit()
    const observer = new ResizeObserver(fit)
    if (el.parentElement) observer.observe(el.parentElement)
    void document.fonts?.ready.then(fit)
    return () => observer.disconnect()
  }, [max, text])
  return ref
}
