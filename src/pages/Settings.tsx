import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ArrowLeft, Bell, BookOpen, Building2, CalendarDays, Check, KeyRound, Languages, LogOut, ShieldCheck, UserRound, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { RouteGuard } from '@/components/layout/RouteGuard'
import { useFeatureState } from '@/components/trak/parked'
import { remindersKey, useRemindersOn, type SwitchColumn } from '@/lib/profile-pages'
import { assertSettingsAccount, getSettingsAccount } from '@/lib/settings-account'
import { useAccountActions } from '@/hooks/use-account-actions'
import { useChooseLanguage } from '@/hooks/use-choose-language'
import { isTechnicalChildAddress, childUsername } from '@/lib/child-login'
import { ONE_COLUMN } from '@/components/trak/MobileShell'
import { CalendarSettings, useCalendarLinkStatus } from '@/components/trak/AddToCalendar'
import { OwnConsentSettings } from '@/components/player/OwnConsentCard'
import { ParentFamilyContent } from '@/components/parent/ParentFamily'
import { ParentConnections } from '@/components/parent/ParentConnections'
import { ParentChildCredentials } from '@/components/parent/ParentChildCredentials'
import { ParentConsentWithdrawal } from '@/components/parent/ParentConsentWithdrawal'
import { RosterConsentWithdrawals } from '@/components/parent/ApprovedAwaitingSignup'
import { Avatar } from '@/components/arc/avatar/avatar'
import { AVATAR_BUCKET } from '@/lib/avatar-url'
import { PHOTO_TYPES, photoProblem } from '@/lib/profile-photo'
import { OWN_AVATAR_KEY, useOwnAvatarUrl } from '@/hooks/use-own-avatar-url'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { SettingsRow, SettingsRows } from '@/components/arc/blocks/settings-page/settings-page'
import { PersonCard, SettingsCard, SettingsList, openedItem, type SettingsItem } from '@/components/trak/SettingsList'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { LANGUAGES, languageOf, useLanguage, useTranslation } from '@/lib/i18n'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { COACH_HOW_PATH } from '@/lib/coach-places'
import { PageTop } from '@/components/coach/PageTop'
import { CoachTrail } from '@/components/coach/CoachTrail'

// TRAK-406: the messages are words in settings.json, read when shown, so they are in the language showing.
const nameSchema = z
  .string()
  .trim()
  .min(2, { message: 'nameTooShort' })
  .max(80, { message: 'nameTooLong' })

export default function Settings() {
  const { user, profile } = useAuth()
  return <RouteGuard allowedRole={profile?.role ?? ''}>
    {user && (profile?.role === 'player' ? <PlayerSettings userId={user.id} /> : <AccountSettings key={user.id} userId={user.id} />)}
  </RouteGuard>
}

/** TRAK-765 (Imad, 5 Dec): in the player frame, Settings is the player's own page (/player/profile), so a player's
    /settings goes there, to the row it names (/settings/calendar, or an old /settings#calendar). A player whose
    academy has the new player screens off keeps this page, as coaches do. */
function PlayerSettings({ userId }: { userId: string }) {
  const { pathname, hash } = useLocation()
  const frame = useFeatureState('player_frame')
  if (!frame.known) return null
  if (frame.on) {
    const row = pathname.split('/')[2] ?? hash.slice(1)
    return <Navigate to={row ? `/player/profile/${OLD_SECTION[row] ?? row}` : '/player/profile'} replace />
  }
  return <AccountSettings key={userId} userId={userId} />
}

/** TRAK-870: an email too long for its line goes onto the next one after its "@" (a <wbr>, so a copy is still the address). */
function EmailText({ value }: { value: string }) {
  const at = value.lastIndexOf('@')
  return at < 0 ? <>{value}</> : <>{value.slice(0, at + 1)}<wbr />{value.slice(at + 1)}</>
}

/** An old address's section (/settings#profile), as the row that holds it now. */
const OLD_SECTION: Record<string, string> = { profile: 'details' }

