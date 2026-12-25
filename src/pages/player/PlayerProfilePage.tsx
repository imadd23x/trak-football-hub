import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useEffect, useState } from 'react'
import { rosterSquad, type RosterRow } from '@/lib/roster-squad'
import { useNavigate, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, NavBar, MetadataLabel } from '@/components/trak'
import { IconPassport, IconHowItWorks } from '@/components/icons/TrakIcons'
import { ChevronRight, Settings as SettingsIcon } from 'lucide-react'
import { bandWord } from '@/lib/band-words'
import { bandForScore, scoreColor } from '@/lib/rating-engine'
import { ParentInviteCard } from '@/components/player/ParentInviteCard'
import { PlayerConnections } from '@/components/player/PlayerConnections'
import { useMySeason } from '@/lib/my-season'
import { loadConnections } from '@/components/player/PlayerConnections'
import { ReportsList } from '@/components/player/LatestEvaluation'
import { UnframedProfileOutline } from '@/components/player/UnframedOutlines'
import { Arriving } from '@/components/trak/Outline'
import { useCalendarLinkStatus } from '@/components/trak/AddToCalendar'
import { useFamilyAcademy, useFamilyLook } from '@/components/trak/FamilyFrame'
import { FamilyPageTitle } from '@/components/trak/FamilyPageTitle'
import { FamilyRows, familyCard, familyColumns, familyH2, familyStack } from '@/components/trak/FamilyPage'
import { Avatar } from '@/components/arc/avatar/avatar'
import { languageOf, useLanguage, useTranslation } from '@/lib/i18n'
import { RowButton } from '@/components/trak/standard'

