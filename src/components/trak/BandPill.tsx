import { forwardRef, memo } from 'react'
import { bandWord } from '@/lib/band-words'
import { useTranslation } from '@/lib/i18n'
import { BANDS, type BandType } from '@/lib/types'

export const BandPill = memo(
  forwardRef<HTMLSpanElement, { band: BandType }>(function BandPill({ band }, ref) {
    useTranslation()
    const config = BANDS.find(b => b.word.toLowerCase() === band) ?? BANDS[BANDS.length - 1]
    return (
      <span
        ref={ref}
        className="inline-flex items-center gap-1.5 px-3 py-1 text-note font-medium rounded-full"
        style={{
          // TRAK-458 (Kostas, 13 Nov): the band's colour and its darker edge; TRAK-556: the word in the band's ink,
          // black, or white on the dark violet and crimson (4.5:1 or more).
          color: config.ink,
          background: config.color,
          border: `1px solid ${config.border}`,
          fontFamily: 'var(--t-font)',
          fontWeight: 500,
          letterSpacing: '-0.03em',
        }}
      >
        {bandWord(config.word)}
      </span>
    )
  }),
)