/** TRAK-992: Settings for a coach and an academy (and a parent or player whose academy has the old screens): the
 *  person's card, then the rows (SettingsList). /settings/<row> is a row's own page. */
function AccountSettings({ userId }: { userId: string }) {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { t } = useTranslation()
  const role = profile?.role
  const wide = useSideMenuScreen()
  const { pathname, hash } = useLocation()
  const { items, person } = useSettingsItems(userId)
  const page = pathname.split('/')[2]
  const opened = openedItem(items, page)
  // A phone shows the opened row as its own page, under the row's name; a laptop shows it beside the list.
  const title = opened && !wide ? opened.label : t('settings:title')
  // An old link to a section (/settings#calendar) opens that row.
  if (!page && hash.length > 1) return <Navigate to={`/settings/${OLD_SECTION[hash.slice(1)] ?? hash.slice(1)}`} replace />
  return (
    <div className="min-h-screen" style={{ background: 'rgb(var(--t-ground))', fontFamily: 'var(--t-font)' }}>
      {/* TRAK-307: a coach's Settings is a page in their menu, so it takes the menu pages' one column. TRAK-869: a
          parent's laptop Settings is the frame's one column. pb-24 clears a coach's phone tab bar. */}
      <div className={`${role === 'coach' ? ONE_COLUMN : 'mx-auto w-full trak-one px-5 laptop:px-8 pt-5'} pb-24`}>
        {/* TRAK-422 (Kostas, 13 Nov): the one coach page title, with the avatar that opens the menu on a phone. An
            opened row has the trail instead: on a phone its way back, on a laptop the top bar's "Settings / Language". */}
        {role === 'coach' && <PageTop title={title} menu={!opened} trail={opened && <CoachTrail current={opened.label} />} />}
        {/* A player's or parent's phone: their way back (TRAK-259). */}
        {role !== 'coach' && <div className="relative flex items-center justify-center mb-4 h-10">
          <button onClick={() => navigate(-1)} aria-label={t('common:back')}
            className="absolute left-0 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink">
            <ArrowLeft size={16} />
          </button>
          <h1 className="text-[17px] font-normal text-ink">{title}</h1>
        </div>}
        <div className="grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-6">
          {(!opened || wide) && <PersonCard name={person.name || '—'} lines={person.lines}
            mark={role === 'player' ? <PlayerFace name={person.name || '?'} size="lg" /> : <Avatar name={person.name || '?'} src={person.photo ?? undefined} size="lg" />} />}
          <SettingsList items={items} open={opened?.id} to={id => `/settings/${id}`} label={t('settings:title')} />
        </div>
      </div>
    </div>
  )
}

/** Every role's Settings rows, in the one order (design rules): Your details, the role's own rows, Language,
 *  Notifications, Calendar, How Trak works, Account. And what the person's card says. */
