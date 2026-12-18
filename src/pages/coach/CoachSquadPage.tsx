import { useLayoutEffect, useRef } from 'react'
import { useNavigate, useLocation, useMatch, useSearchParams } from 'react-router-dom'
import { Users } from 'lucide-react'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { GlassSegmented } from '@/components/arc/glass-segmented/glass-segmented'
import { NavBar, WIDE_COLUMN } from '@/components/trak'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { SquadLoadError } from '@/components/coach/squad/SquadLoadError'
import { PlayersTab } from '@/components/coach/squad/PlayersTab'
import { AttributesTab } from '@/components/coach/squad/AttributesTab'
import { AvailabilityTab } from '@/components/coach/squad/AvailabilityTab'
import { FormationsTab } from '@/components/coach/squad/formations/FormationsTab'
import { useFeatureState } from '@/components/trak/parked'
import { PlayerOutline } from '@/components/coach/squad/PlayerProfile'
import { ReportOutline } from '@/components/coach/squad/PlayerReport'
import { Bone } from '@/components/coach/Outline'
import { SquadOutline } from '@/components/coach/squad/SquadGrid'
import { FormationsOutline } from '@/components/coach/squad/formations/FormationsTab'
import { useTranslation } from '@/lib/i18n'
import { PageTop } from '@/components/coach/PageTop'
import { squadSubtitle } from '@/lib/squad/subtitle'
import { SquadBadge } from '@/components/coach/pitch-ready'

/* TRAK-250: Squad is a full-width coach workspace with views of the same
   roster. The view lives in the URL (?tab=), so a view can be linked and a
   reload keeps it. Every view reads from one shared roster (useSquadRoster).
   TRAK-263 (Imad, 22 Oct): Players replaces Snapshot and comes first; the views
   sit on Arc's glass segmented control. TRAK-283 (Imad, 27 Oct): Games left
   Squad for everyone; matches have their own Games tab, with no statistics.
   TRAK-351 (Tarek, 3 Nov): a player opens as their own full page at /coach/squad/player/:id, with no list beside it
   and a Back button. The page stays mounted behind it, so Back (or the browser's) finds the list as it was left.
   TRAK-357 (spec TRAK-348): where the season plan is on, Formations takes Attributes' place. TRAK-359: and Availability
   goes, as Matches marks who isn't attending. Elsewhere Squad stays as it is. */
type TabId = 'players' | 'formations' | 'attributes' | 'availability'
/* TRAK-407: each label is a word key, read in the language showing. */
const TABS = [
  { id: 'players', label: 'coachSquad:tabPlayers' },
  { id: 'attributes', label: 'coachSquad:tabAttributes' },
  { id: 'availability', label: 'coachSquad:tabAvailability' },
] as const satisfies readonly { id: TabId; label: string }[]
const SEASON_PLAN_TABS = [
  { id: 'players', label: 'coachSquad:tabPlayers' },
  { id: 'formations', label: 'coachSquad:tabFormations' },
] as const satisfies readonly { id: TabId; label: string }[]

