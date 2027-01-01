import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import jersey from './art/jersey.webp'

/* TRAK-1075 (Player reports 2/12, index TRAK-1073): the player's shirt from behind, the surname above the number, for
   the report's story and its Full report (My card went back to its name and number, TRAK-1106). One blank
   illustration (art/jersey.webp, 720 px); the lettering is drawn over it from props, so it is never baked in.
   Everything is in the drawing's own units, so it keeps its proportions at any size. Upright always: the entry only
   fades and rises, and reduced motion has none. TRAK-1108: the lettering is printed as in the report mockup, cream
   with a pine outline and a hard pine shadow (report tokens, the same in every look), a one-digit number stretched
   wide and two digits narrowed. */

/** Everything after the first name ("van Dijk", "De Bruyne"); a one-word name whole. No surname is stored. */
export const surnameOf = (name: string) => {
  const words = name.trim().split(/\s+/)
  return (words.length > 1 ? words.slice(1) : words).join(' ')
}

const SIZE = 1254
/** The flat back between the seams, where lettering can go. */
const BACK = 600
// kit-card is 44 px: each line is that, scaled to its height on the shirt.
const NAME_SCALE = 168 / 44, NUMBER_SCALE = 610 / 44
/** The mockup's hard pine shadow. It sits on a group with no transform, so its offset stays in the drawing's units and
 *  is not scaled with the letters (the outline widths below are divided by the scale for the same reason). */
const shadow = (x: number, y: number) => ({ filter: `drop-shadow(${x}px ${y}px 0 rgb(var(--t-report-deep)))` })

/** Squeezes a line into `max` drawing units when it is wider: never cut, never on two lines. Again once the font has
 *  loaded. */
export function useSqueeze(max: number, text: string) {
  const ref = useRef<SVGTextElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof el.getComputedTextLength !== 'function') return
    const fit = () => {
      el.removeAttribute('textLength')
      if (el.getComputedTextLength() > max) el.setAttribute('textLength', String(max))
    }
    fit()
    void document.fonts?.ready.then(fit)
  }, [max, text])
  return ref
}

export function Jersey({ name, shirt, labelled = false, className }: {
  name: string
  /** The roster's number now: decoration, never a claim about the shirt worn in the period. None, and the back stays bare. */
  shirt?: number | null
  /** Alone, it names itself; beside the player's name it is hidden from a screen reader, which would read it twice. */
  labelled?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const surname = surnameOf(name)
  const stretch = shirt != null && shirt < 10 ? 1.22 : 0.9
  const nameRef = useSqueeze(BACK / NAME_SCALE, surname)
  const numberRef = useSqueeze(BACK / (NUMBER_SCALE * stretch), String(shirt ?? ''))
  const label = shirt == null ? t('common:jerseyOf', { name: surname }) : t('common:jerseyOfNumber', { name: surname, number: shirt })
  return <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role={labelled ? 'img' : undefined} aria-label={labelled ? label : undefined}
    aria-hidden={labelled ? undefined : true} data-jersey=""
    className={cn('aspect-square select-none motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-500', className)}>
    <image href={jersey} width={SIZE} height={SIZE} />
    <g textAnchor="middle" paintOrder="stroke" opacity={0.96} className="fill-report-paper stroke-report-deep font-kit kit-card">
      <g style={shadow(3, 5)}>
        <text ref={nameRef} transform={`translate(627 364) scale(${NAME_SCALE})`} strokeWidth={11 / NAME_SCALE}
          letterSpacing={14 / NAME_SCALE} lengthAdjust="spacingAndGlyphs" data-surname="">
          {surname.toUpperCase()}
        </text>
      </g>
      {shirt != null && <g style={shadow(7, 9)}>
        <text ref={numberRef} transform={`translate(627 903) scale(${NUMBER_SCALE * stretch} ${NUMBER_SCALE})`}
          strokeWidth={18 / NUMBER_SCALE} lengthAdjust="spacingAndGlyphs" data-shirt={shirt}>
          {shirt}
        </text>
      </g>}
    </g>
  </svg>
}