export function useSettingsItems(userId: string): { items: SettingsItem[]; person: { name: string; photo: string | null; lines: (string | false)[] } } {
  const { user, profile, refreshProfile } = useAuth()
  const { t, language } = useLanguage()
  const role = profile?.role
  const queryClient = useQueryClient()
  const photo = useOwnAvatarUrl() // TRAK-460: a coach's own photo, or null
  const photoInput = useRef<HTMLInputElement>(null)
  // TRAK-460: delete_my_account cannot reach storage, so a coach's picture is removed first. If that fails the account
  // stays, with a message, rather than leaving a photo behind with nobody left to remove it.
  const { mounted, pending, begin, finish, isCurrent, childLogin, changePassword, deleteAccount, signOutAccount } = useAccountActions(userId, async client => {
    if (role !== 'coach' || !profile?.avatar_url) return true
    try { await removeStoredPhoto(client); return true } catch { if (isCurrent()) toast.error(t('settings:photoRemoveBeforeDelete')); return false }
  })
  const [displayName, setDisplayName] = useState(profile?.full_name ?? '')
  const [nameDraft, setNameDraft] = useState(profile?.full_name ?? '')
  // TRAK-72 item 11: a coach's club, age group and role come from the academy
  // (Trak sets up staff, TRAK-12), so Settings shows them and edits none.
  const [coachClub, setCoachClub] = useState('')
  const [coachTeam, setCoachTeam] = useState('')
  const [coachRoleVal, setCoachRoleVal] = useState('')
  // Players have nothing to edit here (TRAK-71): position and shirt number are
  // coach-owned, and their connections are on the Profile tab.
  const [roleData, setRoleData] = useState<'loading' | 'ready' | 'error'>(role === 'coach' ? 'loading' : 'ready')
  const [loadAttempt, setLoadAttempt] = useState(0)

  // The name shown follows the profile; the field follows too, unless it holds an unsaved edit.
  const shownName = useRef(displayName)
  const showName = (next: string) => {
    const before = shownName.current
    setNameDraft(draft => (draft === before ? next : draft))
    shownName.current = next
    setDisplayName(next)
  }
  useEffect(() => { showName(profile?.full_name ?? '') }, [profile?.full_name])
  // Stable identity/role dependencies preserve unfinished drafts on token refresh.
  useEffect(() => {
    if (role !== 'coach') return
    let cancelled = false
    const controller = new AbortController()
    const current = () => mounted.current && !cancelled
    setRoleData('loading')
    void (async () => {
      const { client } = await getSettingsAccount(userId, current)
      const { data, error } = await client.from('coach_details').select('team, coach_role, organization_id')
        .eq('user_id', userId).abortSignal(controller.signal).maybeSingle()
      if (error) throw error
      // The club is the academy's name, not the free-text current_club (empty
      // for every staff account Trak sets up). "Coaches can read own org".
      let club = ''
      if (data?.organization_id) {
        const { data: org, error: orgError } = await client.from('organizations').select('name')
          .eq('id', data.organization_id).abortSignal(controller.signal).maybeSingle()
        if (orgError) throw orgError
        club = org?.name ?? ''
      }
      if (!current()) return
      setCoachClub(club)
      setCoachTeam(data?.team ?? '')
      setCoachRoleVal(data?.coach_role ?? '')
      if (current()) setRoleData('ready')
    })().catch(() => { if (current()) setRoleData('error') })
    return () => { cancelled = true; controller.abort() }
  }, [userId, role, loadAttempt, mounted])

  const saveName = async () => {
    const parsed = nameSchema.safeParse(nameDraft)
    if (!parsed.success) { toast.error(t(`settings:${parsed.error.issues[0].message as 'nameTooShort' | 'nameTooLong'}`)); return }
    if (!begin('name')) return
    try {
      const { client } = await getSettingsAccount(userId, isCurrent)
      const { data, error } = await client.from('profiles').update({ full_name: parsed.data })
        .eq('user_id', userId).select('user_id, full_name').maybeSingle()
      if (error) throw error
      if (!data || data.user_id !== userId || typeof data.full_name !== 'string') throw new Error('Name save was not confirmed')
      await assertSettingsAccount(userId, isCurrent)
      setNameDraft(data.full_name)
      shownName.current = data.full_name
      setDisplayName(data.full_name)
      await refreshProfile()
      if (isCurrent()) toast.success(t('settings:nameUpdated'))
    } catch { if (isCurrent()) toast.error(t('settings:nameSaveError')) }
    finally { finish() }
  }

  /* TRAK-460: a coach adds, changes or removes their picture. The database lets a coach store only an object named by their
     own user id and set profile.avatar_url to it (20261113150000); a file that is not an image or is over 5 MB is refused
     here first, with a plain message, and by the bucket if it ever got past. */
  const choosePhoto = async (file: File | undefined) => {
    if (photoInput.current) photoInput.current.value = ''
    if (!file || role !== 'coach') return
    const problem = photoProblem(file)
    if (problem) { toast.error(t(problem === 'type' ? 'settings:photoBadType' : 'settings:photoTooBig')); return }
    if (!begin('photo')) return
    try {
      const { client } = await getSettingsAccount(userId, isCurrent)
      const up = await client.storage.from(AVATAR_BUCKET).upload(userId, file, { upsert: true, contentType: file.type, cacheControl: '3600' })
      if (up.error) throw up.error
      const { data, error } = await client.from('profiles').update({ avatar_url: userId })
        .eq('user_id', userId).select('user_id, avatar_url').maybeSingle()
      if (error) throw error
      if (!data || data.avatar_url !== userId) throw new Error('Photo save was not confirmed')
      await assertSettingsAccount(userId, isCurrent)
      await refreshProfile()
      await queryClient.invalidateQueries({ queryKey: [OWN_AVATAR_KEY] })
      if (isCurrent()) toast.success(t('settings:photoSaved'))
    } catch { if (isCurrent()) toast.error(t('settings:photoError')) }
    finally { finish() }
  }

  /** The object goes first: a failed removal leaves the picture and says so, never a profile that names a file still stored. */
  const removeStoredPhoto = async (client: Awaited<ReturnType<typeof getSettingsAccount>>['client']) => {
    const { error } = await client.storage.from(AVATAR_BUCKET).remove([userId])
    if (error) throw error
  }
  const removePhoto = async () => {
    if (role !== 'coach' || !begin('photo')) return
    try {
      const { client } = await getSettingsAccount(userId, isCurrent)
      await removeStoredPhoto(client)
      const { error } = await client.from('profiles').update({ avatar_url: null }).eq('user_id', userId)
      if (error) throw error
      await assertSettingsAccount(userId, isCurrent)
      await refreshProfile()
      await queryClient.invalidateQueries({ queryKey: [OWN_AVATAR_KEY] })
      if (isCurrent()) toast.success(t('settings:photoRemoved'))
    } catch { if (isCurrent()) toast.error(t('settings:photoError')) }
    finally { finish() }
  }

  const named = role !== 'player'
  const nameChanged = named && nameDraft !== displayName
  const saving = pending === 'name'
  // What each row is set to now, beside its name.
  const hasSwitch = role === 'coach' || role === 'parent' || (role === 'player' && !childLogin)
  const switchColumn = role === 'coach' ? 'cant_make_it_alerts' : 'event_reminders'
  const switchOn = useRemindersOn(userId, hasSwitch, switchColumn)
  const family = role === 'player' || role === 'parent'
  const calendar = useCalendarLinkStatus(family)

  const items: SettingsItem[] = [
    {
      id: 'details', label: t('settings:yourDetails'), icon: UserRound,
      content: <SettingsCard className="grid gap-4 py-5 laptop:py-0">
        {role === 'coach' && <div className="flex items-center gap-4">
          <Avatar name={displayName || '?'} src={photo ?? undefined} size="lg" />
          <div className="arc flex flex-wrap gap-2">
            <input ref={photoInput} type="file" accept={PHOTO_TYPES.join(',')} className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={event => void choosePhoto(event.target.files?.[0])} />
            <Button size="sm" variant="secondary" loading={pending === 'photo'} disabled={!!pending}
              onClick={() => photoInput.current?.click()}>{t(profile?.avatar_url ? 'settings:photoChange' : 'settings:photoAdd')}</Button>
            {profile?.avatar_url ? <Button size="sm" variant="secondary" disabled={!!pending} onClick={() => void removePhoto()}>{t('settings:photoRemove')}</Button> : null}
          </div>
        </div>}
        {named
          ? <Input label={t('settings:fullName')} value={nameDraft} autoComplete="name" disabled={saving}
              onChange={e => setNameDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') void saveName(); if (e.key === 'Escape') setNameDraft(displayName) }} />
          // TRAK-103: a player's name is the academy's roster name; the database refuses a rename.
          : <SettingsRows><SettingsRow label={t('settings:name')}>{displayName || '—'}</SettingsRow></SettingsRows>}
        {/* The save bar sits under the field it saves, and only while there is something to save. */}
        {(nameChanged || saving) && <div role="group" aria-label={t('common:unsavedChanges')} className="arc flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <span className="flex-1 text-sm text-ink-2">{`1${t('common:unsaved', { count: 1 })} ${t('common:change', { count: 1 })}`}</span>
          <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setNameDraft(displayName)}>{t('common:discard')}</Button>
          <Button type="button" size="sm" loading={saving} onClick={() => { void saveName() }}>{t('common:save')}</Button>
        </div>}
      </SettingsCard>,
    },
    // TRAK-72 item 11: a coach's club, age group and role come from the academy (Trak sets up staff, TRAK-12).
    ...(role === 'coach' ? [{
      id: 'club', label: t('settings:club'), icon: Building2, value: coachClub || undefined,
      content: <SettingsCard>
        {roleData === 'loading' ? <p role="status" className="py-4 text-sm text-ink-3">{t('settings:loadingProfile')}</p>
          : roleData === 'error' ? <div role="alert" className="py-4 text-sm text-ink-3">
              <p>{t('settings:profileLoadError')}</p>
              <button onClick={() => setLoadAttempt(value => value + 1)} className="mt-2 text-brand underline underline-offset-2">{t('common:retry')}</button>
            </div>
          : <SettingsRows>
              <SettingsRow label={t('settings:club')}>{coachClub || '—'}</SettingsRow>
              <SettingsRow label={t('settings:ageGroup')}>{coachTeam || '—'}</SettingsRow>
              <SettingsRow label={t('settings:role')}>{coachRoleVal || '—'}</SettingsRow>
            </SettingsRows>}
      </SettingsCard>,
    }] : []),
    // TRAK-406: everyone picks the language Trak shows them; it is saved on their account.
    {
      id: 'language', label: t('settings:language'), icon: Languages, value: languageOf(language).name,
      content: <LanguageChoice userId={userId} />,
    },
    // TRAK-261 (Imad, 22 Oct): a parent's linked children and consent are here too, as on their Profile tab.
    ...(role === 'parent' ? [{
      id: 'family', label: t('settings:family'), icon: Users,
      content: <SettingsCard className="grid gap-3 py-5 laptop:py-0">
        <ParentFamilyContent><ParentConnections bare /></ParentFamilyContent>
        <ParentChildCredentials key={userId} />
      </SettingsCard>,
    }, {
      id: 'consent', label: t('common:consent'), icon: ShieldCheck,
      content: <SettingsCard><ParentConsent /></SettingsCard>,
    }] : []),
    // TRAK-136 (J8.13): the reminder 2 days before each event goes to guardians and to players with their own
    // email; a child's username login never gets email. TRAK-261: a coach's in-app switch.
    ...(hasSwitch ? [{
      id: 'notifications', label: t('settings:notifications'), icon: Bell,
      value: switchOn.isSuccess ? t(switchOn.data ? 'common:on' : 'common:off') : undefined,
      content: <SettingsCard className="py-1 laptop:py-0">
        {role === 'coach' ? <NotificationSwitch userId={userId} column="cant_make_it_alerts" words="cantMakeIt" />
          // TRAK-765: a player's line is the short one.
          : <EventReminders userId={userId} hint={role === 'player' ? t('settings:eventRemindersShort') : undefined} />}
      </SettingsCard>,
    }] : []),
    // TRAK-133 (J8.10): add Trak to a phone calendar, see when it last synced, get a new link.
    ...(family ? [{
      id: 'calendar', label: t('settings:calendar'), icon: CalendarDays,
      value: calendar.data ? <StatusPill tone="done" size="sm">{t('common:inYourCalendar')}</StatusPill> : undefined,
      content: <CalendarSettings look />,
    }] : []),
    ...(role === 'club' ? [{
      id: 'access', label: t('settings:access'), icon: ShieldCheck,
      content: <SettingsCard className="py-5 laptop:py-0"><p className="text-sm text-ink-2">{t('settings:accessText')}</p></SettingsCard>,
    }] : []),
    // TRAK-261 (Imad, 22 Oct): How Trak works, for everyone. TRAK-418: a coach reads a page written for a coach;
    // players and parents keep theirs. The row opens that page.
    { id: 'how', label: t('settings:howTrakWorks'), icon: BookOpen, href: role === 'coach' ? COACH_HOW_PATH : '/how-it-works' },
    // The same on every role: email, password, sign out, delete.
    {
      id: 'account', label: t('settings:account'), icon: KeyRound,
      content: <>
        <SettingsCard><SettingsRows>
        <SettingsRow label={childLogin ? t('settings:username') : t('settings:email')}>{childLogin ? childUsername(user?.email) : user?.email ? <EmailText value={user.email} /> : '—'}</SettingsRow>
        <SettingsRow label={t('settings:password')}>
          <Button type="button" variant="secondary" size="sm" onClick={changePassword} disabled={!!pending}>{childLogin ? t('settings:askGuardian') : t('settings:sendResetEmail')}</Button>
        </SettingsRow>
        <SettingsRow label={t('settings:thisDevice')}>
          <Button type="button" variant="secondary" size="sm" onClick={signOutAccount} disabled={!!pending}><LogOut size={15} strokeWidth={1.8} aria-hidden="true" />{t('settings:signOut')}</Button>
        </SettingsRow>
        <SettingsRow label={t('settings:leaveTrak')}>
          <Button type="button" variant="danger" size="sm" onClick={deleteAccount} disabled={!!pending}>{t('settings:deleteAccount')}</Button>
        </SettingsRow>
        </SettingsRows></SettingsCard>
        {role === 'player' && <OwnConsentSettings Section={ConsentPart} />}
      </>,
    },
  ]

  // The person's card: a coach's role then their club; everyone else, what they are in Trak.
  const lines = role === 'coach' ? [coachRoleVal || t('settings:subtitleCoach'), coachClub]
    : [role === 'parent' ? t('settings:subtitleParent') : role === 'player' ? t('settings:subtitlePlayer') : t('settings:subtitleAcademy')]
  return { items, person: { name: displayName, photo, lines } }
}

