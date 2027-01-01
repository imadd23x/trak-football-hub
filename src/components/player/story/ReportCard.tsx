import type { ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileText, IdCard } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { ShirtCard } from '@/components/player/ShirtCard'
import { CARD, StatusPill } from '@/components/trak/standard'
import { overallOf, reportPeriod, reportSummary, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { useReportFocus } from '@/lib/report-focus'
import { useMySeason } from '@/lib/my-season'
import { usePlayerShirt } from '@/lib/player-shirt'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1083 (Player reports 10/12, index TRAK-1073): See my card, on the story's last chapter, opens this report's card
   over the story: its period, Latest report or Earlier report (an earlier one is not the player's level now), the
   jersey, the level this report gave and the focus selected in Up next, if any. No season counts: they are today's, not
   the period's. From it the report in full, or the regular My card (/player/card, today's). Close (×, Escape) goes
   back to the same chapter, focus on See my card. Reads nothing new until opened. */

function CardBody({ one, onFullReport }: { one: FamilyReport; onFullReport: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { focus } = useReportFocus(user?.id, one)
  // The regular My card's report: the newest the player can open.
  const latest = useFamilyReports(user?.id, true).data?.[0]?.evaluation_id === one.evaluation_id
  const academy = useFamilyAcademy('player')?.name
  const position = useMySeason().data?.position
  const shirt = usePlayerShirt(user?.id).data?.shirt
  const now = reportSummary(one.report).now
  return <div className="grid gap-4 pb-2">
    <StatusPill tone="fact" size="sm">{t(latest ? 'common:latestReport' : 'common:earlierReport')}</StatusPill>
    <ShirtCard name={one.report.player_name} academy={academy} squad={one.report.squad} shirt={shirt} position={position}
      level={(now && overallOf(now)) ?? undefined} />
    {focus && <div className={`grid gap-1 ${CARD}`}>
      <span className="text-caption text-ink-3">{t('common:myNextFocus')}</span>
      <span className="break-words text-body font-medium text-ink">{shownObjective(focus.title)}</span>
    </div>}
    <div className="grid gap-2">
      <Button className="w-full" onClick={onFullReport}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
      <Button variant="secondary" className="w-full" onClick={() => navigate('/player/card')}><IdCard size={16} aria-hidden="true" />{t('common:myCurrentCard')}</Button>
    </div>
  </div>
}

/** `trigger`: See my card. Radix gives focus back to it on close. `onFullReport`: the story's way to the Full report. */
export function ReportCard({ one, trigger, onFullReport }: { one: FamilyReport; trigger: ReactElement; onFullReport: () => void }) {
  const { t } = useTranslation()
  return <BottomSheet className="arc report-palette" trigger={trigger} overScreen detents={[0.92]} title={t('common:myCard')}
    description={reportPeriod(one.report.period_from, one.report.report_day)} closeLabel={t('coachSchedule:close')}>
    <CardBody one={one} onFullReport={onFullReport} />
  </BottomSheet>
}
