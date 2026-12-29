import { X } from 'lucide-react'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { IconButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { reportPeriod } from '@/lib/player-report'
import { sampleReport } from './sample'

/** How many steps the story has: progress, objectives, the coach's message, homework, the next objectives. */
const STEPS = 5

/** The first step of a report's story (ReportStory), which fills a phone's screen: Your progress, with the rating bands
 *  and the season so far. */
export function ReportScene() {
  const { t } = useTranslation()
  const report = sampleReport()
  return <div className="grid gap-4 px-4 pb-6 pt-3">
    <div className="flex items-center gap-3">
      <div className="grid flex-1 grid-flow-col gap-1">{Array.from({ length: STEPS }, (_, i) => <span key={i} className={`h-1 rounded-full ${i ? 'bg-line' : 'bg-ink'}`} />)}</div>
      <IconButton label={t('coachSchedule:close')} className="-mr-2 text-ink"><X size={22} aria-hidden="true" /></IconButton>
    </div>
    <p className="m-0 text-title font-medium leading-tight text-ink">{t('common:yourProgress')}</p>
    <p className="m-0 text-caption text-ink-3">{reportPeriod(report.period_from, report.report_day)}</p>
    <ReportBands report={report} overall={false} pine phone />
  </div>
}
