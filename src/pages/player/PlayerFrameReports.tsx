import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { Arriving } from '@/components/trak/Outline'
import { ReportsOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { useSideMenuScreen, useUprightTablet } from '@/lib/side-menu-screen'
import { useMedia } from '@/hooks/use-media'
import { openedAt } from '@/lib/games/news'
import { reportMonth, useFamilyReports, useLockedReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'
import { reportChapters } from '@/lib/report-chapters'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { ReportRowsLook } from '@/components/player/ReportsLook'
import { ReportStory, StoryScreen } from '@/components/player/ReportStory'
import { WideStory } from '@/components/player/story/WideStory'
import { ReportPeriods } from '@/components/player/story/ReportPeriods'
import { ReportMark } from '@/components/player/story/ReportArt'
import { ReportGate, ReportWaitingCard } from '@/components/player/SelfReflectionCard'

/* TRAK-700 (Player frame 7/14, index TRAK-690; Imad, 2 Dec): Development › Reports in the player frame, from
   development.js (subtabs, assessmentsPage, assessmentModal, bandLadder). Development opens here, with the Reports |
   Objectives sub-tabs. The player's sent reports (the set Profile's list shows today), newest first: month, date and
   overall band, New until this device has shown it and Updated when the coach sent it again after; the overall band at
   each report on the ladder; the band key. A report opens over the list at /player/development/reports/<id> (TRAK-696):
   its overall band and the change from the report before, the six bands, the coach's message, its objectives with their
   answers, and a link to Objectives. Structure only (R1); bands as CategoryBar, never pills. Switch off: Home, and
   /player/report/<id> stays today's page. TRAK-732: the look's list (ReportsLook).
   TRAK-764: a phone's report opens as a story over the whole screen (StoryScreen), not in the sheet.
   TRAK-775: Reports is the list alone: Your level and This season moved to Stats (TRAK-774).
   TRAK-1077 (Player reports 4/12): a tablet and a laptop tell the story wide (WideStory) in the centred pop-up, the
   laptop's wide card; Focus mode fills the screen with it. Every width has the report period menu. The chapter is this
   page's, kept for its report, so turning a tablet or leaving focus mode keeps it, and focus follows the story to its
   new layer; another report opens on Overview. A report counts as opened once when shown, not again on each change.
   TRAK-1085 (Player reports 12/12): an address may name the chapter to open on (?chapter=, storyPath): the one the Full
   report was opened from, for its Back, or the one its Explore opens. A chapter this report doesn't have opens Overview.
   TRAK-1110 (Report look 3/11): a tablet's and a laptop's report opens as its own page, the report mockup's reader,
   not the pop-up over the list; Focus mode widens the same page. */

const LIST = '/player/development/reports'
/** New until this device has shown it; Updated when the coach sent it again after it was shown (a report keeps one
 *  sending time, so another device that never showed it says New). */
function tagOf(readerId: string, r: FamilyReport): 'new' | 'updated' | null {
  const opened = openedAt(readerId, readerId, 'report', r.evaluation_id)
  return opened === undefined ? 'new' : opened < Date.parse(r.sent_at) ? 'updated' : null
}

/** Closes a report the way the sheet's own close does: Back when it opened from the list, else the list in its place. */
function useCloseReport() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => (state as { overList?: boolean } | null)?.overList ? navigate(-1) : navigate(LIST, { replace: true })
}

/** TRAK-1077: two columns in focus mode once the screen is a tablet's or wider. */
const TWO_COLUMNS = '(min-width: 768px) and (min-height: 500px)'
type Layout = 'phone' | 'page' | 'focus'

/** A turned tablet draws the story anew (the phone's or the wide one): focus goes after it, to Focus mode (or Exit
 *  focus mode), else the story itself. */
function useFocusFollows(layout: Layout) {
  const was = useRef(layout)
  useEffect(() => {
    if (was.current === layout) return
    was.current = layout
    const frame = requestAnimationFrame(() => (document.querySelector<HTMLElement>('[data-focus-toggle]')
      ?? document.querySelector<HTMLElement>('[data-story-focus]'))?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [layout])
}

export default function PlayerFrameReports() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const laptop = useSideMenuScreen()
  const upright = useUprightTablet()
  const twoColumns = useMedia(TWO_COLUMNS)
  const { id } = useParams()
  const reports = useFamilyReports(user?.id, true)
  const shown = id ? reports.data?.find(r => r.evaluation_id === id) : undefined
  // TRAK-733: opening it marks it read, as TRAK-700's does; here, so a new layer doesn't count it again.
  useReportShown(shown, user?.id ?? '', user?.id ?? '', 'player')
  const [focusMode, setFocus] = useState(false)
  // Back from focus mode leaves the report: the next one opens out of focus mode.
  if (!id && focusMode) setFocus(false)
  const layout: Layout = !(laptop || upright) ? 'phone' : focusMode ? 'focus' : 'page'
  useFocusFollows(layout)
  // The chapter belongs to its report: another report opens on Overview, without a step on the last one's chapter,
  // or on the chapter its address names. Until the reader moves, that follows the chapters as they become known.
  const [params] = useSearchParams()
  const idp = useFamilyFeatureState('idp')
  const named = params.get('chapter')
  const start = shown && named ? Math.max(0, reportChapters(shown, idp).findIndex(c => c.key === named)) : 0
  const [place, setPlace] = useState<{ id?: string; at: number }>({ at: 0 })
  const at = place.id === id ? place.at : start
  const setAt = (next: SetStateAction<number>) => setPlace(p => {
    const now = p.id === id ? p.at : start
    return { id, at: typeof next === 'function' ? next(now) : next }
  })
  // TRAK-820: a report waiting for the self-reflection shows locked, above the list and when opened.
  const locked = useLockedReports(user?.id).data ?? []
  const gated = id && !shown ? locked.find(r => r.evaluation_id === id) : undefined
  const waiting = locked.map(one => <ReportWaitingCard key={one.evaluation_id} one={one} />)
  const close = useCloseReport()
  if (!user) return null

  return <MobileShell width="page">
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-775: the reports alone, in one column (TRAK-752); the level is on Stats (TRAK-774). */}
      <DevelopmentTabs active="reports" />
      <Arriving outline={<ReportsOutline />}><div className="grid gap-6 laptop:gap-8">
        {waiting}
        <Section label={t('common:reports')} read={reports} what={t('common:yourReports')} empty={t('common:noReportYet')}>
          {data => <ReportRowsLook reports={data} list={LIST} tagOf={r => tagOf(user.id, r)} />}
        </Section>
      </div></Arriving>
    </div>
    {(() => {
      const one = shown ?? gated
      const title = one ? t('coachSquad:sentReportName', { month: reportMonth(one.report.report_day) }) : t('common:reports')
      // TRAK-1077: every sent report, the ones waiting for the self-reflection too, newest first.
      const all = [...(reports.data ?? []), ...locked]
        .sort((a, b) => b.report.report_day.localeCompare(a.report.report_day) || b.sent_at.localeCompare(a.sent_at))
      const periods = id && <ReportPeriods current={id} reports={all} list={LIST} tagOf={r => tagOf(user.id, r)} />
      const body = shown ? layout === 'phone'
        ? <ReportStory key={shown.evaluation_id} one={shown} onClose={close} at={at} setAt={setAt} periods={periods} />
        : <WideStory key={shown.evaluation_id} one={shown} at={at} setAt={setAt} columns={layout === 'focus' ? twoColumns : laptop}
          focus={layout === 'focus'} onFocus={() => setFocus(!focusMode)} onClose={close} periods={periods} />
        : gated ? <div className="grid content-start gap-6"><div className="flex items-center gap-1"><ReportMark label={t('nav:trak')} />{periods}</div><ReportGate one={gated} /></div>
        : reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
          : reports.data === undefined ? <Skeleton loading lines={4} label={t('common:loadingReport')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>
      // TRAK-764: a phone's story fills the screen; TRAK-1110: a tablet's and a laptop's too, as the report's own page
      // (the mockup's width, the window's in focus mode). Until it's read (or if it can't be), the same screen says so.
      // Escape in focus mode leaves focus mode, not the report; the masthead's × leaves the report.
      return <StoryScreen open={!!id} title={title} onClose={layout === 'focus' ? () => setFocus(false) : close} withClose={!shown}>
        {layout === 'phone' ? body : <div className={`mx-auto grid content-start ${layout === 'focus' ? 'w-[97%] max-w-[1750px]' : 'w-[min(94%,1320px)]'}`}>{body}</div>}
      </StoryScreen>
    })()}
  </MobileShell>
}
