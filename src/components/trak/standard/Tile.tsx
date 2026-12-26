import type { ReactNode } from 'react'
import { CARD } from './SectionCard'

/** Design standard (TRAK-986): a tile, a kit-lettered figure over its label, both on the centre line. It goes in a <dl>. */
export function Tile({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className={`${CARD} flex flex-col-reverse items-center justify-end gap-2 text-center`}>
    <dt className="text-caption text-ink-3">{label}</dt>
    <dd data-figure="" className="m-0 font-kit kit-card leading-none text-ink">{children}</dd>
  </div>
}
