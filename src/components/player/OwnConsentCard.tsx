import { useEffect, useId, useRef, useState } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { ownConsentNoticeVersion, ownConsentText } from '@/lib/consent'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { Button } from '@/components/arc/button/button'
import { ConsentSurface } from '@/components/trak/ConsentSurface'

/* TRAK-177 (Imad, 15 Oct): at an academy whose consent age is 15, a player
   aged 15–17 decides for themselves; no guardian is needed. "I don't agree"
   records the refusal, so Trak keeps nothing new about them (the database
   decides, through player_consent_required). */
export function OwnConsentCard({ turned, onChange }: { turned: boolean; onChange: () => void }) {
  const { t } = useTranslation()
  const checkId = useId()
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'agreed' | 'declined' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // TRAK-182 (Imad's 6a): a bar first; Approve and Details open the panel with
  // the text that is stored and the "choosing for myself" box (#300's review).
  const [face, setFace] = useState<'bar' | 'details'>('bar')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (face === 'details') heading.current?.focus({ preventScroll: true }) }, [face])

  async function choose(agree: boolean) {
    setBusy(true); setError(null)
    const { error } = agree
      ? await supabase.rpc('give_my_consent', { p_notice_version: ownConsentNoticeVersion(), p_consent_text: ownConsentText() })
      : await supabase.rpc('withdraw_my_consent')
    setBusy(false)
    if (error) { setError(refusalText(error.message)); return }
    setDone(agree ? 'agreed' : 'declined')
    onChange()
  }

  const font = { fontFamily: 'var(--t-font)' }
  if (done) return (
    <div role="status" className="rounded-xl border border-primary/30 bg-primary/10 p-4 my-4 text-[13px] text-ink" style={font}>
      {t(done === 'agreed' ? 'consent:ownAgreed' : 'consent:ownDeclined')}
    </div>
  )
  const whose = t(turned ? 'consent:ownWhoseTurned' : 'consent:ownWhose')
  return (
    <ConsentSurface face={face} labelledBy={`${checkId}-h`} aboveNav>
      {face === 'bar' ? <>
        <p id={`${checkId}-h`} className="text-[16px] font-medium text-ink" style={font}>{t('consent:ownBarTitle')}</p>
        <p className="text-[13px] text-ink-2 mt-1" style={font}>{whose}</p>
        <div className="flex gap-2 mt-4">
          <Button size="lg" className="flex-1" onClick={() => setFace('details')}>{t('consent:approve')}</Button>
          <Button size="lg" variant="secondary" className="flex-1" loading={busy} onClick={() => { void choose(false) }}>{t('consent:reject')}</Button>
          <Button size="lg" variant="ghost" onClick={() => setFace('details')}>{t('consent:details')}</Button>
        </div>
      </> : <div style={font} onKeyDown={event => { if (event.key === 'Escape') setFace('bar') }}>
        <h2 id={`${checkId}-h`} ref={heading} tabIndex={-1} className="text-[17px] font-medium text-ink outline-none">{t('consent:ownTitle')}</h2>
        <p className="text-[13px] text-ink-2 mt-2">{whose}</p>
        <p className="text-[13px] text-ink mt-3 leading-relaxed">{ownConsentText()}</p>
        <label htmlFor={checkId} className="flex items-start gap-2 mt-3 text-[13px] text-ink">
          <input id={checkId} type="checkbox" checked={understood} onChange={e => setUnderstood(e.target.checked)} className="mt-0.5 h-4 w-4" />
          {t('consent:ownUnderstand')}
        </label>
        <div className="flex gap-2 mt-4">
          <Button size="lg" className="flex-1" disabled={!understood} loading={busy} onClick={() => { void choose(true) }}>{t('consent:approve')}</Button>
          <Button size="lg" variant="secondary" className="flex-1" disabled={busy} onClick={() => { void choose(false) }}>{t('consent:reject')}</Button>
        </div>
      </div>}
      {error && <p role="alert" className="text-[12px] text-destructive mt-2">{error}</p>}
    </ConsentSurface>
  )
}

/** Under the consent age, until a parent approves. Home's, today's and the player frame's (TRAK-698). */
export function WaitingForParent() {
  const { t } = useTranslation()
  const font = { fontFamily: 'var(--t-font)' }
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 my-4">
      <p className="text-[13px] text-ink" style={font}>
        {t('consent:waitingParent')}
      </p>
      <p className="text-[12px] text-ink-2 mt-1 leading-relaxed" style={font}>
        {t('consent:waitingParentText')}
      </p>
    </div>
  )
}

/* Settings: a player who decides for themselves can withdraw (TRAK-177). The
   open-session watcher then drops coach content, as for a guardian withdrawal. */
export function OwnConsentSettings({ Section }: { Section: (props: { label: string; children: React.ReactNode }) => JSX.Element }) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<{ age?: number | null; consent_age?: number; threshold?: number; own_choice?: boolean | null } | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [withdrawn, setWithdrawn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    void supabase.rpc('my_consent_status' as never).then(({ data }) => { if (!cancelled) setStatus(data as typeof status) })
    return () => { cancelled = true }
  }, [])
  const decides = status?.age != null && status.consent_age != null && status.age >= status.consent_age && status.age < (status.threshold ?? 18)
  if (!decides || (status?.own_choice !== true && !withdrawn)) return null

  async function withdraw() {
    setError(null)
    const { error } = await supabase.rpc('withdraw_my_consent')
    if (error) { setError(refusalText(error.message)); return }
    setWithdrawn(true)
  }
  const text = 'text-[12px] text-ink-2 leading-relaxed'
  return (
    <Section label={t('consent:ownTitle')}>
      {withdrawn ? <p role="status" className={text}>{t('consent:ownWithdrawnNote')}</p>
        : <>
          <p className={text}>{t('consent:ownAgreedNote')}</p>
          {confirming ? <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => { void withdraw() }} className="min-h-11 px-4 rounded-lg border border-destructive text-sm text-destructive">{t('consent:ownYesWithdraw')}</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 px-4 rounded-lg border border-border text-sm text-ink">{t('common:cancel')}</button>
          </div> : <button type="button" onClick={() => setConfirming(true)} className="min-h-11 px-4 mt-3 rounded-lg border border-border text-sm text-ink">{t('consent:ownWithdraw')}</button>}
        </>}
      {error && <p role="alert" className="text-[12px] text-destructive mt-2">{error}</p>}
    </Section>
  )
}
