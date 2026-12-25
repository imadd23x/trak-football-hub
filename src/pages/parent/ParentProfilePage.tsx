import { Link, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Settings as SettingsIcon } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { ParentFamilyContent } from '@/components/parent/ParentFamily'
import { ParentConsentWithdrawal } from '@/components/parent/ParentConsentWithdrawal'
import { RosterConsentWithdrawals } from '@/components/parent/ApprovedAwaitingSignup'
import { ParentConnections } from '@/components/parent/ParentConnections'
import { ParentChildCredentials } from '@/components/parent/ParentChildCredentials'
import { MobileShell, NavBar, MetadataLabel } from '@/components/trak'
import { IconHowItWorks } from '@/components/icons/TrakIcons'
import { Avatar } from '@/components/arc/avatar/avatar'
import { SettingsRow, SettingsRows } from '@/components/arc/blocks/settings-page/settings-page'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { PersonCard, SettingsList, openedItem } from '@/components/trak/SettingsList'
import { useFamilyAcademy, useFamilyLook, useFrameTrail } from '@/components/trak/FamilyFrame'
import { FamilyPageTitle } from '@/components/trak/FamilyPageTitle'
import { FamilyPage, familyH2 } from '@/components/trak/FamilyPage'
import { useSettingsItems } from '@/pages/Settings'
import { Arriving } from '@/components/trak/Outline'
import { SettingsOutline } from '@/components/trak/FamilyOutlines'
import { ChildOutline, ParentProfileOutline } from '@/components/parent/ParentOutlines'
import { hasOwnConsent } from '@/lib/parent-consent-withdrawal'
import { useMySeason } from '@/lib/my-season'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useTranslation } from '@/lib/i18n'
import { firstName, type ParentChild } from '@/lib/parent-data'
import { ReportsList } from '@/components/player/LatestEvaluation'
import { RowButton } from '@/components/trak/standard'

export default function ParentProfilePage() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { children, loading } = useParentChildren()
  // TRAK-441 slice 6, behind family_look: the coach's look, keeping every function (see ProfileLook).
  const look = useFamilyLook()
  if (look) return <ProfileLook />

  return (
    <MobileShell>
      <div className="flex items-center justify-between pt-3 pb-2 border-b border-line">
        <span className="text-body font-medium text-ink" style={{ fontFamily: 'var(--t-font)' }}>Profile</span>
      </div>

      <div className="pt-3.5 pb-4 space-y-4">
        {/* Avatar + Identity */}
        <div className="text-center mb-6">
          {/* TRAK-182 (live run 3): Arc's round avatar, as on the coach's screens. */}
          <div className="flex justify-center mb-3">
            <Avatar name={profile?.full_name || 'Parent'} size="xl" className="arc" aria-hidden />
          </div>
          <p className="text-card font-semibold text-ink tracking-tight" style={{ fontFamily: 'var(--t-font)', letterSpacing: '-0.02em' }}>
            {profile?.full_name || 'Parent'}
          </p>
          {/* TRAK-73: the account, and how many children it follows. */}
          <p className="text-caption text-muted-foreground mt-1">
            {loading || children.length === 0 ? 'Parent account'
              : `Parent account with ${children.length} ${children.length === 1 ? 'child' : 'children'} linked`}
          </p>
        </div>

        {/* TRAK-181: no "Following" picker here; each child has its own consent line,
            and Connections lists them. Home's header still switches the child. */}
        <ParentFamilyContent>
          <ParentConsentWithdrawal />
          <ParentConnections />
        </ParentFamilyContent>

        {/* TRAK-98: withdrawal for an approved child who has no account yet, outside
            the family list, which only holds signed-up children. */}
        <RosterConsentWithdrawals />

        {/* Also available for a created login whose first run is unfinished. */}
        <ParentChildCredentials key={user?.id ?? 'signed-out'} />

        {/* TRAK-194 (Kostas, 16 Oct): no Account block here; Settings shows the name and email, editable. */}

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
                Account settings
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>
      </div>
      <NavBar role="parent" activeTab={location.pathname} onNavigate={navigate} />
    </MobileShell>
  )
}

/** One child, opening that child's page: the squad and the position the coach set (the season plan's read), and
 *  "Consent given" while this guardian's own approval is active. On a phone the status sits under the name, so a long
 *  name keeps its line; on a laptop it sits at the end of the row, and under the name only where the two don't fit. */
function ChildRow({ parentId, child }: { parentId: string; child: ParentChild }) {
  const { t } = useTranslation()
  const plan = useMySeason(child.id).data
  const consent = useQuery({
    queryKey: ['own-consent', parentId, child.id],
    queryFn: ({ signal }) => hasOwnConsent(parentId, child.id, signal),
  })
  const line = [plan?.squad, plan?.position].filter(Boolean).join(', ')
  return <li>
    <Link to={`/parent/profile/child/${child.id}`} className="flex min-h-[60px] items-center gap-3 px-5 py-3 hover:bg-raised focus-visible:bg-raised">
      <Avatar name={child.name} size="md" />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="grid flex-auto basis-full gap-0.5 laptop:basis-auto">
          <span className="text-body font-medium text-ink [overflow-wrap:anywhere]">{child.name}</span>
          {line && <span className="text-caption text-ink-3">{line}</span>}
        </span>
        {consent.data && <StatusPill tone="done" size="sm">{t('common:consentGiven')}</StatusPill>}
      </span>
      <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
    </Link>
  </li>
}

