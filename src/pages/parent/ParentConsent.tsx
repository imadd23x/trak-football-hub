import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ClipboardCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, NavBar } from '@/components/trak'
import { FamilyPage } from '@/components/trak/FamilyPage'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Switch } from '@/components/arc/switch/switch'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { ConsentSurface } from '@/components/trak/ConsentSurface'
import {
  fetchAwaitingConsent,
  fetchRosterAwaitingConsent,
  recordParentApproval,
  recordRosterApproval,
  requestChildInvitation,
  fetchMyChildLogins,
} from '@/lib/parent-consent'
import { ChildLoginCard } from '@/components/parent/ChildLoginCard'
import { ConsentOutline } from '@/components/parent/ParentOutlines'
import { FamilySelect } from '@/components/parent/ParentFamily'
import type { ChildLoginState } from '@/lib/child-login'
import {
  CONSENT_PURPOSES,
  consentStatement,
  purposeDetail,
  purposeLabel,
  type ConsentPurposeKey,
} from '@/lib/consent'
import { i18n, useTranslation } from '@/lib/i18n'
import { IconButton } from '@/components/trak/standard'
import { LoadAlert } from '@/components/trak/LoadError'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* One list for both kinds of waiting child. 'roster' is a child the academy
   rostered who has no account yet (TRAK-11 phase 1): the name is a first name,
   and approving also asks Trak to email them their invitation (phase 3). */
interface WaitingChild {
  key: string
  kind: 'account' | 'roster'
  id: string
  full_name: string
  age_years: number
}

interface ChildInvitation {
  rosterChildId: string
  name: string
  state: 'sending' | 'sent' | 'failed'
}

interface ApprovalDraft {
  childId: string
  relationship: 'parent' | 'legal_guardian'
  optional: Partial<Record<ConsentPurposeKey, boolean>>
}

/**
 * Existing parent approval journey. Server policy determines which records
 * require approval; this screen retains the current notice and purpose choices.
 *
 * Keep these properties when evolving the academy-specific consent flow:
 *   - separate choices, never one bundled yes
 *   - optional choices default to off, and are not pre-ticked
 *   - the exact wording shown is what gets stored, so a past consent can be
 *     reconstructed against the text the parent actually read
 */
/** Iconly's Info square (Imad, 16 Oct): the folded bar's reopen button, in place of Arc's cookie. */
function InfoIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" clipRule="evenodd" d="M18.6963 19.696C19.9193 18.473 20.5002 16.4268 20.5002 12.9999C20.5002 9.57301 19.9193 7.52684 18.6963 6.30386C17.4733 5.08089 15.4271 4.49991 12.0002 4.49991C8.57334 4.49991 6.52717 5.08089 5.3042 6.30386C4.08123 7.52684 3.50024 9.57301 3.50024 12.9999C3.50024 16.4268 4.08123 18.473 5.3042 19.696C6.52717 20.9189 8.57334 21.4999 12.0002 21.4999C15.4271 21.4999 17.4733 20.9189 18.6963 19.696ZM19.7569 20.7566C18.0892 22.4244 15.5103 22.9999 12.0002 22.9999C8.49015 22.9999 5.91132 22.4244 4.24354 20.7566C2.57576 19.0888 2.00024 16.51 2.00024 12.9999C2.00024 9.48981 2.57576 6.91098 4.24354 5.2432C5.91132 3.57543 8.49015 2.99991 12.0002 2.99991C15.5103 2.99991 18.0892 3.57543 19.7569 5.2432C21.4247 6.91098 22.0002 9.48981 22.0002 12.9999C22.0002 16.51 21.4247 19.0888 19.7569 20.7566Z" />
      <path fillRule="evenodd" clipRule="evenodd" d="M12.0002 17.645C11.586 17.645 11.2502 17.3092 11.2502 16.895V13C11.2502 12.5858 11.586 12.25 12.0002 12.25C12.4145 12.25 12.7502 12.5858 12.7502 13V16.895C12.7502 17.3092 12.4145 17.645 12.0002 17.645Z" />
      <path fillRule="evenodd" clipRule="evenodd" d="M12.7546 9.5C12.7546 9.91421 12.4189 10.25 12.0046 10.25H11.9956C11.5814 10.25 11.2456 9.91421 11.2456 9.5C11.2456 9.08579 11.5814 8.75 11.9956 8.75H12.0046C12.4189 8.75 12.7546 9.08579 12.7546 9.5Z" />
    </svg>
  )
}

