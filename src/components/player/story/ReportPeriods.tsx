import { format, parseISO } from 'date-fns'
import { useLocation, useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { reportMonth, type FamilyReport } from '@/lib/player-report'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { useSeenMarks } from '@/lib/seen-marks'

/* TRAK-1077 (Player reports 4/12): the report period, at every width. Its menu lists the player's sent reports, those
   waiting for the self-reflection among them, newest first: the month and the report day, so two in one month read
   apart, with the list's New or Updated (a locked one says so instead). Choosing one opens it at its own address in
   place of this one, so Back still leaves for the list in one step; a locked one opens on its gate. Hidden with a
   single report. */

export function ReportPeriods({ current, reports, list, tagOf }: {
  current: string; reports: FamilyReport[]; list: string; tagOf: (r: FamilyReport) => 'new' | 'updated' | null
}) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { state } = useLocation()
  const shown = reports.find(r => r.evaluation_id === current)
  if (!shown || reports.length < 2) return null
  const name = (r: FamilyReport) => t('coachSquad:sentReportName', { month: reportMonth(r.report.report_day) })
  const dated = (r: FamilyReport) => `${name(r)} · ${format(parseISO(r.report.report_day), 'EEE d MMM', { locale: dateLocale() })}`
  const twin = reports.some(r => r !== shown && name(r) === name(shown))
  // TRAK-1090: a flex box keeps the button its label's width; in the locked report's grid it stretched across the card.
  return <div className="flex"><DropdownMenu label={twin ? dated(shown) : name(shown)} items={reports.map(r => {
    const tag = tagOf(r)
    return {
      label: dated(r), current: r.evaluation_id === current,
      icon: r.locked ? <Lock size={16} aria-hidden="true" /> : undefined,
      hint: r.locked ? t('reflection:firstReflection') : tag ? t(`common:${tag}`) : undefined,
      onSelect: () => { if (r.evaluation_id !== current) navigate(`${list}/${encodeURIComponent(r.evaluation_id)}`, { replace: true, state }) },
    }
  })} /></div>
}
