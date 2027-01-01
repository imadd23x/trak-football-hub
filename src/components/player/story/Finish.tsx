import { useLocation, useNavigate } from 'react-router-dom'
import { FileText, IdCard } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { IconButton } from '@/components/trak/standard'
import { ReportCard } from '@/components/player/story/ReportCard'
import { fullReportPath, storyPath, type FamilyReport } from '@/lib/player-report'
import type { ChapterKey } from '@/lib/report-chapters'
import { useTranslation } from '@/lib/i18n'

/** TRAK-1085: opens the Full report from the story's `from` chapter. The story's own address takes the chapter first,
 *  so Back, the page's or the browser's, comes back to it. */
function useOpenFullReport(id: string, from: ChapterKey) {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => {
    navigate(storyPath(id, from), { replace: true, state })
    navigate(fullReportPath(id, from))
  }
}

/** TRAK-1098 (Tarek, 31 Dec): Full report on every chapter but the last (whose Finish leads with it): beside the report
 *  period menu on a tablet or laptop; on a phone an `icon` beside ×, so the story's header keeps its height. Back comes
 *  back to `from`. */
export function FullReportButton({ id, from, icon = false }: { id: string; from: ChapterKey; icon?: boolean }) {
  const { t } = useTranslation()
  const full = useOpenFullReport(id, from)
  return icon ? <IconButton onClick={full} label={t('common:fullReport')} className="text-ink"><FileText size={20} aria-hidden="true" /></IconButton>
    : <Button variant="secondary" size="sm" onClick={full}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
}

/** TRAK-764, moved out of ReportStory.tsx by TRAK-1077: Full report (the main button) and See my card, on the story's
 *  last chapter (`from`). One under the other on a phone, side by side beside a wide chapter. TRAK-1083: See my card
 *  opens this report's card over the story (ReportCard), which leads on to the regular My card. */
export function Finish({ one, from, side = false }: { one: FamilyReport; from: ChapterKey; side?: boolean }) {
  const { t } = useTranslation()
  const full = useOpenFullReport(one.evaluation_id, from)
  return <div className={side ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
    <Button className="w-full" onClick={full}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
    <ReportCard one={one} onFullReport={full} trigger={<Button variant="secondary" className="w-full"><IdCard size={16} aria-hidden="true" />{t('common:seeMyCard')}</Button>} />
  </div>
}
