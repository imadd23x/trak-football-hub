import { useLocation, useNavigate } from 'react-router-dom'
import { FileText } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { IconButton } from '@/components/trak/standard'
import { fullReportPath, storyPath } from '@/lib/player-report'
import type { ChapterKey } from '@/lib/report-chapters'
import { useTranslation } from '@/lib/i18n'

/** TRAK-1085: opens the Full report from the story's `from` chapter. The story's own address takes the chapter first,
 *  so Back, the page's or the browser's, comes back to it. */
export function useOpenFullReport(id: string, from: ChapterKey) {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => {
    navigate(storyPath(id, from), { replace: true, state })
    navigate(fullReportPath(id, from))
  }
}

/** TRAK-1098 (Tarek, 31 Dec): Full report on every chapter. TRAK-1110: in the reader's masthead, on the last chapter
 *  too (its old Finish, Full report beside See my card, is gone); on a phone an `icon` beside ×, so the masthead fits
 *  320 px. Back comes back to `from`. */
export function FullReportButton({ id, from, icon = false }: { id: string; from: ChapterKey; icon?: boolean }) {
  const { t } = useTranslation()
  const full = useOpenFullReport(id, from)
  return icon ? <IconButton onClick={full} label={t('common:fullReport')} className="text-ink"><FileText size={20} aria-hidden="true" /></IconButton>
    : <Button variant="secondary" size="sm" onClick={full}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
}
