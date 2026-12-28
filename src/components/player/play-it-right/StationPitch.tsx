import { Check } from 'lucide-react'
import { PITCH_SHAPE } from '@/components/player/PlayerOutlines'
import { RowButton } from '@/components/trak/standard'
import { STATION_PITCH } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'
import type { AreaId } from '@/lib/library/curriculum'
import type { STATIONS } from '@/lib/library/play-it-right-stations'
import { cn } from '@/lib/utils'
import { PixelArt } from './PixelArt'

/* TRAK-1018 (Play It Right, new look 8/15, index TRAK-1011): an area's stations on a pitch, as in the mockup. The pitch
   and the props are Tarek's drawings (pitch-art/, from the mockup's stations.js, in STATION_PITCH's colours). A station
   is a button with its prop, its name and how far the player is; a finished one has a tick on its name, the one with this
   week's next topic the small mascot (still with reduced motion: pixel-art.ts), and the chosen one a chalk ring. */

const ART = import.meta.glob<string>('./pitch-art/*.svg', { eager: true, import: 'default', query: '?url' })
const art = (name: string) => ART[`./pitch-art/${name}.svg`]

type Station = (typeof STATIONS)[AreaId][number]
/** A station on the pitch: `done` of its `of` topics that count (a safety topic never does). */
export interface PitchStation { station: Station; done: number; of: number }

export function StationPitch({ label, stations, chosen, now, panel, onChoose }: {
  /** The list's name, e.g. "Technical stations". */
  label: string
  stations: PitchStation[]
  chosen: string
  /** The station with this week's next topic, which has the mascot. */
  now?: string
  /** The id of what shows the chosen station's topics. */
  panel: string
  onChoose: (id: string) => void
}) {
  const { t } = useTranslation()
  return <div style={STATION_PITCH} className={cn('relative overflow-hidden bg-[color:var(--pitch-grass)]', PITCH_SHAPE)}>
    <img src={art('grass')} alt="" className="absolute inset-0 size-full" />
    <ol aria-label={label} className="absolute inset-0 m-0 list-none p-0">{stations.map(({ station, done, of }) => {
      const name = t(`playItRight:station.${station.id}`)
      const all = of > 0 && done === of
      return <li key={station.id}>
        <RowButton label={of ? t('playItRight:stationDone', { name, n: done, total: of }) : name} aria-pressed={station.id === chosen}
          aria-controls={panel} onClick={() => onChoose(station.id)} style={{ left: `${station.at[0]}%`, top: `${station.at[1]}%` }}
          className={cn('absolute grid w-[33%] min-w-min -translate-x-1/2 -translate-y-1/2 justify-items-center rounded-xl border-2 px-1 py-1.5 focus-visible:ring-[color:var(--pitch-chalk)] active:scale-[.96]',
            station.id === chosen ? 'border-[color:var(--pitch-chalk)] bg-[color:var(--pitch-chosen)]' : 'border-transparent')}>
          {station.id === now && <span aria-hidden="true" className="pointer-events-none absolute right-full top-3.5 -mr-3 w-[46px]">
            <PixelArt move="mini" label="" className="h-[78px]" />
          </span>}
          <img src={art(station.art)} alt="" className="h-[62px] w-[74px] [filter:drop-shadow(0_3px_0_var(--pitch-shadow))] laptop:h-[76px] laptop:w-[92px]" />
          <span className={cn('mt-1 inline-flex items-center gap-1 text-balance rounded-sm px-2 py-1 text-center text-note font-semibold leading-tight laptop:text-caption',
            all ? 'bg-[color:var(--pitch-chalk)] [color:var(--pitch-boot)]' : station.id === now ? 'bg-you text-on-you' : 'bg-[color:var(--pitch-boot)] [color:var(--pitch-chalk)]')}>
            {all && <Check size={13} strokeWidth={3} aria-hidden="true" className="flex-none" />}{name}
          </span>
          {of > 0 && <span className="mt-0.5 text-note font-semibold [color:var(--pitch-chalk)] [text-shadow:0_1px_2px_var(--pitch-dark)] laptop:text-meta">
            {t('playItRight:ofTotal', { n: done, total: of })}
          </span>}
        </RowButton>
      </li>
    })}</ol>
  </div>
}
