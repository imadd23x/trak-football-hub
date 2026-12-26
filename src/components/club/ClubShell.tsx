import type { ReactNode } from 'react'
import { ClubNavBar } from './ClubNavBar'
import { Avatar } from '@/components/arc/avatar/avatar'
import { PageTitle } from '@/components/coach/PageTop'
import { useTranslation } from '@/lib/i18n'

export function ClubShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen" style={{ background: 'rgb(var(--t-ground))', fontFamily: 'var(--t-font)' }}>
      <div className="mx-auto max-w-[430px] px-5 pb-28 pt-6">{children}</div>
      <ClubNavBar />
    </div>
  )
}

// TRAK-981: the academy's section headings are the shared piece, as on every role.
export { SectionLabel } from '@/components/trak/standard/SectionLabel'

export function ClubCard({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={className}
      style={{
        background: 'rgb(var(--t-surface))',
        border: '1px solid rgb(var(--t-line))',
        borderRadius: 16,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

/** TRAK-982: a tab page's header, as on every role: the academy's mark, then its name. `coaches` null: not known. */
export function ClubHeader({ club, coaches = 0 }: { club?: string; coaches?: number | null }) {
  const { t } = useTranslation()
  const name = club || t('parked:academy')
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3">
        <span className="arc flex" aria-hidden="true"><Avatar name={name} size="md" /></span>
        <PageTitle>{name}</PageTitle>
      </div>
      <div className="mt-3 flex gap-2">
        <Pill label={t('parked:pilotActive')} accent />
        <Pill label={coaches === null ? t('parked:coachesUnknown') : t('parked:coachesCount', { count: coaches })} />
      </div>
    </div>
  )
}

export function Pill({ label, accent = false }: { label: string; accent?: boolean }) {
  return (
    <span
      className="inline-flex items-center px-3 py-1 rounded-full text-note"
      style={
        accent
          ? { color: 'rgb(var(--t-brand))', background: 'rgb(var(--t-brand) / 0.12)', border: '1px solid rgb(var(--t-brand) / 0.25)' }
          : { color: 'rgb(var(--t-ink-3))', background: 'rgb(var(--t-raised))', border: '1px solid rgb(var(--t-line))' }
      }
    >
      {label}
    </span>
  )
}
