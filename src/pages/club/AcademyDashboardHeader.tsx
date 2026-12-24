import { ClubHeader, Pill } from '@/components/club/ClubShell'
import { useTranslation } from '@/lib/i18n'

/** A failed or pending count is unknown, not an empty academy. */
export function AcademyDashboardHeader({ club, coaches }: { club: string; coaches: number | null }) {
  const { t } = useTranslation()
  if (coaches !== null) return <ClubHeader club={club} coaches={coaches} />
  return (
    <div className="mb-6">
      <h1 className="text-title" style={{ fontFamily: 'var(--t-font)', fontWeight: 400, color: 'rgb(var(--t-ink))' }}>
        {club || t('parked:academy')}
      </h1>
      <div className="mt-3 flex gap-2">
        <Pill label={t('parked:pilotActive')} accent />
        <Pill label={t('parked:coachesUnknown')} />
      </div>
    </div>
  )
}