/** TRAK-177: a 15–17 player who agreed for themselves withdraws on Account, under its rows, as in the player look
 *  (TRAK-765). OwnConsentSettings shows nothing for anyone else. TRAK-406: in the language showing since 8 Dec (Kostas). */
function ConsentPart({ label, children }: { label: string; children: ReactNode }) {
  return <section className="grid gap-3">
    <h3 className="text-lg font-medium text-ink">{label}</h3>
    <SettingsCard className="py-5 laptop:py-0">{children}</SettingsCard>
  </section>
}

/**
 * TRAK-406 (Languages 1/8): the language Trak shows. It changes at once on this device, then is saved on the account,
 * so Trak opens in it on every phone and laptop the person signs in on (AccountLanguage). If the words can't load
 * (offline), nothing changes. If only the account save fails, this device keeps the new language and says so.
 */
export function LanguageChoice({ userId }: { userId: string }) {
  const { t, language } = useLanguage()
  const choose = useChooseLanguage(userId)
  return <ul role="radiogroup" aria-label={t('settings:language')}
    className="m-0 list-none divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface p-0 laptop:rounded-none laptop:border-0 laptop:bg-transparent">
    {LANGUAGES.map(option => {
      const chosen = option.code === language
      return <li key={option.code}>
        <button type="button" role="radio" aria-checked={chosen} onClick={() => { void choose(option.code) }}
          className="flex min-h-[56px] w-full items-center gap-3 px-5 py-3 text-left text-[15px] text-ink hover:bg-raised focus-visible:bg-raised laptop:min-h-[52px] laptop:px-0 laptop:hover:bg-transparent">
          <span className="flex-1">{option.name}</span>
          {chosen && <Check size={18} aria-hidden="true" className="flex-none text-brand" />}
        </button>
      </li>
    })}
  </ul>
}

