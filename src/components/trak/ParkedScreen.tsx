import type { ReactNode } from 'react'
import { useTranslation } from '@/lib/i18n'
import { ParkedContext, useFeatureState, type Feature } from './parked'

// TRAK-85: the pill and the wrapper for a parked route (see ./parked).
export function ComingSoonPill() {
  const { t } = useTranslation()
  return (
    <span className="inline-flex h-6 items-center rounded-full border border-primary/40 bg-ground/90 px-2.5 text-[11px] font-medium text-ink shadow-sm backdrop-blur"
      style={{ fontFamily: 'var(--t-font-mono)' }}>
      {t('parked:comingSoon')}
    </span>
  )
}

// `unless`: the screen shows plainly once that feature is switched on for the
// caller's academy (TRAK-124). Same tree either way, so the screen isn't
// remounted when the answer arrives.
export function ParkedScreen({ children, unless }: { children: ReactNode; unless?: Feature }) {
  const feature = useFeatureState(unless)
  const parked = !feature.on
  const { t } = useTranslation()
  return (
    <ParkedContext.Provider value={parked}>
      {/* TRAK-884: a screen whose switch hasn't answered yet is loading, not coming soon, so the pill waits for it. */}
      {parked && (!unless || feature.known) && (
        <div role="note" aria-label={t('parked:comingSoonNote')}
          className="pointer-events-none fixed inset-x-0 top-2 z-50 mx-auto flex max-w-[430px] justify-end px-4">
          <ComingSoonPill />
        </div>
      )}
      {children}
    </ParkedContext.Provider>
  )
}
