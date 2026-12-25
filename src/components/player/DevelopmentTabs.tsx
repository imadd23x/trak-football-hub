import { useNavigate } from 'react-router-dom'
import { SectionTabs } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'

/* TRAK-700 (Player frame 7/14): Development's two sub-tabs, Reports and Objectives (development.js's subtabs()), each
   at its own address. The coach's Squad views are the same tabs (TRAK-983).
   TRAK-775 (Stats and Development 2/6, index TRAK-773): "what do I do next?" comes first: Objectives, then Reports.
   TRAK-776: Play It Right, the player's own practice, sits between them. TRAK-856: always, as the look has no switch. */
export function DevelopmentTabs({ active }: { active: 'reports' | 'objectives' | 'play-it-right' }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <SectionTabs label={t('nav:development')} value={active} className="tablet:w-[440px]"
    onValueChange={tab => navigate(`/player/development/${tab}`, { replace: true })}
    options={[
      { value: 'objectives', label: t('common:objectives') },
      { value: 'play-it-right', label: t('playItRight:tab') },
      { value: 'reports', label: t('common:reports') },
    ]} />
}
