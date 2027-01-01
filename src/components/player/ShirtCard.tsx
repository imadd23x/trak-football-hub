import { BANDS } from '@/lib/types'
import { bandOfScore } from '@/lib/player-report'
import { bandWord } from '@/lib/band-words'
import { lineWord } from '@/lib/position-words'
import { surnameOf } from '@/components/player/Jersey'
import { useFit } from '@/components/player/use-fit'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export { surnameOf }

/* TRAK-727 (player look 4/15): My card as the back of the player's shirt, orange ("you") with dark text: the academy and
   squad, the surname and shirt number in kit lettering, the position and level, this season's matches, goals and
   assists. No face, no photo. My card and a report's own card (TRAK-1083) show it.
   TRAK-1106 (Tarek, 1 Jan): back to the kit-lettered surname and number; the jersey picture TRAK-1082 put here stays
   on the report cover only. */

type ShirtCardProps = {
  name: string
  academy?: string
  squad?: string | null
  shirt?: number | null
  position?: string | null
  /** The latest report's overall score; none before the first report. */
  level?: number
  /** This season's; TRAK-1083: none on a report's own card (ReportCard), whose period they aren't. */
  counts?: { matches: number; goals: number; assists: number }
}

export function ShirtCard({ name, academy, squad, shirt, position, level, counts }: ShirtCardProps) {
  const { t } = useTranslation()
  const surname = surnameOf(name).toUpperCase()
  // With no number, the surname takes its space.
  const surnameRef = useFit<HTMLParagraphElement>(shirt == null ? 96 : 56, surname)
  const shirtRef = useFit<HTMLParagraphElement>(200, String(shirt ?? ''))
  const band = level == null ? null : bandOfScore(level)
  const filled = band ? BANDS.length - BANDS.indexOf(band) : 0
  return <section aria-label={t('nav:myCard')} className="grid grid-cols-[minmax(0,1fr)] rounded-2xl bg-you p-5 text-on-you laptop:p-6">
    {/* TRAK-987 (Imad, 23 Dec): every line on the centre line; the club and the age group share one, no comma. */}
    {(academy || squad) && <p className="m-0 flex justify-center gap-1.5 text-caption font-semibold">
      {academy && <span className="min-w-0 truncate">{academy}</span>}{squad && <span className="shrink-0">{squad}</span>}
    </p>}
    <p ref={surnameRef} className="m-0 mt-4 whitespace-nowrap text-center font-kit leading-none">{surname}</p>
    {shirt != null && <p ref={shirtRef} data-shirt={shirt} className="m-0 whitespace-nowrap text-center font-kit leading-[0.85]">{shirt}</p>}
    {(position || band) && <div className="mt-4 grid justify-items-center gap-1 text-center text-body font-semibold">
      {position && <span>{lineWord(position)}</span>}
      {band && <span role="img" aria-label={`${t('common:level')}: ${bandWord(band.word)}`} className="inline-flex items-center gap-2">
        <span aria-hidden="true">{bandWord(band.word)}</span>
        <span aria-hidden="true" className="flex gap-1">
          {BANDS.map((_, i) => <span key={i} {...(i < filled && { 'data-filled': '' })} className={cn('h-1.5 w-4 rounded-full', i < filled ? 'bg-on-you' : 'bg-on-you/25')} />)}
        </span>
      </span>}
    </div>}
    {counts && <dl className="m-0 mt-4 grid grid-cols-3 border-t border-on-you/20 pt-4 text-center">
      {([['nav:matches', counts.matches], ['common:goals', counts.goals], ['common:assists', counts.assists]] as const).map(([word, n]) =>
        <div key={word} className="flex flex-col-reverse gap-1">
          <dt className="text-caption font-medium">{t(word)}</dt>
          <dd className="m-0 font-kit kit-card leading-none">{n}</dd>
        </div>)}
    </dl>}
  </section>
}
