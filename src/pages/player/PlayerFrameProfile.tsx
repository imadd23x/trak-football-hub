import { useId, useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Bell, CalendarDays, Check, ChevronRight, CircleHelp, ClipboardList, KeyRound, Languages, User, Users, UsersRound } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { FamilyRows, familyCard } from '@/components/trak/FamilyPage'
import { useCalendarLinkStatus } from '@/components/trak/AddToCalendar'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { useFeatureState } from '@/components/trak/parked'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { ParentInviteCard } from '@/components/player/ParentInviteCard'
import { loadConnections } from '@/components/player/PlayerConnections'
import { EventReminders, LanguageChoice } from '@/pages/Settings'
import { ProfilePage } from '@/pages/player/ProfilePages'
import { isProfilePage, useRemindersOn } from '@/lib/profile-pages'
import { isTechnicalChildAddress, childUsername } from '@/lib/child-login'
import { seasonYears, useMySeason } from '@/lib/my-season'
import { rosterSquad } from '@/lib/roster-squad'
import { playerShirtKey } from '@/lib/player-shirt'
import { PLAYER_PALETTES, setPlayerPalette, setPlayerTheme, usePlayerPalette, usePlayerTheme, type PlayerPalette } from '@/lib/player-theme'
import { languageOf, useLanguage } from '@/lib/i18n'

/* Profile inside the player frame (TRAK-703), one column: a catalogue of what the player can change, each with its value.
   - Your details: name, position and squad are read only (the roster owns the name, TRAK-103; the coach sets position
     and squad, TRAK-437/674). The shirt number is the player's own until the coach puts one on the roster.
   - App: language and, for a player with their own email, event reminders.
   - The parent invite card, and Account (password, How Trak works, all settings, sign out).
   Calendar and "Who can see your Trak" left this page; the calendar stays in Settings.
   Where the academy's player look is on, ProfileLook (TRAK-735) is the page instead, and Settings folds into it
   (TRAK-765): its rows open /player/profile/<page> (ProfilePages). With the look off, those addresses open Settings. */

type Squad = { squad: string | null; rosterShirt: number | null; ownShirt: number | null }

