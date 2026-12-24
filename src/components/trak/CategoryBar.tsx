import { ArrowDown, ArrowUp } from 'lucide-react'
import { BANDS, PINE_BANDS } from '@/lib/types'
import { scoreColor, scoreToBand } from '@/lib/rating-engine'
import { useTranslation } from '@/lib/i18n'
import { STAGES, STAGE_COUNT, isStage, stageColours } from '@/lib/rating-areas'
import { bandWord } from '@/lib/band-words'
import { StatusPill } from '@/components/trak/standard/StatusPill'

interface CategoryBarProps {
  label: string
  /** TRAK-501: none yet draws the empty bar, with no band word. */
  score?: number
  /** TRAK-725 (player look): the band as five steps with its word, no number. */
  steps?: boolean
  /** With steps: the band moved up (1) or down (-1) since the report before. */
  move?: -1 | 0 | 1
  /** TRAK-814: a stage, 0 to 2 (U12 and under), drawn as three steps with its word instead of a band. */
  stage?: number | null
  /** TRAK-889: a pill beside the label, e.g. the squad average's "Lowest": a Mist watch pill (Imad, 22 Dec; it was a
   *  solid yellow chip). It overhangs its line (-my-1), so its bar lines up with the bar beside it. */
  tag?: string
}

export function CategoryBar({ label, score, steps, move = 0, stage, tag }: CategoryBarProps) {
  if (stage !== undefined) return <StageSteps label={label} stage={stage} tag={tag} />
  const config = score == null ? null : BANDS.find(b => b.word.toLowerCase() === scoreToBand(score))!
  if (steps) return <BandSteps label={label} band={config} move={move} />

  return (
    <div className="space-y-1">
      <div className="flex justify-between items-center min-h-4">
        {/* The design standard's caption role (14 px medium ink-3): the 9 px tracked capitals were below readable size. */}
        <span className="inline-flex items-center gap-2 text-caption font-medium text-ink-3">
          {label}{tag && <StatusPill tone="watch" size="sm" className="-my-1">{tag}</StatusPill>}
        </span>
        {/* TRAK-557: the word in Trak's ink; the bar carries the colour. */}
        {/* TRAK-814: in the language showing (a Greek screen said "Τεχνική Good"). */}
        {config && <span className="text-caption text-ink">
          {bandWord(config.word)}
        </span>}
      </div>
      <div className="h-1.5 rounded-full bg-raised overflow-hidden">
        {config && score != null && <div
          className="h-full rounded-full"
          style={{ width: `${(score / 10) * 100}%`, backgroundColor: scoreColor(score) }}
        />}
      </div>
    </div>
  )
}

/** TRAK-814: Exploring fills one step of three, Consistent all three, in the stage's colour. A screen reader hears
 *  "Technical: Emerging". */
function StageSteps({ label, stage, tag }: { label: string; stage: number | null; tag?: string }) {
  const { t } = useTranslation()
  const set = stage != null && isStage(stage)
  const word = set ? t(STAGES[stage].word) : null
  const colour = set ? stageColours(stage).color : null
  return (
    <div role="img" aria-label={[tag ? `${label}, ${tag}` : label, word].filter(Boolean).join(': ')} className="space-y-1.5">
      <div aria-hidden="true" className="flex justify-between items-center min-h-4 gap-3">
        <span className="inline-flex items-center gap-2 text-caption font-medium text-ink-3">{label}{tag && <StatusPill tone="watch" size="sm" className="-my-1">{tag}</StatusPill>}</span>
        {word && <span className="text-caption text-ink">{word}</span>}
      </div>
      <div aria-hidden="true" className="grid grid-cols-3 gap-1">
        {Array.from({ length: STAGE_COUNT }, (_, i) => set && i <= stage
          ? <div key={i} data-filled="" className="h-1.5 rounded-full" style={{ backgroundColor: colour! }} />
          : <div key={i} className="h-1.5 rounded-full bg-line" />)}
      </div>
    </div>
  )
}

/** Difficult fills one step, Exceptional all five, in the player look's own band colour (always, since TRAK-856). A
 *  screen reader hears "Work rate: Good, up", not the boxes. Only the player frame draws it, so coach and parent band
 *  colours are untouched. */
function BandSteps({ label, band, move }: { label: string; band: (typeof BANDS)[number] | null; move: -1 | 0 | 1 }) {
  const { t } = useTranslation()
  const filled = band ? BANDS.length - BANDS.indexOf(band) : 0
  const colour = band && PINE_BANDS[band.word as keyof typeof PINE_BANDS].color
  const moved = move === 1 ? t('coachSquad:up') : move === -1 ? t('coachSquad:down') : null
  const Arrow = move === 1 ? ArrowUp : ArrowDown
  return (
    <div role="img" aria-label={band ? [`${label}: ${bandWord(band.word)}`, moved].filter(Boolean).join(', ') : label} className="space-y-1.5">
      <div aria-hidden="true" className="flex justify-between items-center min-h-4 gap-3">
        <span className="text-caption font-medium text-ink-3">{label}</span>
        {band && <span className="inline-flex items-center gap-1 text-caption text-ink">
          {moved && <Arrow size={14} strokeWidth={2.2} />}{bandWord(band.word)}
        </span>}
      </div>
      <div aria-hidden="true" className="grid grid-cols-5 gap-1">
        {BANDS.map((_, i) => i < filled
          ? <div key={i} data-filled="" className="h-1.5 rounded-full" style={{ backgroundColor: colour! }} />
          : <div key={i} className="h-1.5 rounded-full bg-line" />)}
      </div>
    </div>
  )
}
