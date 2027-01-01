import { useNavigate } from 'react-router-dom'
import { SectionTabs } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'

/* TRAK-700 (Player frame 7/14): Development's two sub-tabs, Reports and Objectives (development.js's subtabs()), each
   at its own address. The coach's Squad views are the same tabs (TRAK-983).
   TRAK-1065 (Kostas, 29 Dec): Play It Right, the player's own practice, comes first, then Objectives and Reports. */
export function DevelopmentTabs({ active }: { active: 'reports' | 'objectives' | 'play-it-right' }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <SectionTabs label={t('nav:development')} value={active} className="laptop:w-[440px]"
    onValueChange={tab => navigate(`/player/development/${tab}`, { replace: true })}
    options={[
      { value: 'play-it-right', label: t('playItRight:tab') },
      { value: 'objectives', label: t('common:objectives') },
      { value: 'reports', label: t('common:reports') },
    ]} />
}