export default function PlayerProfilePage() {
  useTranslation()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [details, setDetails] = useState<any>(null)
  // TRAK-437: the position is the one the coach set, nothing if none; never the sign-up value in player_details.
  const position = useMySeason().data?.position
  const [assessments, setAssessments] = useState<any[]>([])
  // TRAK-674: the squads the coach put the player in, for the age group shown (not the sign-up copy).
  const [rosterRows, setRosterRows] = useState<RosterRow[] | null>(null)
  // TRAK-990: what was signed up with, read or not there.
  const [detailsRead, setDetailsRead] = useState(false)
  const ageGroup = rosterSquad(rosterRows, details?.age_group)
  const assessment = assessments[0] ?? null

  useEffect(() => {
    if (!user) return
    supabase.from('player_details').select('*').eq('user_id', user.id).maybeSingle().then(({ data }) => { setDetails(data); setDetailsRead(true) })
    // Coach assessments, newest first — via squad_players, since
    // coach_assessments.squad_player_id is a row ID, not a user ID.
    supabase.from('squad_players').select('id, age_group, status').eq('linked_player_id', user.id)
      .then(async ({ data: squadRows }) => {
        setRosterRows(squadRows ?? [])
        if (!squadRows?.length) return
        const ids = squadRows.map((r: any) => r.id)
        const { data } = await supabase.from('coach_assessments')
          .select('id, created_at, work_rate, tactical, attitude, technical, physical, coachability')
          .in('squad_player_id', ids)
          .order('created_at', { ascending: false })
          .limit(10)
        setAssessments(data ?? [])
      })
  }, [user])

  // TRAK-441 slice 6, behind family_look: the coach's look. The old blocks' functions are kept (see ProfileLook).
  const look = useFamilyLook()
  if (look) return <ProfileLook position={position} ageGroup={ageGroup} waiting={!detailsRead || !rosterRows} />

  const initials = profile?.full_name
    ? profile.full_name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
    : '?'

  const assessmentCategories = assessment ? [
    { name: 'Work Rate', score: assessment.work_rate },
    { name: 'Tactical', score: assessment.tactical },
    { name: 'Attitude', score: assessment.attitude },
    { name: 'Technical', score: assessment.technical },
    { name: 'Physical', score: assessment.physical },
    { name: 'Coachability', score: assessment.coachability },
  ] : []

  return (
    <MobileShell>
      <div className="flex items-center justify-between pt-3 pb-2 border-b border-line">
        <span className="text-body font-medium text-ink" style={{ fontFamily: 'var(--t-font)' }}>Profile</span>
      </div>

      <div className="pt-3.5 pb-4 space-y-4">
        {/* Avatar + Identity */}
        <div className="text-center mb-6">
          <div className="w-[72px] h-[72px] rounded-2xl overflow-hidden bg-raised border border-brand/[0.18] mx-auto mb-3 flex items-center justify-center">
            <span className="text-card font-semibold text-primary" aria-hidden="true">
              {(profile?.full_name || '?').charAt(0).toUpperCase()}
            </span>
          </div>
          <p className="text-card font-semibold text-ink tracking-tight" style={{ fontFamily: 'var(--t-font)', letterSpacing: '-0.02em' }}>
            {profile?.full_name}
          </p>
          <div className="flex justify-center gap-1.5 mt-2 flex-wrap">
            {position && (
              <span className="h-5 px-2.5 rounded-full bg-raised border border-line text-note font-medium tracking-[0.06em] uppercase text-ink-3 inline-flex items-center"
                style={{ fontFamily: 'var(--t-font-mono)' }}>{position}</span>
            )}
            {details?.current_club && (
              <span className="h-5 px-2.5 rounded-full bg-raised border border-line text-note font-medium tracking-[0.06em] uppercase text-ink-3 inline-flex items-center"
                style={{ fontFamily: 'var(--t-font-mono)' }}>{details.current_club} {ageGroup}</span>
            )}
            {details?.shirt_number && (
              <span className="h-5 px-2.5 rounded-full bg-raised border border-line text-note font-medium tracking-[0.06em] uppercase text-ink-3 inline-flex items-center"
                style={{ fontFamily: 'var(--t-font-mono)' }}>#{details.shirt_number}</span>
            )}
          </div>
        </div>

        {/* TRAK-435 (Imad, 12 Nov): no rating trend; a match gets the coach's words, not a rating. */}
        {/* Coach Assessments: the six metrics in their band colours, on a light card (TRAK-229). */}
        {assessmentCategories.length > 0 && (
          <div className="rounded-2xl p-5 laptop:p-6 border border-line bg-surface">
            <MetadataLabel text="COACH ASSESSMENTS" />
            <div className="mt-3 space-y-2">
              {assessmentCategories.map(cat => {
                const bandInfo = bandForScore(cat.score)
                const pct = (cat.score / 10) * 100
                return (
                  <div key={cat.name} className="flex items-center gap-2.5">
                    <span className="text-note text-ink w-[110px] flex-shrink-0">{cat.name}</span>
                    <div className="flex-1 h-[5px] rounded-full bg-raised overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: scoreColor(cat.score) }} />
                    </div>
                    <span className="text-note font-semibold w-[68px] text-right flex-shrink-0 text-ink">
                      {bandWord(bandInfo.word)}
                    </span>
                  </div>
                )
              })}
            </div>
              {assessments.length > 0 && (
                <ul className="mt-3 pt-3 border-t border-line space-y-1" aria-label="Assessment history">
                  {assessments.map(a => {
                    const band = bandForScore((a.work_rate + a.tactical + a.attitude + a.technical + a.physical + a.coachability) / 6)
                    return (
                      <li key={a.id}>
                        <RowButton onClick={() => navigate(`/player/feedback/${a.id}`)}
                          className="w-full flex items-center justify-between py-2 text-left">
                          <span className="text-note text-ink-2">
                            {new Date(a.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          <span className="flex items-center gap-2 text-note font-semibold" style={{ color: band.text }}>
                            {bandWord(band.word)}<ChevronRight size={14} className="text-ink-3" />
                          </span>
                        </RowButton>
                      </li>
                    )
                  })}
                </ul>
              )}
          </div>
        )}

        {/* My Passport */}
        <RowButton
          onClick={() => navigate('/player/passport')}
          className="w-full flex items-center justify-between rounded-2xl p-5 laptop:p-6 border border-line bg-surface text-left hover:bg-surface"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgb(var(--t-brand) / 0.08)', border: '1px solid rgb(var(--t-brand) / 0.2)' }}>
              <IconPassport size={16} color="rgb(var(--t-brand))" />
            </div>
            <div>
              <MetadataLabel text="MY PASSPORT" />
              <p className="text-note text-ink-2 mt-1" style={{ fontFamily: 'var(--t-font)' }}>
                Coming soon
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>

        {/* Connections, moved here from Settings (TRAK-71) */}
        <PlayerConnections />

        {/* Parent access */}
        <ParentInviteCard />

        {/* How TRAK works link */}
        <RowButton
          onClick={() => navigate('/how-it-works')}
          className="w-full flex items-center justify-between rounded-2xl p-5 laptop:p-6 border border-line bg-surface text-left hover:bg-surface"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgb(var(--t-brand) / 0.08)', border: '1px solid rgb(var(--t-brand) / 0.18)' }}>
              <IconHowItWorks size={16} color="rgb(var(--t-brand))" />
            </div>
            <div>
              <MetadataLabel text="HOW TRAK WORKS" />
              <p className="text-note text-ink-2 mt-1" style={{ fontFamily: 'var(--t-font)' }}>
                Performance bands & rating engine
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>

        {/* Settings entry */}
        <RowButton
          onClick={() => navigate('/settings')}
          className="w-full flex items-center justify-between rounded-2xl p-5 laptop:p-6 border border-line bg-surface text-left hover:bg-surface"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-raised flex items-center justify-center">
              <SettingsIcon size={16} className="text-ink-2" />
            </div>
            <div>
              <MetadataLabel text="SETTINGS" />
              <p className="text-note text-ink-2 mt-1" style={{ fontFamily: 'var(--t-font)' }}>
                Account, notifications, privacy
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>


      </div>
      <NavBar role="player" activeTab={location.pathname} onNavigate={navigate} />
    </MobileShell>
  )
}

type Assessment = { id: string; created_at: string; work_rate: number; tactical: number; attitude: number; technical: number; physical: number; coachability: number }

/**
 * TRAK-441 slice 6 (mockup, 12 Nov): who he is, My card (the latest evaluation's bars, its date, and the earlier ones
 * to open) and Account. Kept from today's page: every assessment opens (My card), Connections (the coach beside the
 * academy, the parent as a row), How Trak works and Settings. Left out: the parked Passport ("Coming soon"), and the
 * parent invitations card, which Home shows whenever there is one to share or resend.
 */
function ProfileLook({ position, ageGroup, waiting }: { position?: string | null; ageGroup?: string | null; waiting: boolean }) {
  const { t, language } = useLanguage()
  const { user, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const academy = useFamilyAcademy('player')
  const calendar = useCalendarLinkStatus()
  const links = useQuery({
    queryKey: ['player-connections', user?.id],
    queryFn: ({ signal }) => loadConnections(user!.id, signal),
    enabled: !!user,
  })
  const name = profile?.full_name || ''
  const coaches = links.data?.coaches.filter(Boolean) ?? []
  const parents = links.data?.parents ?? []
  const who = [position, ageGroup].filter(Boolean).join(', ')
  const where = [academy?.name, coaches.length ? t('common:coachNamed', { name: coaches.join(', ') }) : null].filter(Boolean).join(', ')
  return (
    <MobileShell width="wide">
      <div className="pt-3 pb-28 laptop:pt-6">
        <FamilyPageTitle title={t('nav:profile')} />
        <Arriving waiting={waiting} outline={<UnframedProfileOutline />}><div className={`arc ${familyColumns}`}>
          <div className={familyStack}>
            <section className={`${familyCard} flex items-center gap-4`}>
              <Avatar name={name || '?'} size="xl" />
              <div className="grid min-w-0 gap-0.5">
                <p className="truncate text-card font-medium tracking-[-0.01em] text-ink">{name}</p>
                {who && <p className="text-body text-ink-2">{who}</p>}
                {where && <p className="text-caption text-ink-3">{where}</p>}
              </div>
            </section>
            {/* TRAK-530: his reports, each opening its report, where My card listed his evaluations. */}
            {user && <ReportsList childId={user.id} as="player" title={t('coachSquad:sentReports')} />}
          </div>
          <section aria-label={t('settings:account')} className="grid gap-2">
            <h2 className={familyH2}>{t('settings:account')}</h2>
            <FamilyRows rows={[
              { label: t('common:calendar'), to: '/settings#calendar',
                value: calendar.data ? <StatusPill tone="done" size="sm">{t('common:inYourCalendar')}</StatusPill> : undefined },
              { label: t('settings:language'), to: '/settings#language', value: languageOf(language).name },
              // A parent whose name RLS hides is still linked: "Linked" then (live, 16 Nov: the row was empty), never "Not connected".
              ...(links.isSuccess ? [{ label: t('common:yourParent'), value: parents.length ? parents.filter(Boolean).join(', ') || t('common:linked') : t('common:notConnected') }] : []),
              { label: t('nav:howTrakWorks'), to: '/how-it-works' },
              { label: t('nav:settings'), to: '/settings' },
              { label: t('settings:signOut'), onClick: () => {
                if (user) void signOut(user.id).then(({ error }) => { if (error) toast.error(t('settings:signOutError')) })
              } },
            ]} />
          </section>
        </div></Arriving>
      </div>
      <NavBar role="player" activeTab={location.pathname} onNavigate={navigate} />
    </MobileShell>
  )
}
