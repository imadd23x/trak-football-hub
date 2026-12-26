import { useId, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Palette, UserRound, Users } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell } from '@/components/trak'
import { useFamilyAcademy, useFrameTrail } from '@/components/trak/FamilyFrame'
import { Arriving } from '@/components/trak/Outline'
import { SettingsOutline } from '@/components/trak/FamilyOutlines'
import { PersonCard, SettingsCard, SettingsList, openedItem, type SettingsItem } from '@/components/trak/SettingsList'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { EditIcon } from '@/components/trak/IconAction'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { SettingsRow, SettingsRows } from '@/components/arc/blocks/settings-page/settings-page'
import { ParentInviteCard } from '@/components/player/ParentInviteCard'
import { usePlayerPeople } from '@/components/player/WhoCanSee'
import { useSettingsItems } from '@/pages/Settings'
import { seasonYears, useMySeason } from '@/lib/my-season'
import { rosterSquad } from '@/lib/roster-squad'
import { playerShirtKey } from '@/lib/player-shirt'
import { PLAYER_PALETTES, setPlayerPalette, setPlayerTheme, usePlayerPalette, usePlayerTheme, type PlayerPalette } from '@/lib/player-theme'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useLanguage } from '@/lib/i18n'
import { CARD_EDGE, RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* The player's Settings inside the player frame, at /player/profile (TRAK-703, TRAK-735, TRAK-765). Since TRAK-992 it
   is the one Settings design (SettingsList): the player's card, then the rows, each on its own page on a phone
   (/player/profile/<row>) and beside the list on a laptop. One column on every screen (L13).
   - Your details: name, position and squad are read only (the roster owns the name, TRAK-103; the coach sets position
     and squad, TRAK-437/674). The shirt number is the player's own until the coach puts one on the roster (#928).
   - Your parent only says whether one is linked; with none, the invite card sits above the rows.
   - Appearance: the theme and Dark or Light, kept on this device.
   - Language, Notifications, Calendar, How Trak works and Account are every role's (useSettingsItems). A child's
     username login gets no email, so no Notifications row (TRAK-136).
   Who can see your Trak is part of How Trak works (WhoCanSee). */

type Squad = { squad: string | null; rosterShirt: number | null; ownShirt: number | null }

export default function PlayerFrameProfile() {
  const { user } = useAuth()
  return user ? <PlayerSettings userId={user.id} /> : null
}

/** The frame's header names an opened row and leads back to Settings. */
function Trail({ title }: { title: string }) {
  useFrameTrail(title, '/player/profile')
  return null
}

function PlayerSettings({ userId }: { userId: string }) {
  const { t } = useLanguage()
  const { profile } = useAuth()
  const { page } = useParams()
  const wide = useSideMenuScreen()
  const academy = useFamilyAcademy('player')
  // TRAK-437: the position the coach set, nothing if none.
  const plan = useMySeason().data
  const { coaches, parents } = usePlayerPeople(userId)
  // TRAK-674: the squad the coach put the player in, never the sign-up copy; the shirt on the roster wins over his own.
  const { data: squad, isError: noSquad } = useQuery({
    queryKey: ['player-profile', 'squad', userId],
    queryFn: async ({ signal }): Promise<Squad> => {
      const [roster, details] = await Promise.all([
        supabase.from('squad_players').select('age_group, status, shirt_number').eq('linked_player_id', userId).abortSignal(signal),
        supabase.from('player_details').select('shirt_number').eq('user_id', userId).abortSignal(signal).maybeSingle(),
      ])
      if (roster.error) throw roster.error
      if (details.error) throw details.error
      const rosterShirt = roster.data.find(row => row.status === 'active' && row.shirt_number != null)?.shirt_number ?? null
      return { squad: rosterSquad(roster.data), rosterShirt, ownShirt: details.data?.shirt_number ?? null }
    },
  })
  // TRAK-1026: a shirt number being typed. Kept here, over SettingsList, whose phone and laptop are two layouts.
  const [shirtDraft, setShirtDraft] = useState<string | null>(null)
  const palette = usePlayerPalette()
  const mode = usePlayerTheme()
  // Every role's rows after Your details; the player's own details replace the shared ones.
  const shared = useSettingsItems(userId).items.slice(1)
  const name = profile?.full_name || ''
  const position = plan?.position
  const items: SettingsItem[] = [
    {
      id: 'details', label: t('common:yourDetails'), icon: UserRound,
      content: <SettingsCard><SettingsRows>
        <SettingsRow label={t('settings:name')}>{name || '—'}</SettingsRow>
        <SettingsRow label={t('common:position')}>{position || '—'}</SettingsRow>
        <SettingsRow label={t('common:squad')}>{squad?.squad || '—'}</SettingsRow>
        <ShirtRow userId={userId} read={squad} draft={shirtDraft} setDraft={setShirtDraft} />
      </SettingsRows></SettingsCard>,
    },
    ...(parents ? [{ id: 'parent', label: t('common:yourParent'), icon: Users,
      value: parents.length ? <StatusPill tone="done" size="sm">{t('common:linked')}</StatusPill> : t('common:notConnected') }] : []),
    {
      id: 'appearance', label: t('common:appearance'), icon: Palette,
      value: `${t(`common:${PALETTE_WORDS[palette].name}`)}, ${t(mode === 'light' ? 'common:themeLight' : 'common:themeDark')}`,
      content: <><ThemeChoice /><DarkOrLight /></>,
    },
    ...shared,
  ]
  const opened = openedItem(items, page)
  if (page !== undefined && !opened) return <Navigate to="/player/profile" replace />
  const shirt = squad ? squad.rosterShirt ?? squad.ownShirt : noSquad ? null : undefined
  const where = [academy?.name, coaches.length ? t('common:coachNamed', { name: coaches.join(', ') }) : null, plan ? seasonYears(plan) : null].filter(Boolean).join(', ')
  return <MobileShell width="page">
    {opened && <Trail title={opened.label} />}
    <div className="arc mx-auto w-full max-w-[860px] pb-4 laptop:pt-6"><Arriving outline={<SettingsOutline opened={page !== undefined} />}><div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {(!opened || wide) && <>
        <PersonCard name={name} lines={[[position, squad?.squad].filter(Boolean).join(', '), where]}
          mark={<Link to="/player/card" aria-label={t('nav:myCard')} className="flex-none rounded-xl"><ShirtBadge shirt={shirt} name={name || '?'} large /></Link>} />
        {parents?.length === 0 && <ParentInviteCard />}
      </>}
      <SettingsList items={items} open={opened?.id} to={id => `/player/profile/${id}`} label={t('nav:settings')} />
    </div></Arriving></div>
  </MobileShell>
}

const subHeading = SECTION_LABEL

/** The shirt number: the coach's from the roster (read only), else the player's own, which he can change (1 to 99). */
function ShirtRow({ userId, read, draft, setDraft }: { userId: string; read?: Squad; draft: string | null; setDraft: (draft: string | null) => void }) {
  const { t } = useLanguage()
  const queryClient = useQueryClient()
  const formId = useId()
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const label = t('common:shirtNumber')
  if (read?.rosterShirt != null) return <SettingsRow label={label}>{t('common:shirtFromCoach', { number: read.rosterShirt })}</SettingsRow>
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
  // TRAK-455: edit is a pencil, never the word.
  if (draft === null) return <SettingsRow label={label}>
    <span className="-my-2 flex items-center gap-1">
      <span className="flex-1 laptop:flex-none">{own ?? t('common:notSet')}</span>
      <EditIcon label={`${t('common:edit')}: ${label}`} aria-controls={formId} aria-expanded={false} disabled={!read}
        onClick={() => { setError(undefined); setDraft(own == null ? '' : String(own)) }} />
    </span>
  </SettingsRow>
  return <form id={formId} className="grid gap-3 py-4" onSubmit={event => { event.preventDefault(); void save() }}>
    <Input label={label} inputMode="numeric" autoFocus value={draft} error={error} disabled={saving} maxLength={2}
      onChange={event => { setError(undefined); setDraft(event.target.value.replace(/\D/g, '')) }}
      onKeyDown={event => { if (event.key === 'Escape') setDraft(null) }} />
    <div className="flex justify-end gap-2">
      <Button type="button" size="sm" variant="secondary" disabled={saving} onClick={() => setDraft(null)}>{t('common:cancel')}</Button>
      <Button type="submit" size="sm" loading={saving}>{t('common:save')}</Button>
    </div>
  </form>
}

const PALETTE_WORDS: Record<PlayerPalette, { name: 'themeTrak' | 'themeNextgen' | 'themeHellenic' | 'themeGold'; hint: 'themeTrakHint' | 'themeNextgenHint' | 'themeHellenicHint' | 'themeGoldHint' }> = {
  trak: { name: 'themeTrak', hint: 'themeTrakHint' },
  nextgen: { name: 'themeNextgen', hint: 'themeNextgenHint' },
  hellenic: { name: 'themeHellenic', hint: 'themeHellenicHint' },
  gold: { name: 'themeGold', hint: 'themeGoldHint' },
}

/** TRAK-754: Dark or Light, under the theme. Kept on this device. */
function DarkOrLight() {
  const { t } = useLanguage()
  const label = t('settings:darkOrLight')
  return <section className="grid gap-3">
    <h3 aria-hidden="true" className={subHeading}>{label}</h3>
    <div><SegmentedControl label={label} value={usePlayerTheme()} onValueChange={value => setPlayerTheme(value === 'light' ? 'light' : 'dark')}
      options={[{ value: 'light', label: t('common:themeLight') }, { value: 'dark', label: t('common:themeDark') }]} /></div>
  </section>
}

/** The theme: four choices, each with its own colours (its light ones when Light is on), Trak first.
    Kept on this device; choosing one keeps Dark or Light (TRAK-803). */
function ThemeChoice() {
  const { t } = useLanguage()
  const palette = usePlayerPalette()
  const labelId = useId()
  return <section className="grid gap-3">
    <h3 id={labelId} className={subHeading}>{t('settings:theme')}</h3>
    <div role="radiogroup" aria-labelledby={labelId}
      className={`divide-y divide-line overflow-hidden ${CARD_EDGE} laptop:rounded-none laptop:border-0 laptop:bg-transparent`}>
        {PLAYER_PALETTES.map(option => {
          const chosen = option === palette
          return <RowButton key={option} role="radio" aria-checked={chosen} onClick={() => setPlayerPalette(option)}
            className="flex min-h-[64px] w-full items-center gap-3 px-5 py-3 text-left hover:bg-raised focus-visible:bg-raised laptop:px-0 laptop:hover:bg-transparent">
            <span data-swatch={option} aria-hidden="true" className="relative h-9 w-9 flex-none overflow-hidden rounded-lg border border-line"
              style={{ background: 'rgb(var(--sw-ground))' }}>
              <span className="absolute bottom-1 left-1 h-3 w-3 rounded-full" style={{ background: 'rgb(var(--sw-brand))' }} />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full" style={{ background: 'rgb(var(--sw-second))' }} />
            </span>
            <span className="grid flex-1 gap-0.5">
              <span className="text-body font-medium text-ink">{t(`common:${PALETTE_WORDS[option].name}`)}</span>
              <span className="text-meta text-ink-2">{t(`common:${PALETTE_WORDS[option].hint}`)}</span>
            </span>
            {chosen && <Check size={18} aria-hidden="true" className="flex-none text-brand" />}
          </RowButton>
      })}
    </div>
  </section>
}