/** The top bar's trail on a laptop: "Profile / Language". */
function Trail({ title }: { title: string }) {
  useFrameTrail(title, '/parent/profile')
  return null
}

/**
 * TRAK-441 slice 6, TRAK-992 (one Settings design): who they are, Your children, the chosen child's reports, then the
 * Settings rows every role has (SettingsList): each row its own page on a phone (/parent/profile/<row>), beside the
 * list on a laptop. A child's row opens that child's page (ChildPage), with this guardian's consent for the child and
 * the child's login. An approved child with no account yet has no page, so their consent line sits under the list, as
 * does a login whose first sign-in isn't finished.
 */
function ProfileLook() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { page, childId } = useParams()
  const wide = useSideMenuScreen()
  const { children, parentId, selectedChild } = useParentChildren()
  const academy = useFamilyAcademy('parent')
  const { items, person } = useSettingsItems(user?.id ?? '')
  const opened = openedItem(items, page)
  const profileTab = { label: t('nav:profile'), href: '/parent/profile' }
  if (childId !== undefined) return <ChildPage childId={childId} from={profileTab} />
  if (page !== undefined && !opened) return <Navigate to="/parent/profile" replace />
  const rows = <SettingsList items={items} open={opened?.id} to={id => `/parent/profile/${id}`} label={t('nav:settings')} />
  const bar = <NavBar role="parent" activeTab={location.pathname} onNavigate={navigate} />
  // A phone: the opened row is its own page, with the way back to Profile.
  if (opened && !wide) return <MobileShell width="wide">
    <FamilyPage title={opened.label} from={profileTab}><div className="arc pb-28"><Arriving outline={<SettingsOutline opened />}>{rows}</Arriving></div></FamilyPage>
    {bar}
  </MobileShell>
  const name = person.name || t('nav:parent')
  return (
    <MobileShell width="wide">
      {opened && <Trail title={opened.label} />}
      <div className="pt-3 pb-28 laptop:pt-6">
        <FamilyPageTitle title={t('nav:profile')} />
        <Arriving outline={<ParentProfileOutline />}><div className="arc grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8">
          <PersonCard mark={<Avatar name={name} size="lg" />} name={name} lines={[t('nav:parent'), academy?.name]} />
          {/* Side by side only where both have room (1,280 px and up); the children take the row until a report is sent.
              Written as a media query: min-[…] makes nothing beside this app's tablet and laptop screens. */}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8 [@media(min-width:1280px)]:grid-cols-2 [@media(min-width:1280px)]:items-start">
            <section aria-label={t('common:yourChildren')} className="grid grid-cols-[minmax(0,1fr)] gap-2 [@media(min-width:1280px)]:only:col-span-2">
              <h2 className={familyH2}>{t('common:yourChildren')}</h2>
              <ParentFamilyContent>
                {parentId && <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                  {children.map(child => <ChildRow key={child.id} parentId={parentId} child={child} />)}
                </ul>}
              </ParentFamilyContent>
              {/* TRAK-98: an approved child who has no account yet; a login made for a child who hasn't signed in yet. */}
              <RosterConsentWithdrawals look />
              <ParentChildCredentials key={user?.id} only={login => !children.some(child => firstName(child) === login.first_name)} />
            </section>
            {/* TRAK-530: the chosen child's reports, each opening its report. */}
            {selectedChild && <ReportsList key={selectedChild.id} childId={selectedChild.id} as="parent"
              title={t('coachSquad:sentReportsWhat', { name: firstName(selectedChild) })} />}
          </div>
          <section aria-label={t('nav:settings')} className="grid grid-cols-[minmax(0,1fr)] gap-2">
            <h2 className={familyH2}>{t('nav:settings')}</h2>
            {rows}
          </section>
        </div></Arriving>
      </div>
      {bar}
    </MobileShell>
  )
}

/** A child's page (TRAK-992): everything about that child in one place. The squad, position and coach from the season
 *  plan the coach shared; this guardian's consent for the child, with its withdrawal (TRAK-181) and the awards answer
 *  (TRAK-768); and the child's login when this guardian made it. */
function ChildPage({ childId, from }: { childId: string; from: { label: string; href: string } }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const family = useParentChildren()
  const child = family.children.find(one => one.id === childId)
  const plan = useMySeason(child?.id, !!child).data
  if (!child && !family.loading) return <Navigate to="/parent/profile" replace />
  const facts = [[t('common:squad'), plan?.squad], [t('common:position'), plan?.position], [t('nav:coach'), plan?.coach_name]].filter(([, value]) => value)
  return <MobileShell width="wide">
    <Arriving outline={<ChildOutline from={from} />}>{child && <FamilyPage title={child.name} from={from}>
      <div className="arc grid max-w-[640px] grid-cols-[minmax(0,1fr)] gap-6 pb-28">
        {facts.length > 0 && <div className="rounded-2xl border border-line bg-surface px-5 laptop:px-6"><SettingsRows>
          {facts.map(([label, value]) => <SettingsRow key={label} label={label!}>{value}</SettingsRow>)}
        </SettingsRows></div>}
        <ParentConsentWithdrawal look only={child.id} />
        {/* ponytail: a login is tied to its child by first name, as get_my_child_credentials returns no user id. One
            that matches no linked child shows on Profile, so none is lost; the child's id in that read would make this exact. */}
        <ParentChildCredentials key={user?.id} only={login => login.first_name === firstName(child)} />
      </div>
    </FamilyPage>}</Arriving>
    <NavBar role="parent" activeTab={location.pathname} onNavigate={navigate} />
  </MobileShell>
}
