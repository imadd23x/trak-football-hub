import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/integrations/supabase/client'
import { LoadError } from '@/components/trak'
import { formatParentDate } from '@/lib/parent-data'
import { useTranslation } from '@/lib/i18n'
import { TextButton } from '@/components/trak/standard'
import { BoneRows, Outline, useStillReading } from '@/components/trak/Outline'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-76 (J6): the trainings a child was recorded at, from
   family_training_history(): date, focus labels and their own attendance.
   Nothing else about a session reaches a family (Kostas, TRAK-6, 25 Sep).
   The parent screen (TRAK-77) uses it with the selected child's id and its
   own wording for a child who is waiting for approval. */

type Row = { session_id: string; session_date: string; focus: string[] | null; attendance: string }
type State =
  | { kind: 'loading' }
  | { kind: 'ready'; rows: Row[] }
  | { kind: 'failed' }
  | { kind: 'awaiting_consent' }

const ATTENDANCE = { present: 'coachSchedule:present', late: 'family:thLate', absent: 'coachSchedule:absent' } as const
/** TRAK-855: the four latest, then Show all, as Previous matches (a season's trainings were 28 cards). */
const SHOWN = 4

export function TrainingHistory({
  playerUserId, reloadOn, assessmentHref, assessedSessions,
  waitingText,
}: {
  playerUserId: string; reloadOn?: unknown; waitingText?: string; assessmentHref?: (sessionId: string) => string
  /** TRAK-439: with assessmentHref, only the sessions this returns get a link. A row with none is plain text, as the player's
   *  is, and so is every row while it loads or if it fails: never a link to an empty page. */
  assessedSessions?: (sessionIds: string[], signal: AbortSignal) => Promise<Set<string>>
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<State>({ kind: 'loading' })
  useStillReading(state.kind === 'loading')
  const [assessed, setAssessed] = useState<Set<string>>(new Set())
  const [retrying, setRetrying] = useState(false)
  const [all, setAll] = useState(false)
  const heading = useId()
  // Only the newest request may write: a slow earlier one must not replace it.
  const latest = useRef(0)

  const load = async () => {
    const request = ++latest.current
    const { data, error } = await supabase.rpc('family_training_history' as any, { p_player_user_id: playerUserId })
    if (request !== latest.current) return
    setRetrying(false)
    if (error) {
      // Waiting for a parent's approval is not a failure, and not "no training".
      setState(error.message === 'consent_required' ? { kind: 'awaiting_consent' } : { kind: 'failed' })
      return
    }
    const rows = (data as Row[] | null) ?? []
    setState({ kind: 'ready', rows })
    setAssessed(new Set())
    if (assessmentHref && assessedSessions && rows.length) {
      try {
        const found = await assessedSessions(rows.map(row => row.session_id), new AbortController().signal)
        if (request === latest.current) setAssessed(found)
      } catch { /* the rows stay plain text; the assessment is still on Home and All assessments */ }
    }
  }

  // A new account starts from loading; a same-account refresh re-reads in the
  // background and replaces what is shown with its own result.
  useEffect(() => { setState({ kind: 'loading' }) }, [playerUserId])
  useEffect(() => { void load() }, [playerUserId, reloadOn])

  return (
    // TRAK-855: a sentence-case heading over one panel with thin lines, as Previous matches (it was 10 px capitals over a card a row).
    <section aria-labelledby={heading} className="mt-6">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id={heading} className={SECTION_LABEL}>{t('family:thTraining')}</h2>
        {!all && state.kind === 'ready' && state.rows.length > SHOWN && <TextButton onClick={() => setAll(true)}
          className="text-caption">
          {t('coachTraining:showAll', { count: state.rows.length })}</TextButton>}
      </div>
      {state.kind === 'loading' && <Outline label={t('family:thLoading')}><BoneRows rows={3} room="px-5 py-3" /></Outline>}
      {state.kind === 'failed' && (
        <LoadError what={t('family:thWhat')} retrying={retrying} onRetry={() => { setRetrying(true); void load() }} />
      )}
      {state.kind === 'awaiting_consent' && (
        <p className="text-meta text-ink-2">{waitingText ?? t('consent:ownTrainingWaiting')}</p>
      )}
      {state.kind === 'ready' && state.rows.length === 0 && (
        <p className="text-meta text-ink-2">{t('family:thNone')}</p>
      )}
      {state.kind === 'ready' && state.rows.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
          {(all ? state.rows : state.rows.slice(0, SHOWN)).map(row => (
            <li key={row.session_id}>
              {assessmentHref && (!assessedSessions || assessed.has(row.session_id)) ? <Link to={assessmentHref(row.session_id)} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl-inset px-5 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <TrainingRow row={row} />
              </Link> : <div className="flex items-center justify-between gap-3 px-5 py-3"><TrainingRow row={row} /></div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function TrainingRow({ row }: { row: Row }) {
  const { t } = useTranslation()
  const attendance = ATTENDANCE[row.attendance as keyof typeof ATTENDANCE]
  return <>
    <span className="grid min-w-0 gap-0.5">
      <span className="text-body font-medium text-ink">{row.focus?.length ? row.focus.join(', ') : t('family:thTraining')}</span>
      <span className="text-caption text-ink-3">{formatParentDate(row.session_date)}</span>
    </span>
    <span className="shrink-0 text-caption text-ink-2">{attendance ? t(attendance) : row.attendance}</span>
  </>
}
