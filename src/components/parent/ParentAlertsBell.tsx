import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertsBell } from '@/components/trak/AlertsBell'
import { ParentAssessmentBands, ParentLoadError, ParentLoading } from '@/components/parent/ParentFamily'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useParentDevelopment, useParentEvents } from '@/hooks/useParentData'
import { firstName, parentAlerts } from '@/lib/parent-data'
import { newsAlert, useFamilyNews } from '@/lib/games/news'
import { changesSinceSeen, noteEventSnapshots, noteFirstSeen, readFirstSeen } from '@/lib/player-events'
import { trackEvent } from '@/lib/telemetry'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { reportAlert, useFamilyReports } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'
import { useSeenMarks } from '@/lib/seen-marks'
import { useFamilyFeature, useFeature } from '@/components/trak/parked'
import { useAwardName } from '@/lib/player-awards'
import { fromCoach } from '@/lib/tasks'

/* TRAK-74 (decision 25 Sep): the parent's alerts are a bell on Home instead of
   a tab. It counts the selected child's matches, assessments and events
   (TRAK-134) recorded or changed since the bell last closed on this device,
   and lists them: a match or event opens its page, an assessment shows its
   bands (never the coach's message, TRAK-63). Awards stay out while they're
   parked (TRAK-31). TRAK-163: the panel is Arc's notification center.
   TRAK-748 (Awards 5/5): a new award rings it where the academy's awards switch and the player frame are on; it opens
   Home's Recognition. */

export function ParentAlertsBell() {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const navigate = useNavigate()
  // Live run, 19 Oct (Tarek): the event page's Back returns where the bell was opened (Home).
  const { pathname } = useLocation()
  const { parentId, selectedChild } = useParentChildren()
  const development = useParentDevelopment()
  const events = useParentEvents()
  // TRAK-436: the child's game plans and the coach's reviews. They replace "Match logged": a match is now the coach's review.
  const news = useFamilyNews(selectedChild?.id, false)
  // TRAK-530: in the new look, the child's latest report in place of the assessments (no family screen opens one).
  const look = useFamilyLook()
  const reports = useFamilyReports(look ? selectedChild?.id : undefined, false)
  const { t } = useTranslation()
  const awardsOn = useFamilyFeature('awards')
  const frameOn = useFeature('player_frame')
  const awardName = useAwardName()
  const firstSeenKey = parentId ? `trak:parent-alerts-events:${parentId}` : null
  useEffect(() => {
    if (!firstSeenKey || !parentId || !events.data) return
    noteFirstSeen(firstSeenKey, events.data)
    // TRAK-134: the version shown, so a later change can say what moved.
    noteEventSnapshots(parentId, events.data)
  }, [firstSeenKey, parentId, events.data])
  if (!parentId || !selectedChild || !firstSeenKey) return null

  const failed = development.isError || events.isError || news.isError
  const loading = development.isPending || events.isPending || news.isPending
  // Read before this render's events are recorded as first seen.
  const latest = reports.data?.[0]
  const alerts = failed || loading ? [] : [...parentAlerts([], development.data,
    { awards: awardsOn && frameOn, assessments: !look, events: events.data ?? [], eventsFirstSeen: readFirstSeen(firstSeenKey),
      eventChanges: event => changesSinceSeen(parentId, event) }),
  ...news.all.map(item => ({ ...newsAlert(item, 'parent', firstName(selectedChild)), kind: 'news' as const })),
  ...(latest ? [{ ...reportAlert(latest, parentId, selectedChild.id, 'parent'), kind: 'report' as const }] : [])]
    .sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))

  return (
    <AlertsBell storageKey={`trak:parent-alerts-seen:${parentId}:${selectedChild.id}`}
      notice={failed ? <ParentLoadError message={t('family:alertsFailed')}
        onRetry={() => { void development.refetch(); void events.refetch(); void news.refetch() }} />
        : loading ? <ParentLoading /> : undefined}
      onOpen={() => { if (alerts.length) void trackEvent('alert_opened', { count: alerts.length }) }}
      alerts={alerts.map(alert => {
        if (alert.kind === 'report') {
          const { path, month, kind: _kind, ...rest } = alert
          return { ...rest, description: t('coachSquad:sentReportName', { month }), action: { label: t('common:openReport'), onSelect: () => navigate(path) } }
        }
        if (alert.kind === 'award') {
          // "New award: Player of the Week", then who gave it and why, as the player's bell.
          const award = development.data?.awards.find(item => item.id === alert.targetId)
          const coach = award?.coach_user_id ? development.data?.coachNames[award.coach_user_id] : undefined
          return { ...alert, title: t('common:newAward', { award: awardName(award?.award_type ?? '') }),
            description: [fromCoach(coach), award?.awarded_for?.trim()].filter(Boolean).join(' · '),
            action: { label: t('common:seeTheAward'), onSelect: () => navigate('/parent/home#recognition') } }
        }
        if (alert.kind === 'news') {
          const { path, action, bellLabel, kind: _kind, ...rest } = alert
          return { ...rest, tone: 'success' as const, action: { label: bellLabel ?? action, name: bellLabel && action, onSelect: () => navigate(path, { state: { from: pathname } }) } }
        }
        const assessment = alert.kind === 'assessment'
          ? development.data?.assessments.find(item => item.id === alert.targetId) : undefined
        return {
          ...alert,
          tone: alert.cancelled ? 'warning' as const : undefined,
          details: assessment && <section aria-label="Assessment bands"><ParentAssessmentBands assessment={assessment} /></section>,
          action: alert.kind === 'match' || alert.kind === 'event' ? {
            label: t(alert.kind === 'event' ? 'family:openEvent' : 'family:openMatch'),
            onSelect: () => navigate(`/parent/${alert.kind}/${alert.targetId}`, { state: { from: pathname } }),
          } : undefined,
        }
      })} />
  )
}