export default function CoachSquadPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const seasonPlan = useFeatureState('season_plan')
  const tabs = seasonPlan.on ? SEASON_PLAN_TABS : TABS
  // TRAK-884: Formations is a season plan view; asked for before the switch answers, it stays asked for.
  const active: TabId = tabs.find(tab => tab.id === params.get('tab'))?.id ?? (!seasonPlan.known && params.get('tab') === 'formations' ? 'formations' : 'players')
  // TRAK-305: All or one squad, as picked at the top of the frame.
  const roster = useSquadRoster()
  // Design standard step 3: the header names the squad in view and its size ("U16 · 15 players"); not with All squads.
  const inView = roster.squad ?? (roster.squads.length === 1 ? roster.squads[0] : null)
  const subtitle = squadSubtitle(inView, roster.players.filter(p => p.age_group?.trim() === inView).length)
  const choose = (id: string) => setParams({ tab: id }, { replace: true })
  // TRAK-527: a player's report is a page of its own under theirs; TRAK-528: a sent one, by its evaluation, under that.
  const sentOf = useMatch('/coach/squad/player/:id/report/:sent')?.params
  const reportOf = useMatch('/coach/squad/player/:id/report')?.params.id ?? sentOf?.id ?? null
  const openId = useMatch('/coach/squad/player/:id')?.params.id ?? reportOf
  // Where the list was scrolled when a player opened. Their page starts at its top; Back puts the list back there.
  const listScroll = useRef(0)
  const wasOpen = useRef(openId)
  useLayoutEffect(() => {
    if (openId) window.scrollTo({ top: 0 })
    else if (wasOpen.current) window.scrollTo({ top: listScroll.current })
    wasOpen.current = openId
  }, [openId, reportOf, sentOf?.sent])
  const openPlayer = (id: string) => {
    listScroll.current = window.scrollY
    navigate(`/coach/squad/player/${id}`)
  }
  // Back (a laptop's, TRAK-428) to wherever the coach came from (the list, Home, Feedback); a page opened from its address
  // goes to the squad.
  const back = () => (location.key !== 'default' ? navigate(-1) : navigate('/coach/squad', { replace: true }))

  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className={WIDE_COLUMN}>
        {/* TRAK-351: a player's page has the screen to itself. Not `hidden`: the header's flex would show it anyway. */}
        {/* TRAK-376 (Imad, 5 Nov): on a phone the avatar opens the side menu, where the squad picker is. TRAK-422: PageTop. */}
        {/* Dimos, 25 Nov: the squad and its size in the season plan's badge (pitch-ready look), not as grey text. */}
        {openId == null && <PageTop title={t('nav:squad')} pill={roster.players.length && subtitle ? <SquadBadge>{subtitle}</SquadBadge> : undefined}>
          {/* On a phone the views take the full width, under the title; on a coach's tablet or laptop they sit in the header. */}
          <div className="arc w-full tablet:w-[440px]">
            {/* TRAK-884: the views wait for the season plan's switch, so one set never shows and then changes. */}
            {seasonPlan.known ? <GlassSegmented label={t('coachSquad:squadView')} value={active} onValueChange={choose} fullWidth
              options={tabs.map(tab => ({ value: tab.id, label: t(tab.label) }))} /> : <Bone className="h-11 w-full rounded-full" />}
          </div>
        </PageTop>}

        <section aria-label={t([...TABS, ...SEASON_PLAN_TABS].find(tab => tab.id === active)!.label)} className="pb-8">
          {/* TRAK-368: a player's page stays up when only the assessments failed, and says so there. */}
          {(openId != null && active === 'players' ? roster.rosterError : roster.error) ? <SquadLoadError onRetry={roster.retry} />
            : roster.isPending ? (openId == null ? (active === 'formations' ? <FormationsOutline label={t('coachSchedule:loadingSquad')} /> : <SquadOutline label={t('coachSchedule:loadingSquad')} />)
              // A player's page or report: the way back where it will be, then the page's outline.
              : <div className="grid gap-4 laptop:pt-4"><div className="flex h-11 items-center"><Bone className="h-5 w-20" /></div>{reportOf != null
                ? <ReportOutline label={t('coachSchedule:loadingSquad')} /> : <PlayerOutline label={t('coachSchedule:loadingSquad')} />}</div>)
            : roster.players.length === 0 ? <PreparingSquad />
            : active === 'players' ? <PlayersTab roster={roster} openId={openId} report={reportOf != null} sent={sentOf?.sent ?? null} onOpen={openPlayer}
                onReport={id => navigate(`/coach/squad/player/${id}/report`)}
                onSentReport={(id, evaluationId) => navigate(`/coach/squad/player/${id}/report/${evaluationId}`)} onBack={back} />
            : active === 'formations' ? <FormationsTab roster={roster} />
            : active === 'attributes' ? <AttributesTab roster={roster} />
            : <AvailabilityTab roster={roster} />}
        </section>
      </div>
      <NavBar role="coach" activeTab={location.pathname} onNavigate={navigate} />
    </div>
  )
}

function PreparingSquad() {
  const { t } = useTranslation()
  return (
    // TRAK-432: the same Arc empty state as Matches and Training.
    <div className="arc pt-10 px-6">
      <EmptyState icon={<Users size={24} strokeWidth={1.5} />} title={t('coachSquad:preparingTitle')} description={t('coachSquad:preparingBody')} />
    </div>
  )
}
