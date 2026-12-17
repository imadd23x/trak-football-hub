import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/arc/switch/switch'
import { consentRequest, guardianConsentApplies, ownConsent, withdrawOwnConsent, type OwnConsent } from '@/lib/parent-consent-withdrawal'
import { recordParentApproval } from '@/lib/parent-consent'
import { purposeDetail, purposeLabel, type ConsentPurposeKey } from '@/lib/consent'
import { useTranslation } from '@/lib/i18n'

type State = 'hidden' | 'loading' | 'active' | 'confirm' | 'writing' | 'none' | 'done' | 'read-error' | 'write-error'

/** TRAK-441 slice 6: a consent card's classes, today's or, with the family_look switch, the coach's (Arc tokens). The
 *  words are in consent.json, Greek too (Kostas, 8 Dec: no longer waiting on counsel, TRAK-22). */
export const consentSkin = (look: boolean, bare = false) => {
  const skin = look
  ? { box: 'grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6', title: 'text-lg font-medium text-ink', quiet: 'text-[15px] text-ink-2', text: 'text-[15px] text-ink', actions: 'flex flex-wrap gap-2',
      /** A lone button keeps its own width in the card's grid. */
      one: (button: ReactNode) => <div className="flex">{button}</div> }
  : { box: 'rounded-xl border border-border bg-card p-4 space-y-3', title: 'text-base font-medium text-foreground', quiet: 'text-sm text-muted-foreground', text: 'text-sm text-foreground', actions: 'flex flex-col gap-2',
      one: (button: ReactNode) => button }
  // TRAK-855 (P13a): in Settings the section's panel is the card, so each child is a row between hairlines, not a card in it.
  return bare ? { ...skin, box: 'space-y-3 py-4' } : skin
}

/** Today's outline button, or in the look Arc's secondary drawn the same way (danger: red words on a white button). Both
 *  wrap: Arc's own button never does, so "Ανάκληση συγκατάθεσης για το παιδί Marc-Andre ter Stegen" pushed Profile's
 *  card 116 px off a phone (TRAK-855, P14). */
export function ConsentButton({ look, className, danger = false, disabled, onClick, children }: {
  look: boolean; className: string; danger?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode
}) {
  return <Button variant="outline" disabled={disabled} onClick={onClick} className={look
    ? `min-h-11 h-auto whitespace-normal rounded-xl border-line bg-surface px-4 py-2 font-semibold hover:bg-raised ${danger ? 'text-danger' : 'text-ink'}`
    : className}>{children}</Button>
}