export default function PlayerFrameProfile() {
  const { t } = useLanguage()
  const { user, profile, signOut } = useAuth()
  const academy = useFamilyAcademy('player')
  const lookState = useFeatureState('player_look')
  const look = lookState.on
  const { page } = useParams()
  // TRAK-437: the position the coach set, nothing if none.
  const plan = useMySeason().data
  const connections = useQuery({
    queryKey: ['player-connections', user?.id],
    queryFn: ({ signal }) => loadConnections(user!.id, signal),
    enabled: !!user,
  })
  // TRAK-674: the squad the coach put the player in, never the sign-up copy; the shirt on the roster wins over his own.
  const squad = useQuery({
    queryKey: ['player-profile', 'squad', user?.id],
    enabled: !!user,
    queryFn: async ({ signal }): Promise<Squad> => {
      const [roster, details] = await Promise.all([
        supabase.from('squad_players').select('age_group, status, shirt_number').eq('linked_player_id', user!.id).abortSignal(signal),
        supabase.from('player_details').select('shirt_number').eq('user_id', user!.id).abortSignal(signal).maybeSingle(),
      ])
      if (roster.error) throw roster.error
      if (details.error) throw details.error
      const rosterShirt = roster.data.find(row => row.status === 'active' && row.shirt_number != null)?.shirt_number ?? null
      return { squad: rosterSquad(roster.data), rosterShirt, ownShirt: details.data?.shirt_number ?? null }
    },
  })
  if (!user) return null
  // TRAK-765: one of Profile's own pages. Until the look switch answers, nothing, so the page never bounces.
  if (page !== undefined) {
    if (!lookState.known) return null
    if (!look) return <Navigate to={`/settings#${encodeURIComponent(page)}`} replace />
    return isProfilePage(page) ? <ProfilePage page={page} userId={user.id} /> : <Navigate to="/player/profile" replace />
  }
  const name = profile?.full_name || ''
  const childLogin = isTechnicalChildAddress(user.email)
  const coaches = connections.data?.coaches.map(coach => coach || t('common:linked')) ?? []
  if (look) return <ProfileLook userId={user.id} name={name} position={plan?.position} season={plan ? seasonYears(plan) : null}
    academy={academy?.name} coaches={coaches} parents={connections.data?.parents} squad={squad.data} childLogin={childLogin} />
  const where = [academy?.name, coaches.length ? t('common:coachNamed', { name: coaches.join(', ') }) : null].filter(Boolean).join(' · ')

  return <MobileShell width="page">
    <div className="arc grid grid-cols-[minmax(0,1fr)] gap-6 pb-4">
      <section aria-label={t('common:you')} className={`${familyCard} flex items-center gap-4`}>
        <PlayerFace name={name || '?'} size="xl" />
        <div className="grid min-w-0 gap-0.5">
          <p className="truncate text-[20px] font-medium tracking-[-0.01em] text-ink">{name}</p>
          {(plan?.position || squad.data?.squad) && <p className="text-[15px] text-ink-2">{[plan?.position, squad.data?.squad].filter(Boolean).join(', ')}</p>}
          {where && <p className="text-sm text-ink-3">{where}</p>}
        </div>
      </section>

      <Group id="profile-details" label={t('common:yourDetails')} hint={t('common:yourDetailsHint')}>
        <Rows>
          <Row label={t('settings:name')} value={name || '—'} />
          <Row label={t('common:position')} value={plan?.position || t('common:notSet')} />
          <Row label={t('common:squad')} value={squad.data?.squad || t('common:notSet')} />
          {plan && <Row label={t('common:season')} value={seasonYears(plan)} />}
          <ShirtRow userId={user.id} read={squad.data} />
          <Row label={childLogin ? t('settings:username') : t('settings:email')} value={childLogin ? childUsername(user.email) : user.email || '—'} />
        </Rows>
      </Group>

      <Group id="profile-app" label={t('common:appSettings')}>
        <div className={`${familyCard} grid gap-5`}>
          <div className="grid gap-2">
            <span aria-hidden="true" className="text-sm font-medium text-ink">{t('settings:language')}</span>
            <LanguageChoice userId={user.id} />
          </div>
          {/* TRAK-136: a child's username login never gets email, so no reminders switch. */}
          {!childLogin && <div className="-my-3"><EventReminders userId={user.id} /></div>}
        </div>
      </Group>

      <ParentInviteCard />

      <Group id="profile-account" label={t('settings:account')}>
        <Rows>
          <LinkRow label={t('settings:password')} to="/settings#account" />
          <LinkRow label={t('nav:howTrakWorks')} to="/how-it-works" />
          <LinkRow label={t('common:allSettings')} to="/settings" />
          <li>
            <button type="button" className={`${rowLine} w-full text-left hover:bg-raised focus-visible:bg-raised`}
              onClick={() => { void signOut(user.id).then(({ error }) => { if (error) toast.error(t('settings:signOutError')) }) }}>
              <span className="flex-1 text-ink">{t('settings:signOut')}</span>
            </button>
          </li>
        </Rows>
      </Group>
    </div>
  </MobileShell>
}

/* TRAK-735 (player look 12/15), one column on phone and laptop (L13): who you are, the rows, the App's theme, and who
   sees your Trak. The player's own shirt number stays editable until the coach puts one on the roster (#928).
   TRAK-765 (Imad, 5 Dec): Profile takes in Settings. The rows are Calendar, Language, Notifications, Your parent, How
   Trak works and Account, each with an arrow to its page; no Settings row, and Sign out moved into Account. A child's
   username login gets no email, so no Notifications row (TRAK-136).
   Who sees your Trak: each row's "what they see" line is what the access rules back (5 Dec check, TRAK-756).
   - You: what a coach shares; coach-only notes and drafts never are.
   - Coaches: each reads what they wrote, plus the player's Can't make it (with the reason) and task answers; not
     player_details, the profile or matches the player logged.
   - Parents: reports (the family copy), shared objectives, events and attendance; not the job, tasks or line-up.
   - Teammates: the shared line-up (game_lineup_for_players) and the squad's objectives (season_plan_for_player). */