/* TRAK-182 (Imad, 16 Oct): `embedded` is the same approval on parent Home, as
   Arc's cookie bar: no page of its own, no lime banner. It shows only while a
   child still needs this guardian's approval; once approved it is gone, and it
   comes back only if consent is withdrawn (the child needs approval again).
   The standalone page stays for the sign-up path and child logins. */
function ParentConsentAccount({ parentId, embedded = false }: { parentId: string; embedded?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const client = useQueryClient()
  // From Home: after a roster approval, open that child's login here (TRAK-84).
  const openLogin = useRef<string | null>((location.state as { openLogin?: string } | null)?.openLogin ?? null)
  const [children, setChildren] = useState<WaitingChild[]>([])
  const [invitation, setInvitation] = useState<ChildInvitation | null>(null)
  const [logins, setLogins] = useState<ChildLoginState[]>([])
  const [loginChild, setLoginChild] = useState<ChildLoginState | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [savedFor, setSavedFor] = useState<string | null>(null)
  const [draft, setDraft] = useState<ApprovalDraft | null>(null)
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null)
  const mounted = useRef(false)
  const reading = useRef<AbortController | null>(null)
  const writing = useRef<AbortController | null>(null)
  const submittingNow = useRef(false)
  const finishAfterRefresh = useRef(false)

  const load = useCallback(async () => {
    reading.current?.abort()
    const request = new AbortController()
    reading.current = request
    setLoading(true)
    setLoadError(null)
    try {
      const [accounts, roster, childLogins] = await Promise.all([
        fetchAwaitingConsent(request.signal),
        fetchRosterAwaitingConsent(request.signal),
        fetchMyChildLogins(request.signal),
      ])
      if (!mounted.current || reading.current !== request) return
      const pending: WaitingChild[] = [
        ...accounts.map(c => ({ key: c.player_user_id, kind: 'account' as const, id: c.player_user_id, full_name: c.full_name, age_years: c.age_years })),
        ...roster.map(c => ({ key: c.roster_child_id, kind: 'roster' as const, id: c.roster_child_id, full_name: c.first_name, age_years: c.age_years })),
      ]
      setChildren(pending)
      setLogins(childLogins)
      setLoading(false)
      if (openLogin.current) {
        const login = childLogins.find(item => item.roster_child_id === openLogin.current)
        openLogin.current = null
        if (login) setLoginChild(login)
      }
      // A successful refresh, not a stale pre-save count, determines completion.
      if (finishAfterRefresh.current && pending.length === 0 && childLogins.length === 0) {
        finishAfterRefresh.current = false
        if (!embedded) navigate('/parent/home', { replace: true })
      }
    } catch {
      if (!mounted.current || reading.current !== request || request.signal.aborted) return
      setLoadError(i18n.t('consent:loadFailed'))
      setLoading(false)
    }
  }, [navigate, embedded])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
      reading.current?.abort()
      writing.current?.abort()
    }
  }, [load])

  // On Home (Kostas's and Tarek's #329 review): Reject moves on to the next waiting
  // child, so each sibling is asked on their own; the bar folds only once every
  // child has been put off, and the folded button starts again from the first.
  const [skipped, setSkipped] = useState<string[]>([])
  const asking = embedded ? children.filter(item => !skipped.includes(item.key)) : children
  const child = asking.find(item => item.key === selectedChildId) ?? asking[0] ?? children[0] ?? null
  const folded = embedded && children.length > 0 && asking.length === 0
  const currentDraft: ApprovalDraft = draft?.childId === child?.key && draft
    ? draft
    : { childId: child?.key ?? '', relationship: 'parent', optional: {} }
  const { relationship, optional } = currentDraft
  // TRAK-182: the bar, its Details panel, or the note after Reject (the page).
  const [face, setFace] = useState<'bar' | 'details' | 'rejected'>('bar')
  const reject = () => { if (!embedded) setFace('rejected'); else if (child) setSkipped(keys => [...keys, child.key]) }
  // On Home, once the bar is finished, Home re-reads; with nothing waiting, its gate removes the bar.
  const settle = () => { if (embedded) void client.invalidateQueries({ queryKey: ['parent', parentId] }) }
  const panelHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (face === 'details') panelHeading.current?.focus({ preventScroll: true }) }, [face])
  // The next child starts at the bar; the same child keeps its panel across a retry.
  const faceFor = useRef(child?.key)
  if (faceFor.current !== child?.key) { faceFor.current = child?.key; if (face !== 'bar') setFace('bar') }
  const updateDraft = (change: Partial<Omit<ApprovalDraft, 'childId'>>) => {
    setDraft({ ...currentDraft, ...change })
  }

  const inviteChild = async (rosterChildId: string, name: string) => {
    setInvitation({ rosterChildId, name, state: 'sending' })
    const sent = await requestChildInvitation(parentId, rosterChildId, new AbortController().signal).catch(() => false)
    if (mounted.current) setInvitation({ rosterChildId, name, state: sent ? 'sent' : 'failed' })
  }

  const handleSubmit = async () => {
    if (!child || submittingNow.current) return
    submittingNow.current = true
    const request = new AbortController()
    writing.current = request
    setSubmitting(true)
    setSavedFor(null)
    try {
      // Exactly the sentence shown beside Approve (TRAK-182).
      const statement = consentStatement(child.full_name.split(' ')[0])
      const purposes = CONSENT_PURPOSES.reduce<Record<ConsentPurposeKey, boolean>>((acc, purpose) => {
        acc[purpose.key] = purpose.required || Boolean(optional[purpose.key])
        return acc
      }, {} as Record<ConsentPurposeKey, boolean>)
      if (child.kind === 'account') {
        await recordParentApproval(parentId, { playerUserId: child.id, relationship, purposes, statement }, request.signal)
      } else {
        await recordRosterApproval(parentId, { rosterChildId: child.id, relationship, purposes, statement }, request.signal)
      }
      if (!mounted.current || request.signal.aborted) return
      setSavedFor(child.full_name)
      setDraft(null)
      // On Home the bar may fold or move on at once (Kostas, #329), so say it where it can't be missed.
      if (embedded) toast.success(t('consent:savedFor', { name: child.full_name }))
      // An account child is linked now: Home's own reads (children, pending) catch up.
      // A roster child's invitation note stays up until Done, so Home waits for that.
      if (child.kind === 'account') settle()
      if (child.kind === 'roster') {
        // Re-read after approval. A failed check never falls through to mail.
        const childLogins = await fetchMyChildLogins(request.signal)
        if (!mounted.current || request.signal.aborted) return
        const login = childLogins.find(item => item.roster_child_id === child.id)
        if (login && embedded) { navigate('/parent/consent', { state: { openLogin: child.id } }); return }
        if (login) setLoginChild(login)
        else void inviteChild(child.id, child.full_name)
      } else {
        finishAfterRefresh.current = true
      }
      await load()
    } catch {
      if (!mounted.current || request.signal.aborted) return
      // A lost/invalid response does not prove that the server rejected the
      // write. Recheck authoritative state before offering another submission.
      finishAfterRefresh.current = false
      setLoadError(i18n.t('consent:saveUnconfirmed'))
      setLoading(false)
    } finally {
      submittingNow.current = false
      if (writing.current === request) writing.current = null
      if (mounted.current) setSubmitting(false)
    }
  }

  if (loginChild) return <MobileShell><ChildLoginCard key={loginChild.roster_child_id} parentId={parentId} child={loginChild}
    onContinue={() => { setLoginChild(null); navigate('/parent/home') }} /></MobileShell>

  if (invitation) {
    const { name, state } = invitation
    if (embedded) return (
      <ConsentSurface face="invitation" labelledBy="consent-title" aboveNav>
        <p id="consent-title" role="status" className="text-body text-ink">
          {t(state === 'sent' ? 'consent:inviteSent' : state === 'sending' ? 'consent:inviteSending' : 'consent:inviteFailed', { name })}
        </p>
        <p className="text-meta text-ink-2 mt-1">{t('consent:inviteSavedShort', { name })}</p>
        <div className="flex gap-2 mt-4">
          <ArcButton size="lg" variant="secondary" className="flex-1" disabled={state === 'sending'}
            onClick={() => { void inviteChild(invitation.rosterChildId, name) }}>{t('consent:sendAgain')}</ArcButton>
          <ArcButton size="lg" className="flex-1" onClick={() => { setInvitation(null); settle() }}>{t('common:done')}</ArcButton>
        </div>
      </ConsentSurface>
    )
    return (
      <MobileShell>
        <div className="p-6 flex flex-col gap-3">
          <p role="status" className="text-caption text-foreground">
            {t(state === 'sent' ? 'consent:inviteSent' : state === 'sending' ? 'consent:inviteSending' : 'consent:inviteFailed', { name })}
          </p>
          <p className="text-note text-muted-foreground">
            {t('consent:inviteSavedLong', { name })}
          </p>
          <ArcButton className="arc" variant="secondary" disabled={state === 'sending'}
            onClick={() => { void inviteChild(invitation.rosterChildId, name) }}>{t('consent:sendAgain')}</ArcButton>
          <ArcButton className="arc" onClick={() => { if (children.length) setInvitation(null); else navigate('/parent/home') }}>
            {children.length ? t('consent:approveNext') : t('consent:goHome')}
          </ArcButton>
        </div>
      </MobileShell>
    )
  }

  // On Home: nothing while loading, and nothing once no child is waiting.
  if (embedded && (loading || !child) && !loadError) return null

  if (loadError && embedded) return (
    <ConsentSurface face="error" labelledBy="consent-title" aboveNav>
      {savedFor && <p role="status" className="text-meta text-ink-2 mb-1">{t('consent:savedFor', { name: savedFor })}</p>}
      <p id="consent-title" role="alert" className="text-body text-ink">{loadError}</p>
      <ArcButton size="lg" variant="secondary" className="w-full mt-4" onClick={() => { void load() }}>{t('common:retry')}</ArcButton>
    </ConsentSurface>
  )

  if (loading) return <ConsentLoading />

  if (loadError) {
    return (
      <MobileShell>
        <div className="p-6">
          {savedFor && <p role="status" className="text-caption text-foreground mb-2">{t('consent:savedFor', { name: savedFor })}</p>}
          <LoadAlert title={loadError} onRetry={() => { void load() }} />
        </div>
      </MobileShell>
    )
  }

  if (logins.length > 0 && !child) return <MobileShell><div className="p-6 flex flex-col gap-4">
    <h1 className="text-card text-foreground">{t('consent:loginsTitle')}</h1>
    {/* TRAK-985: one orange button, for the first child still to do. */}
    {logins.map((item, index) => <ArcButton className="arc" variant={index ? 'secondary' : 'primary'} key={item.roster_child_id} onClick={() => setLoginChild(item)}>
      {t(item.ready ? 'consent:viewLogin' : 'consent:createLogin', { name: item.first_name })}
    </ArcButton>)}
  </div></MobileShell>

  // TRAK-897: a parent page like the others: the title, the usual text sizes, and the tab bar on a phone.
  if (!child) {
    return (
      <MobileShell width="wide">
        <div className="pb-28">
          <FamilyPage title={t('consent:approvalsTitle')} from={{ label: t('nav:home'), href: '/parent/home' }}>
            <EmptyState className="arc" icon={<ClipboardCheck size={24} strokeWidth={1.5} />} title={t('consent:nothingTitle')} description={t('consent:nothingText')}
              action={<ArcButton variant="secondary" onClick={() => navigate('/parent/home')}>{t('consent:goHome')}</ArcButton>} />
          </FamilyPage>
        </div>
        <NavBar role="parent" activeTab="/parent/home" onNavigate={navigate} />
      </MobileShell>
    )
  }

  const firstName = child.full_name.split(' ')[0]
  if (folded) return (
    <ConsentSurface face="chip" chip aboveNav={embedded}>
      <IconButton label={children.length > 1 ? t('consent:reviewApprovals') : t('consent:reviewApproval', { name: firstName })} aria-haspopup="dialog"
        onClick={() => { setSkipped([]); setFace('bar') }} className="size-full text-ink">
        <InfoIcon />
      </IconButton>
    </ConsentSurface>
  )

  /* TRAK-182 (Imad's 6a wording, 15 Oct). Approve and Details both open the
     panel: the relationship is chosen and the statement read there, before
     the approval that stores them. Reject records nothing; the child stays
     waiting and the coach sees "waiting for a parent". */
  const picker = children.length > 1 && (
    <div>
      <label htmlFor="approval-child" className="block text-caption text-muted-foreground mb-2">{t('consent:childToApprove')}</label>
      <FamilySelect id="approval-child" value={child.key} disabled={submitting}
        onChange={event => {
          if (submittingNow.current) return
          setSelectedChildId(event.target.value)
          setDraft(null)
          setSavedFor(null)
          setFace('bar')
        }}>
        {children.map(item => (
          <option key={item.key} value={item.key}>{t('consent:childOption', { name: item.full_name, age: item.age_years })}</option>
        ))}
      </FamilySelect>
    </div>
  )

  const surface = (
      <ConsentSurface face={face} labelledBy="consent-title" aboveNav={embedded}>
        {face === 'bar' ? <>
          {embedded && children.length > 1 && <p className="text-meta text-ink-2 mb-1">{t('consent:waitingCount', { index: children.indexOf(child) + 1, count: children.length })}</p>}
          <p id="consent-title" className="text-body font-medium text-ink">{t('consent:barTitle', { name: firstName })}</p>
          <p className="text-caption text-ink-2 mt-1">{t('consent:barText')}</p>
          <div className="flex gap-2 mt-4">
            <ArcButton size="lg" className="flex-1" onClick={() => setFace('details')}>{t('consent:approve')}</ArcButton>
            <ArcButton size="lg" variant="secondary" className="flex-1" onClick={reject}>{t('consent:reject')}</ArcButton>
            <ArcButton size="lg" variant="ghost" onClick={() => setFace('details')}>{t('consent:details')}</ArcButton>
          </div>
        </> : face === 'details' ? <div onKeyDown={event => { if (event.key === 'Escape') setFace('bar') }}>
          {/* Focus moves into the panel as it opens, so keyboards and screen readers follow it, and Escape works. */}
          {/* Imad, 16 Oct: a way back, as Arc's panel has. */}
          <div className="flex items-start justify-between gap-3">
            <h2 id="consent-title" tabIndex={-1} ref={panelHeading}
              className={`${SECTION_LABEL} outline-none`}>{t('consent:panelTitle', { name: firstName })}</h2>
            <IconButton label={t('consent:closeDetails')} disabled={submitting} onClick={() => setFace('bar')} className="-my-2 -mr-3">
              <X size={16} aria-hidden="true" />
            </IconButton>
          </div>
          {/* Locked while the approval saves, so the stored choices are the ones on screen. */}
          <fieldset disabled={submitting} className="contents">
          <div className="mt-4">
            <p className="text-meta text-ink-2 mb-2">{t('consent:youAre', { name: firstName })}</p>
            <SegmentedControl label={t('consent:relationship', { name: firstName })} value={relationship}
              onValueChange={value => updateDraft({ relationship: value as ApprovalDraft['relationship'] })}
              options={[{ value: 'parent', label: t('consent:parent') }, { value: 'legal_guardian', label: t('consent:legalGuardian') }]} />
          </div>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {CONSENT_PURPOSES.map(purpose => (
              <li key={purpose.key} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <p id={`purpose-${purpose.key}`} className="text-body text-ink">{purposeLabel(purpose.key)}</p>
                  {purpose.required
                    ? <span className="text-note text-ink-2">{t('consent:alwaysOn')}</span>
                    : <Switch aria-labelledby={`purpose-${purpose.key}`} checked={Boolean(optional[purpose.key])} disabled={submitting}
                        onCheckedChange={checked => updateDraft({ optional: { ...optional, [purpose.key]: checked } })} />}
                </div>
                <p className="text-meta text-ink-2 mt-1">{purposeDetail(purpose.key, firstName)}</p>
              </li>
            ))}
          </ul>
          </fieldset>
          <p className="text-note text-ink-2 mt-3 leading-relaxed">{consentStatement(firstName)}</p>
          <div className="flex gap-2 mt-4">
            <ArcButton size="lg" className="flex-1" loading={submitting} onClick={() => { void handleSubmit() }}>{t('consent:approve')}</ArcButton>
            <ArcButton size="lg" variant="secondary" className="flex-1" disabled={submitting} onClick={reject}>{t('consent:reject')}</ArcButton>
          </div>
        </div> : <>
          <p id="consent-title" role="status" className="text-body text-ink">
            {t('consent:rejected', { name: firstName })}
          </p>
          <div className="flex gap-2 mt-4">
            <ArcButton size="lg" className="flex-1" onClick={() => navigate('/parent/home')}>{t('consent:goHome')}</ArcButton>
            <ArcButton size="lg" variant="secondary" className="flex-1" onClick={() => setFace('bar')}>{t('consent:reviewAgain')}</ArcButton>
          </div>
        </>}
      </ConsentSurface>
  )
  if (embedded) return surface

  return (
    <MobileShell>
      <div className="px-6 py-8 flex flex-col gap-5">
        {savedFor && <p role="status" className="text-caption text-muted-foreground">{t('consent:savedFor', { name: savedFor })}</p>}
        {picker}
        <div>
          <h1 className="text-title text-foreground mb-2 break-words">{t('consent:pageTitle', { name: child.full_name })}</h1>
          <p className="text-caption text-muted-foreground">{t('consent:pageText', { name: firstName })}</p>
        </div>
      </div>

      {surface}
    </MobileShell>
  )
}

/** TRAK-990: before it's known whether a child waits on this guardian. */
function ConsentLoading() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <MobileShell width="wide">
    <div className="pb-28"><ConsentOutline from={{ label: t('nav:home'), href: '/parent/home' }} /></div>
    <NavBar role="parent" activeTab="/parent/home" onNavigate={navigate} />
  </MobileShell>
}

/** Parent Home's approval bar (TRAK-182): only while a child waits on this guardian. */
export function ParentConsentBar({ parentId }: { parentId: string }) {
  return <ParentConsentAccount key={parentId} parentId={parentId} embedded />
}

export default function ParentConsent() {
  const { user } = useAuth()
  // Account changes remount the state machine; token refreshes do not erase
  // the current parent's choices. Old promises retain an unmounted instance.
  return user
    ? <ParentConsentAccount key={user.id} parentId={user.id} />
    : <ConsentLoading />
}