function ChildConsent({ parentId, childId, childName, look, bare }: { parentId: string; childId: string; childName: string; look: boolean; bare: boolean }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const c = consentSkin(look, bare)
  const [state, setState] = useState<State>('loading')
  const [own, setOwn] = useState<OwnConsent | null>(null)
  const [awards, setAwards] = useState<'idle' | 'saving' | 'error'>('idle')
  const current = useRef<AbortController | null>(null)
  const mounted = useRef(false)
  const writing = useRef(false)
  const read = useCallback(async () => {
    current.current?.abort()
    const request = new AbortController()
    current.current = request
    setState('loading')
    try {
      const found = await consentRequest(request, () => ownConsent(parentId, childId, request.signal))
      const active = found !== null
      // TRAK-177: no line for a child who gives their own consent (at or over the academy's age).
      const applies = active || await guardianConsentApplies(parentId, childId, request.signal).catch(() => true)
      if (mounted.current && current.current === request) { setOwn(found); setState(active ? 'active' : applies ? 'none' : 'hidden') }
    } catch {
      if (mounted.current && current.current === request) setState('read-error')
    }
  }, [parentId, childId])

  useEffect(() => {
    mounted.current = true
    void read()
    return () => { mounted.current = false; current.current?.abort() }
  }, [read])

  // TRAK-768: the same approval again (notice, wording, relationship) with only the awards answer changed. The database
  // closes the standing approval and keeps it; nothing is edited.
  const answer = async (yes: boolean) => {
    const again = own?.again
    if (!again || writing.current) return
    writing.current = true
    setAwards('saving')
    const purposes = { ...again.purposes, coaching_records: true, recognition: yes } as Record<ConsentPurposeKey, boolean>
    const request = new AbortController()
    try {
      await consentRequest(request, () => recordParentApproval(parentId, { playerUserId: childId, relationship: again.relationship,
        purposes, statement: again.text, noticeVersion: again.noticeVersion }, request.signal))
      if (mounted.current) { setOwn({ awards: yes, again: { ...again, purposes } }); setAwards('idle') }
    } catch {
      // A lost response can still have saved: read the answer the database holds.
      if (mounted.current) { setAwards('error'); void read() }
    } finally {
      writing.current = false
      // Home's Recognition and the bell read this child's awards again.
      void cache.invalidateQueries({ queryKey: ['parent', parentId, childId] })
    }
  }

  const withdraw = async () => {
    if (writing.current || state !== 'confirm') return
    writing.current = true
    current.current?.abort()
    const request = new AbortController()
    current.current = request
    setState('writing')
    try {
      await consentRequest(request, () => withdrawOwnConsent(parentId, childId, request.signal))
      if (mounted.current && current.current === request) setState('done')
    } catch {
      if (mounted.current && current.current === request) setState('write-error')
    } finally {
      // A lost response can still have committed. Drop the captured child's
      // data on either outcome; late reads must not repopulate its old cache.
      await cache.cancelQueries({ queryKey: ['parent', parentId, childId] })
      cache.removeQueries({ queryKey: ['parent', parentId, childId] })
      void cache.invalidateQueries({ queryKey: ['parent', parentId, 'awaiting-consent'] })
      // TRAK-441 slice 6: Profile's "Consent given" badge reads again.
      void cache.invalidateQueries({ queryKey: ['own-consent', parentId, childId] })
      writing.current = false
    }
  }

  if (state === 'hidden') return null
  return <section aria-label={t('consent:consentFor', { name: childName })} className={c.box}>
    <h2 className={c.title}>{t('consent:consentFor', { name: childName })}</h2>
    {state === 'loading' && <p role="status" className={c.quiet}>{t('consent:checking')}</p>}
    {state === 'active' && <>
      <p className={c.quiet}>{t('consent:activeApproval')}</p>
      {own?.again && <div className="grid gap-1">
        <div className="flex items-center justify-between gap-3">
          <p id={`awards-${childId}`} className={c.text}>{purposeLabel('recognition')}</p>
          <Switch aria-labelledby={`awards-${childId}`} checked={own.awards} disabled={awards === 'saving'} onCheckedChange={yes => { void answer(yes) }} />
        </div>
        <p className={c.quiet}>{purposeDetail('recognition', childName.split(' ')[0])}</p>
        {awards === 'error' && <p role="alert" className={c.text}>{t('consent:awardsError')}</p>}
      </div>}
      {c.one(<ConsentButton look={look} className="min-h-11 h-auto whitespace-normal" onClick={() => setState('confirm')}>{t('consent:withdrawFor', { name: childName })}</ConsentButton>)}
    </>}
    {(state === 'confirm' || state === 'writing') && <>
      <p className={c.text}>{t('consent:withdrawAsk', { name: childName })}</p>
      <div className={c.actions}>
        <ConsentButton look={look} danger className="min-h-11 h-auto whitespace-normal border-destructive hover:bg-destructive/10" disabled={state === 'writing'} onClick={() => { void withdraw() }}>
          {state === 'writing' ? t('consent:withdrawing') : t('consent:confirmWithdrawal', { name: childName })}
        </ConsentButton>
        <ConsentButton look={look} className="min-h-11" disabled={state === 'writing'} onClick={() => setState('active')}>{t('consent:keep')}</ConsentButton>
      </div>
    </>}
    {state === 'none' && <p role="status" className={c.quiet}>{t('consent:noneRecorded', { name: childName })}</p>}
    {state === 'done' && <p role="status" className={c.text}>{t('consent:withdrawn', { name: childName })}</p>}
    {(state === 'read-error' || state === 'write-error') && <>
      <p role="alert" className={c.text}>{t(state === 'write-error' ? 'consent:withdrawUnconfirmed' : 'consent:readError')}</p>
      {c.one(<ConsentButton look={look} className="min-h-11" onClick={() => { void read() }}>{t('consent:checkStatus')}</ConsentButton>)}
    </>}
  </section>
}

/** TRAK-181 (16 Oct): one line per child, each with its own Withdraw, so Profile
 *  needs no "Following" picker. Hiding a child who consents for themselves is TRAK-177. */
export function ParentConsentWithdrawal({ look = false, bare = false }: { look?: boolean; bare?: boolean }) {
  const { parentId, children } = useParentChildren()
  if (!parentId || !children.length) return null
  return <>{children.map(child =>
    <ChildConsent key={`${parentId}:${child.id}`} parentId={parentId} childId={child.id} childName={child.name} look={look} bare={bare} />)}</>
}
