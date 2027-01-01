import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronDown, Lock } from 'lucide-react'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { RowButton } from '@/components/trak/standard'
import { reportMonth, reportPeriod, type FamilyReport } from '@/lib/player-report'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { useSeenMarks } from '@/lib/seen-marks'
import { cn } from '@/lib/utils'
import { ChapterSticker } from './ReportArt'

/* TRAK-1077 (Player reports 4/12): the report period, at every width. Its menu lists the player's sent reports, those
   waiting for the self-reflection among them, newest first: the month and the report day, so two in one month read
   apart, with the list's New or Updated (a locked one says so instead). Choosing one opens it at its own address in
   place of this one, so Back still leaves for the list in one step; a locked one opens on its gate.
   TRAK-1110 (Report look 3/11): the masthead's report menu ("December report ▾"), shown with a single report too. It
   opens My reports, the mockup's: each report with its sticker (the newest the ball, earlier ones the ticket), its
   name and period, and a tick on the one open. */

export function ReportPeriods({ current, reports, list, tagOf }: {
  current: string; reports: FamilyReport[]; list: string; tagOf: (r: FamilyReport) => 'new' | 'updated' | null
}) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [open, setOpen] = useState(false)
  const shown = reports.find(r => r.evaluation_id === current)
  if (!shown) return null
  const name = (r: FamilyReport) => t('coachSquad:sentReportName', { month: reportMonth(r.report.report_day) })
  // Two in one month read apart by their day.
  const label = (r: FamilyReport) => reports.some(x => x !== r && name(x) === name(r))
    ? `${name(r)} · ${format(parseISO(r.report.report_day), 'EEE d MMM', { locale: dateLocale() })}` : name(r)
  return <BottomSheet className="arc report-palette" overScreen open={open} onOpenChange={setOpen} title={t('common:myReports')} closeLabel={t('coachSchedule:close')}
    trigger={<RowButton className="ml-1.5 flex min-h-11 min-w-0 items-center gap-1 border-l border-line pl-2.5 text-caption font-semibold text-ink laptop:ml-5 laptop:gap-2 laptop:pl-4 laptop:text-heading">
      {/* A long Greek month takes two lines on a small phone rather than being cut. */}
      <span className="min-w-0 break-words text-left leading-tight">{label(shown)}</span><ChevronDown size={16} aria-hidden="true" className="flex-none" />
    </RowButton>}>
    <ul className="m-0 grid list-none gap-1 p-0 pb-2">
      {reports.map((r, n) => {
        const on = r.evaluation_id === current, tag = tagOf(r)
        return <li key={r.evaluation_id}>
          <RowButton aria-current={on || undefined} onClick={() => {
            setOpen(false)
            if (!on) navigate(`${list}/${encodeURIComponent(r.evaluation_id)}`, { replace: true, state })
          }} className={cn('flex w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-left', on && 'bg-report-mint/40')}>
            <ChapterSticker chapter={n === 0 ? 'overview' : 'matchdays'} className="w-10" />
            <span className="grid min-w-0 flex-1">
              <span className="break-words text-body font-semibold text-ink">{label(r)}</span>
              <span className="text-caption text-ink-2">{reportPeriod(r.report.period_from, r.report.report_day)}</span>
              {(r.locked || tag) && <span className="flex items-center gap-1 text-caption text-ink-3">
                {r.locked && <Lock size={14} aria-hidden="true" />}{r.locked ? t('reflection:firstReflection') : tag && t(`common:${tag}`)}
              </span>}
            </span>
            {on ? <Check size={20} aria-hidden="true" data-current="" className="flex-none" />
              : <ArrowRight size={19} aria-hidden="true" className="flex-none text-ink-3" />}
          </RowButton>
        </li>
      })}
    </ul>
  </BottomSheet>
}
