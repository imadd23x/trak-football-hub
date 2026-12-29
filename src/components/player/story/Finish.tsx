import { useNavigate } from 'react-router-dom'
import { FileText, IdCard } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { fullReportPath, type FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'

/** TRAK-764, moved out of ReportStory.tsx by TRAK-1077: Full report (the main button) and See my card, on the story's
 *  last chapter. One under the other on a phone, side by side beside a wide chapter. */
export function Finish({ one, side = false }: { one: FamilyReport; side?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <div className={side ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
    <Button className="w-full" onClick={() => navigate(fullReportPath(one.evaluation_id))}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
    <Button variant="secondary" className="w-full" onClick={() => navigate('/player/card')}><IdCard size={16} aria-hidden="true" />{t('common:seeMyCard')}</Button>
  </div>
}
