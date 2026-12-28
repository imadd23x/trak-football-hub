/** TRAK-1043: a guardian's sent reports. Their lists read each report's day and bands; opening one asks the server for it. */
type Sent = Record<string, unknown> // evaluation_id, sent_at, report, note

/** What `report_for_family` answers for the lists. */
export const reportCards = (rows: Sent[]) => rows.map(({ evaluation_id, sent_at, report }) => {
  const { squad_player_id, report_day, assessments, before_season } = report as Record<string, unknown>
  return { evaluation_id, sent_at, squad_player_id, report_day, assessments, before_season }
})

/** What `open_family_report` answers for the report day it was asked for. */
export const openedReport = (rows: Sent[], body: { p_evaluation_id?: string } | null) =>
  rows.filter(row => row.evaluation_id === body?.p_evaluation_id)