/** A parent's consent: each signed-up child's withdrawal, and approved children who have no account yet (TRAK-98).
 *  TRAK-855 (P13a): rows between hairlines in the section's panel, not cards in it. */
function ParentConsent() {
  const family = useParentChildren()
  return <div className="divide-y divide-line">
    {family.selectedChild && <ParentConsentWithdrawal bare />}
    <RosterConsentWithdrawals bare />
  </div>
}

/* ------- notifications ------- */

// TRAK-614: Needs you left Home (TRAK-610), so its switch left too; notification_settings.needs_you stays, unread.

/**
 * TRAK-136 (J8.13): the one place reminders are turned off. There is no
 * unsubscribe link in the email: Microsoft's scanner clicks links (TRAK-107).
 * No row means on. Shows only what the database confirmed; a failed read
 * offers a retry rather than a switch that may be wrong.
 */
export function EventReminders({ userId, hint }: { userId: string; hint?: string }) {
  return <NotificationSwitch userId={userId} column="event_reminders" words="eventReminders" hint={hint} />
}

/** One switch on the person's own notification_settings row (TRAK-136; TRAK-261 adds the coach's two). */
/** TRAK-406: `words` names the switch's words in settings.json: its label, its hint, and the noun its messages use. */
/** `hint` replaces the switch's own line (TRAK-765: a player's Notifications page has a shorter one). */
function NotificationSwitch({ userId, column, words, hint: ownHint }: { userId: string; column: SwitchColumn; words: 'cantMakeIt' | 'eventReminders'; hint?: string }) {
  const { t } = useTranslation()
  const label = t(`settings:${words}`)
  const hint = ownHint ?? t(`settings:${words}Hint`)
  const noun = t(`settings:${words}Noun`)
  const client = useQueryClient()
  const [on, setOn] = useState<boolean | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setState('loading')
    void (async () => {
      const { client } = await getSettingsAccount(userId, () => !cancelled)
      const { data, error } = await client.from('notification_settings').select(column)
        .eq('user_id', userId).maybeSingle()
      if (error) throw error
      if (cancelled) return
      setOn((data as Record<SwitchColumn, boolean> | null)?.[column] ?? true)
      setState('ready')
    })().catch(() => { if (!cancelled) setState('error') })
    return () => { cancelled = true }
  }, [userId, column, attempt])

  const toggle = async () => {
    if (on === null || saving) return
    const next = !on
    setSaving(true)
    try {
      const { client: account } = await getSettingsAccount(userId, () => true)
      const { data, error } = await account.from('notification_settings')
        .upsert({ user_id: userId, [column]: next } as { user_id: string } & Partial<Record<SwitchColumn, boolean>>, { onConflict: 'user_id' })
        .select(column).single()
      if (error || (data as Record<SwitchColumn, boolean> | null)?.[column] !== next) throw error ?? new Error('Setting was not confirmed')
      setOn(next)
      // Home's Needs you and the bell read the same row (TRAK-262).
      void client.invalidateQueries({ queryKey: ['coach', userId] })
      // TRAK-765: the player's Profile shows On or Off beside Notifications.
      void client.invalidateQueries({ queryKey: remindersKey(userId, column) })
      toast.success(next ? t('settings:switchOn', { label }) : t('settings:switchOff', { label }))
    } catch {
      toast.error(t('settings:switchSaveError', { noun, label }))
    } finally {
      setSaving(false)
    }
  }

  if (state === 'loading') return <p role="status" className="py-3.5 text-sm text-muted-foreground">{t('common:loading')}</p>
  if (state === 'error') {
    return (
      <div role="alert" className="py-3.5 text-sm text-muted-foreground">
        <p>{t('settings:switchLoadError', { noun, label })}</p>
        <button onClick={() => setAttempt(value => value + 1)} className="mt-2 text-primary">{t('common:retry')}</button>
      </div>
    )
  }
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="grid gap-1">
        <span className="text-sm text-ink">{label}</span>
        <span className="text-xs text-ink-3">{hint}</span>
      </div>
      <button
        role="switch"
        aria-checked={!!on}
        aria-label={label}
        disabled={saving}
        onClick={toggle}
        className="relative flex-none rounded-full transition-colors"
        style={{ width: 40, height: 24, background: on ? 'rgb(var(--t-brand))' : 'rgb(var(--t-raised))' }}
      >
        <span
          className="absolute top-[3px] rounded-full transition-all"
          style={{ width: 18, height: 18, left: on ? 19 : 3, background: on ? 'rgb(var(--t-ground))' : 'rgb(var(--t-ink) / 0.7)' }}
        />
      </button>
    </div>
  )
}
