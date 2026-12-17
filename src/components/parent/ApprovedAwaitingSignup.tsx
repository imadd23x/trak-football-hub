import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useApprovedAwaitingSignup } from '@/hooks/useParentData'
import { ParentLoadError } from '@/components/parent/ParentFamily'
import { ConsentButton, consentSkin } from '@/components/parent/ParentConsentWithdrawal'
import { consentRequest, withdrawRosterConsent } from '@/lib/parent-consent-withdrawal'
import { i18n, useTranslation } from '@/lib/i18n'

/* TRAK-98 (G6): a guardian approves a rostered child before the child has an
   account. Until the child signs up there is no player_parent_links row, so
   the family list can't show them. These show the guardian every child they
   approved who is still waiting, and let them withdraw that approval
   (withdraw_roster_consent). A consent withdrawn now stays withdrawn when the
   child later signs up, so no coach can record about them. */

/** Home: who is approved and still waiting to sign up. */
export function ApprovedAwaitingList() {
  const { t } = useTranslation()
  const query = useApprovedAwaitingSignup()
  if (query.isError) return <ParentLoadError message={t('consent:approvedFailed')} onRetry={() => { void query.refetch() }} />
  const children = query.data ?? []
  if (!children.length) return null
  return (
    <section aria-label={t('consent:approvedWaitingAria')} className="rounded-xl border border-border bg-card p-4 mb-4 space-y-1">
      {children.map(child => (
        <p key={child.roster_child_id} className="text-sm text-foreground">{t('consent:approvedWaiting', { name: child.first_name })}</p>
      ))}
      <p className="text-xs text-muted-foreground pt-1">{t('consent:approvedWithdrawHint')}</p>
    </section>
  )
}

type State = 'active' | 'confirm' | 'writing' | 'done' | 'write-error'

function RosterChildConsent({ parentId, rosterChildId, name, onWithdrawn, look, bare }: {
  parentId: string; rosterChildId: string; name: string; onWithdrawn: (id: string, name: string) => void; look: boolean; bare: boolean
}) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const c = consentSkin(look, bare)
  const [state, setState] = useState<State>('active')
  const current = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  useEffect(() => () => { mounted.current = false; current.current?.abort() }, [])

  const withdraw = async () => {
    if (state !== 'confirm') return
    const request = new AbortController()
    current.current = request
    setState('writing')
    try {
      await consentRequest(request, () => withdrawRosterConsent(parentId, rosterChildId, request.signal))
      if (!mounted.current) return
      setState('done')
      onWithdrawn(rosterChildId, name)
    } catch {
      if (mounted.current) setState('write-error')
    } finally {
      // A lost response can still have committed: re-read both lists either way.
      void cache.invalidateQueries({ queryKey: ['parent', parentId, 'approved-awaiting'] })
      void cache.invalidateQueries({ queryKey: ['parent', parentId, 'roster-awaiting-consent'] })
    }
  }

  return <section aria-label={t('consent:consentFor', { name })} className={c.box}>
    <h2 className={c.title}>{t('consent:consentFor', { name })}</h2>
    {state === 'active' && <>
      <p className={c.quiet}>{t('consent:approvedNoAccount', { name })}</p>
      {c.one(<ConsentButton look={look} className="min-h-11 h-auto whitespace-normal" onClick={() => setState('confirm')}>{t('consent:withdrawFor', { name })}</ConsentButton>)}
    </>}
    {(state === 'confirm' || state === 'writing') && <>
      <p className={c.text}>{t('consent:withdrawAskRoster', { name })}</p>
      <div className={c.actions}>
        <ConsentButton look={look} danger className="min-h-11 h-auto whitespace-normal border-destructive hover:bg-destructive/10" disabled={state === 'writing'} onClick={() => { void withdraw() }}>
          {state === 'writing' ? t('consent:withdrawing') : t('consent:confirmWithdrawal', { name })}
        </ConsentButton>
        <ConsentButton look={look} className="min-h-11" disabled={state === 'writing'} onClick={() => setState('active')}>{t('consent:keep')}</ConsentButton>
      </div>
    </>}
    {state === 'done' && <p role="status" className={c.text}>{t('consent:withdrawn', { name })}</p>}
    {state === 'write-error' && <>
      <p role="alert" className={c.text}>{t('consent:withdrawUnconfirmedRoster')}</p>
      {c.one(<ConsentButton look={look} className="min-h-11" onClick={() => setState('active')}>{t('consent:checkAgain')}</ConsentButton>)}
    </>}
  </section>
}

/** Profile: one withdrawal per approved child who has no account yet. */
/** `bare`: Settings' rows (TRAK-855, P13a), see consentSkin. */
export function RosterConsentWithdrawals({ look = false, bare = false }: { look?: boolean; bare?: boolean }) {
  const { parentId } = useParentChildren()
  const query = useApprovedAwaitingSignup()
  // Keep a withdrawn child on screen with its confirmation after the list re-reads.
  const [withdrawn, setWithdrawn] = useState<Record<string, string>>({})
  if (!parentId) return null
  if (query.isError) return <ParentLoadError message={i18n.t('consent:approvedFailed')} onRetry={() => { void query.refetch() }} />
  const rows = (query.data ?? []).map(child => ({ id: child.roster_child_id, name: child.first_name }))
  for (const [id, name] of Object.entries(withdrawn)) if (!rows.some(row => row.id === id)) rows.push({ id, name })
  if (!rows.length) return null
  return <div className={bare ? 'divide-y divide-line' : look ? 'grid gap-4' : 'space-y-2.5'}>
    {rows.map(row => <RosterChildConsent key={`${parentId}:${row.id}`} parentId={parentId} rosterChildId={row.id} name={row.name} look={look} bare={bare}
      onWithdrawn={(id, name) => setWithdrawn(previous => ({ ...previous, [id]: name }))} />)}
  </div>
}