function ProfileLook({ userId, name, position, season, academy, coaches, parents, squad, childLogin }: {
  userId: string; name: string; position?: string | null; season: string | null; academy?: string
  coaches: string[]; parents?: (string | undefined)[]; squad?: Squad; childLogin: boolean
}) {
  const { t, language } = useLanguage()
  const calendar = useCalendarLinkStatus()
  const reminders = useRemindersOn(userId, !childLogin)
  const shirt = squad ? squad.rosterShirt ?? squad.ownShirt : undefined
  const parentNames = parents?.map(parent => parent || t('common:linked')) ?? []
  const where = [academy, coaches.length ? t('common:coachNamed', { name: coaches.join(', ') }) : null, season].filter(Boolean).join(', ')
  return <MobileShell width="page">
    <div className="arc grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:pt-6">
      <section aria-label={t('common:you')} className="flex items-center gap-4">
        <ShirtBadge shirt={shirt} name={name || '?'} large />
        <div className="grid min-w-0 gap-0.5">
          <p className="truncate text-[20px] font-medium tracking-[-0.01em] text-ink">{name}</p>
          {(position || squad?.squad) && <p className="text-[15px] text-ink-2">{[position, squad?.squad].filter(Boolean).join(', ')}</p>}
          {where && <p className="text-sm text-ink-2">{where}</p>}
        </div>
      </section>

      {squad && squad.rosterShirt == null && <Rows><ShirtRow userId={userId} read={squad} /></Rows>}
      {parents?.length === 0 && <ParentInviteCard />}

      <nav aria-label={t('nav:profile')}>
        <FamilyRows rows={[
          { icon: <CalendarDays />, label: t('common:calendar'), to: '/player/profile/calendar', value: calendar.data ? t('common:inYourCalendar') : undefined },
          { icon: <Languages />, label: t('settings:language'), to: '/player/profile/language', value: languageOf(language).name },
          ...(!childLogin ? [{ icon: <Bell />, label: t('settings:notifications'), to: '/player/profile/notifications',
            value: reminders.isSuccess ? t(reminders.data ? 'common:on' : 'common:off') : undefined }] : []),
          // Opens nothing today, as on the family look's Profile; the invite card above is where a parent is asked.
          ...(parents ? [{ icon: <Users />, label: t('common:yourParent'), value: t(parents.length ? 'common:linked' : 'common:notConnected') }] : []),
          { icon: <CircleHelp />, label: t('nav:howTrakWorks'), to: '/how-it-works' },
          { icon: <KeyRound />, label: t('settings:account'), to: '/player/profile/account' },
        ]} />
      </nav>

      <Group id="profile-app" label={t('common:appSettings')}>
        <div className={`${familyCard} grid gap-5`}>
          <ThemeChoice />
          <DarkOrLight />
        </div>
      </Group>

      <Group id="profile-who-sees" label={t('common:whoCanSee')}>
        <FamilyRows rows={[
          { key: 'you', icon: <User />, label: t('common:you'), line: t('common:seesYou') },
          ...(coaches.length ? [{ key: 'coaches', icon: <ClipboardList />, label: t('common:yourCoaches'), line: t('common:seesCoaches'), value: coaches.join(', ') }] : []),
          ...(parentNames.length ? [{ key: 'parents', icon: <Users />, label: t(parentNames.length > 1 ? 'common:yourParents' : 'common:yourParent'), line: t('common:seesParents'), value: parentNames.join(', ') }] : []),
          ...(squad?.squad ? [{ key: 'teammates', icon: <UsersRound />, label: t('common:yourTeammates'), line: t('common:seesTeammates') }] : []),
        ]} />
      </Group>
    </div>
  </MobileShell>
}

const rowLine = 'flex min-h-[52px] items-center gap-3 px-5 py-3 text-[15px]'

function Group({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return <section aria-labelledby={id} className="grid gap-3">
    <SectionLabel id={id}>{label}</SectionLabel>
    {hint && <p className="-mt-1 text-sm text-ink-3">{hint}</p>}
    {children}
  </section>
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{children}</ul>
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return <li className={rowLine}>
    <span className="flex-1 text-ink-2">{label}</span>
    <span className="min-w-0 truncate text-right text-ink">{value}</span>
  </li>
}

function LinkRow({ label, to }: { label: string; to: string }) {
  return <li>
    <Link to={to} className={`${rowLine} hover:bg-raised focus-visible:bg-raised`}>
      <span className="flex-1 text-ink">{label}</span>
      <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
    </Link>
  </li>
}

/** The shirt number: the coach's from the roster (read only), else the player's own, which he can change (1 to 99). */
function ShirtRow({ userId, read }: { userId: string; read?: Squad }) {
  const { t } = useLanguage()
  const queryClient = useQueryClient()
  const formId = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const label = t('common:shirtNumber')
  if (read?.rosterShirt != null) return <Row label={label} value={t('common:shirtFromCoach', { number: read.rosterShirt })} />
  const own = read?.ownShirt ?? null
  const save = async () => {
    const value = draft?.trim() ?? ''
    const number = value === '' ? null : Number(value)
    if (number !== null && !(Number.isInteger(number) && number >= 1 && number <= 99)) { setError(t('common:shirtInvalid')); return }
    setSaving(true)
    try {
      // An update first: an upsert would fire the date-of-birth lock (player_dob_set_once) on an existing row.
      const updated = await supabase.from('player_details').update({ shirt_number: number }).eq('user_id', userId).select('shirt_number').maybeSingle()
      if (updated.error) throw updated.error
      if (!updated.data) {
        const inserted = await supabase.from('player_details').insert({ user_id: userId, shirt_number: number }).select('shirt_number').single()
        if (inserted.error) throw inserted.error
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['player-profile', 'squad', userId] }),
        queryClient.invalidateQueries({ queryKey: playerShirtKey(userId) }),
      ])
      setDraft(null)
      toast.success(t('common:shirtSaved'))
    } catch { toast.error(t('common:shirtSaveError')) } finally { setSaving(false) }
  }
  if (draft === null) return <li>
    <button type="button" aria-controls={formId} aria-expanded={false} disabled={!read}
      onClick={() => { setError(undefined); setDraft(own == null ? '' : String(own)) }}
      className={`${rowLine} w-full text-left hover:bg-raised focus-visible:bg-raised`}>
      <span className="flex-1 text-ink-2">{label}</span>
      <span className="text-ink">{own ?? t('common:notSet')}</span>
      <span className="text-sm font-medium text-brand">{t('common:edit')}</span>
    </button>
  </li>
  return <li id={formId} className="grid gap-3 px-5 py-4">
    <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void save() }}>
      <Input label={label} inputMode="numeric" autoFocus value={draft} error={error} disabled={saving} maxLength={2}
        onChange={event => { setError(undefined); setDraft(event.target.value.replace(/\D/g, '')) }}
        onKeyDown={event => { if (event.key === 'Escape') setDraft(null) }} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={saving}>{t('common:save')}</Button>
        <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => setDraft(null)}>{t('common:cancel')}</Button>
      </div>
    </form>
  </li>
}

