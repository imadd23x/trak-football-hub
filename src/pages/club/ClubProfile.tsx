import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Settings as SettingsIcon, Copy, Check } from 'lucide-react'
import { ClubShell, ClubCard, SectionLabel } from '@/components/club/ClubShell'
import { PageTitle } from '@/components/coach/PageTop'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { IconHowItWorks } from '@/components/icons/TrakIcons'
import { toast } from 'sonner'
import { useParked } from '@/components/trak/parked'
import { useTranslation } from '@/lib/i18n'
import { RowButton } from '@/components/trak/standard'

export default function ClubProfile() {
  const { t } = useTranslation()
  // TRAK-85: parked, so actions say "Coming soon" and send nothing.
  const { parked, comingSoon } = useParked()
  const { user, profile } = useAuth()
  const navigate = useNavigate()

  const [orgName, setOrgName] = useState<string | null>(null)
  const [joinCode, setJoinCode] = useState<string | null>(null)
  const [coachCount, setCoachCount] = useState(0)
  const [playerCount, setPlayerCount] = useState(0)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (user) loadOrg()
  }, [user])

  const loadOrg = async () => {
    const { data: org } = await supabase
      .from('organizations')
      .select('id, name, join_code')
      .eq('admin_user_id', user!.id)
      .maybeSingle()

    if (!org) return

    setOrgName(org.name)
    setJoinCode(org.join_code)

    // Count coaches in this org
    const { data: coaches } = await supabase
      .from('coach_details')
      .select('user_id')
    setCoachCount(coaches?.length ?? 0)

    // Count players across those coaches
    if (coaches && coaches.length > 0) {
      const coachIds = coaches.map(c => c.user_id)
      const { data: squad } = await supabase
        .from('squad_players')
        .select('id')
        .in('coach_user_id', coachIds)
      setPlayerCount(squad?.length ?? 0)
    }
  }

  const copyCode = () => {
    if (parked) return comingSoon()
    if (!joinCode) return
    navigator.clipboard.writeText(`TRK-${joinCode}`)
    setCopied(true)
    toast.success('Academy code copied')
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <ClubShell>
      {/* TRAK-982: the page title every tab page has. */}
      <PageTitle className="mb-6">{t('nav:profile')}</PageTitle>
      {/* Identity */}
      <div className="text-center mb-8 pt-2">
        <div
          className="w-[72px] h-[72px] rounded-2xl mx-auto mb-4 overflow-hidden flex items-center justify-center"
          style={{ background: 'rgb(var(--t-brand) / 0.08)', border: '1px solid rgb(var(--t-brand) / 0.18)' }}
        >
          <span className="text-card font-semibold text-primary" aria-hidden="true">
              {(profile?.full_name || '?').charAt(0).toUpperCase()}
            </span>
        </div>
        <p className="text-card"
          style={{
            fontFamily: 'var(--t-font)',
            fontWeight: 400,
            letterSpacing: '-0.02em',
            color: 'rgb(var(--t-ink))'
          }}
        >
          {profile?.full_name || '—'}
        </p>
        <span
          className="inline-flex items-center mt-2 h-5 px-2.5 rounded-full text-note"
          style={{
            fontFamily: 'var(--t-font-mono)',
            fontWeight: 500,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'rgb(var(--t-brand))',
            background: 'rgb(var(--t-brand) / 0.08)',
            border: '1px solid rgb(var(--t-brand) / 0.2)'
          }}
        >
          {t('parked:administrator')}
        </span>
      </div>

      {/* Academy Info Card */}
      {orgName && (
        <ClubCard className="p-5 mb-5">
          <SectionLabel>{t('parked:academy')}</SectionLabel>
          <div className="mt-2 text-card" style={{ fontWeight: 400, color: 'rgb(var(--t-ink))' }}>
            {orgName}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="px-3 py-2" style={{ background: 'rgb(var(--t-ground))', border: '1px solid rgb(var(--t-line))', borderRadius: 12 }}>
              <div className="text-note" style={{ fontFamily: 'var(--t-font-mono)', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgb(var(--t-ink-3))' }}>
                {t('parked:coaches')}
              </div>
              <div className="text-heading" style={{ color: 'rgb(var(--t-ink))', marginTop: 2 }}>{coachCount}</div>
            </div>
            <div className="px-3 py-2" style={{ background: 'rgb(var(--t-ground))', border: '1px solid rgb(var(--t-line))', borderRadius: 12 }}>
              <div className="text-note" style={{ fontFamily: 'var(--t-font-mono)', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'rgb(var(--t-ink-3))' }}>
                {t('parked:players')}
              </div>
              <div className="text-heading" style={{ color: 'rgb(var(--t-ink))', marginTop: 2 }}>{playerCount}</div>
            </div>
          </div>
        </ClubCard>
      )}

      {/* Academy Join Code */}
      {joinCode && (
        <ClubCard className="p-5 mb-5">
          <SectionLabel>{t('parked:joinCode')}</SectionLabel>
          <p className="mt-1 text-note" style={{ color: 'rgb(var(--t-ink-3))', lineHeight: 1.5 }}>
            {t('parked:joinCodeHint')}
          </p>
          <RowButton
            onClick={copyCode}
            className="mt-3 w-full flex items-center justify-between px-4 py-3 rounded-xl"
            style={{ background: 'rgb(var(--t-brand) / 0.06)', border: '1px solid rgb(var(--t-brand) / 0.2)' }}
          >
            <span className="text-heading" style={{ fontFamily: 'var(--t-font-mono)', fontWeight: 500, color: 'rgb(var(--t-brand))', letterSpacing: '0.08em' }}>
              TRK-{joinCode}
            </span>
            {copied
              ? <Check size={18} style={{ color: 'rgb(var(--t-success))' }} />
              : <Copy size={18} style={{ color: 'rgb(var(--t-brand) / 0.5)' }} />
            }
          </RowButton>
        </ClubCard>
      )}

      {/* Nav rows */}
      <div className="space-y-2.5 mb-8">
        <RowButton
          onClick={() => navigate('/how-it-works')}
          className="w-full flex items-center justify-between rounded-2xl p-4 text-left"
          style={{ background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgb(var(--t-brand) / 0.08)', border: '1px solid rgb(var(--t-brand) / 0.18)' }}
            >
              <IconHowItWorks size={16} color="rgb(var(--t-brand))" />
            </div>
            <div>
              <SectionLabel>{t('parked:howTrakWorks')}</SectionLabel>
              <p className="text-note text-ink-2 mt-1" style={{ fontFamily: 'var(--t-font)' }}>
                {t('parked:howTrakWorksHint')}
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>

        <RowButton
          onClick={() => navigate('/settings')}
          className="w-full flex items-center justify-between rounded-2xl p-4 text-left"
          style={{ background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgb(var(--t-raised))', border: '1px solid rgb(var(--t-line))' }}
            >
              <SettingsIcon size={16} className="text-ink-2" />
            </div>
            <div>
              <SectionLabel>{t('parked:settings')}</SectionLabel>
              <p className="text-note text-ink-2 mt-1" style={{ fontFamily: 'var(--t-font)' }}>
                {t('parked:settingsHint')}
              </p>
            </div>
          </div>
          <ChevronRight size={18} className="text-ink-3" />
        </RowButton>
      </div>

    </ClubShell>
  )
}