const PALETTE_WORDS: Record<PlayerPalette, { name: 'themeTrak' | 'themeNextgen' | 'themeHellenic' | 'themeGold'; hint: 'themeTrakHint' | 'themeNextgenHint' | 'themeHellenicHint' | 'themeGoldHint' }> = {
  trak: { name: 'themeTrak', hint: 'themeTrakHint' },
  nextgen: { name: 'themeNextgen', hint: 'themeNextgenHint' },
  hellenic: { name: 'themeHellenic', hint: 'themeHellenicHint' },
  gold: { name: 'themeGold', hint: 'themeGoldHint' },
}

/** TRAK-754: Dark or Light, beside the Application theme; it moved here from the frame's top bar. Kept on this device. */
function DarkOrLight() {
  const { t } = useLanguage()
  return <div className="grid gap-2">
    <span aria-hidden="true" className="text-sm font-medium text-ink">{t('common:appearance')}</span>
    <SegmentedControl label={t('common:appearance')} value={usePlayerTheme()} onValueChange={value => setPlayerTheme(value === 'light' ? 'light' : 'dark')}
      options={[{ value: 'dark', label: t('common:themeDark') }, { value: 'light', label: t('common:themeLight') }]} />
  </div>
}

/** The Application theme: four choices, each with its own colours (its light ones when Light is on), Trak first.
    Kept on this device; choosing one keeps Dark or Light (TRAK-803). */
function ThemeChoice() {
  const { t } = useLanguage()
  const palette = usePlayerPalette()
  const labelId = useId()
  return <div className="grid gap-2">
    <span id={labelId} className="text-sm font-medium text-ink">{t('common:appTheme')}</span>
    <div role="radiogroup" aria-labelledby={labelId} className="grid gap-2">
      {PLAYER_PALETTES.map(option => {
        const chosen = option === palette
        return <button key={option} type="button" role="radio" aria-checked={chosen}
          onClick={() => setPlayerPalette(option)}
          className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-brand ${chosen ? 'border-brand bg-brand/10' : 'border-line hover:bg-raised'}`}>
          <span data-swatch={option} aria-hidden="true" className="relative h-9 w-9 flex-none overflow-hidden rounded-lg border border-line"
            style={{ background: 'rgb(var(--sw-ground))' }}>
            <span className="absolute bottom-1 left-1 h-3 w-3 rounded-full" style={{ background: 'rgb(var(--sw-brand))' }} />
            <span className="absolute right-1 top-1 h-2 w-2 rounded-full" style={{ background: 'rgb(var(--sw-second))' }} />
          </span>
          <span className="grid flex-1 gap-0.5">
            <span className="text-[15px] text-ink">{t(`common:${PALETTE_WORDS[option].name}`)}</span>
            <span className="text-xs text-ink-3">{t(`common:${PALETTE_WORDS[option].hint}`)}</span>
          </span>
          {chosen && <Check size={18} aria-hidden="true" className="flex-none text-brand" />}
        </button>
      })}
    </div>
  </div>
}
