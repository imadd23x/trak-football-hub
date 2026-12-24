import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { Button } from '@/components/arc/button/button'
import { PasswordInput } from '@/components/ui/password-input'
import { MetadataLabel } from '@/components/trak'
import { fetchChildCredentials, resetChildPassword, type ChildCredential } from '@/lib/child-recovery'
import { passwordHint, validatePassword } from '@/lib/password'
import { ChildPasswordError } from '@/lib/child-login'
import { useTranslation } from '@/lib/i18n'
import { ConsentButton } from './ParentConsentWithdrawal'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/** `only` (TRAK-992) picks the logins to show, in the family look's card and with no title over them: a child's own on
 *  that child's page, and on Profile the ones no linked child claims (a first sign-in not finished). */
export function ParentChildCredentials({ only }: { only?: (child: ChildCredential) => boolean }) {
  const { t } = useTranslation()
  const { parentId } = useParentChildren()
  const query = useQuery({
    queryKey: ['parent', parentId, 'child-credentials'],
    queryFn: ({ signal }) => fetchChildCredentials(parentId!, signal),
    enabled: !!parentId, staleTime: 0, retry: false, networkMode: 'always',
  })
  if (!parentId) return null
  // With `only` nothing holds the place while the logins load: most children have none to show.
  if (query.isPending) return only ? null : <p role="status" className="text-caption text-muted-foreground">{t('family:clLoading')}</p>
  if (query.isError) return <div className={only ? 'flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6' : 'p-4 border border-border rounded-xl'}>
    <p role="alert" className="text-caption text-destructive">{t('family:clLoadFailed')}</p>
    <Button className="arc" variant="secondary" onClick={() => { void query.refetch() }}>{t('family:clRetry')}</Button>
  </div>
  const logins = only ? query.data?.filter(only) : query.data
  if (!logins?.length) return null
  return <div className={only ? 'grid gap-4' : 'space-y-3'}>
    {!only && <MetadataLabel text={t('family:clTitle')} />}
    {logins.map(child => <ChildPasswordCard key={`${parentId}:${child.roster_child_id}`} parentId={parentId} child={child} look={!!only} />)}
  </div>
}

function ChildPasswordCard({ parentId, child, look }: { parentId: string; child: ChildCredential; look: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  // TRAK-104: the password changed but other devices may still be signed in.
  const [signOutFailed, setSignOutFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => { request.current?.abort() }, [])
  const clearForm = () => { setPassword(''); setConfirm(''); setOpen(false) }
  const save = async () => {
    if (request.current) return
    const problem = validatePassword(password) || (password !== confirm ? t('signIn:passwordsDontMatch') : null)
    if (problem) { setError(problem); return }
    const controller = new AbortController(); request.current = controller
    setBusy(true); setError(null); setSaved(false); setSignOutFailed(false)
    try {
      const result = await resetChildPassword(parentId, child.roster_child_id, password, controller.signal)
      if (!controller.signal.aborted) {
        if (result === 'signed_out') { clearForm(); setSaved(true) } else setSignOutFailed(true)
      }
    } catch (e) {
      // TRAK-106: only a refused guardian is about the link or approval.
      const reason = e instanceof ChildPasswordError ? e.reason : 'failed'
      if (!controller.signal.aborted) {
        if (reason === 'weak_password') { setPassword(''); setConfirm(''); setError(t('signIn:weakPassword')) }
        else setError(reason === 'refused'
          ? t('family:clRefused')
          : t('family:clFailed'))
      }
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false) }
    }
  }
  // The look's card is the consent card's (consentSkin), which it sits under on a child's page.
  return <section aria-label={t('family:clLogin', { name: child.first_name })} className={look ? 'grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6' : 'rounded-xl border border-border p-4 space-y-3'}>
    <h2 className={look ? SECTION_LABEL : 'text-body text-foreground'}>{t('family:clLogin', { name: child.first_name })}</h2>
    <p className="text-caption text-muted-foreground">{t('family:clUsername')} <strong className="text-foreground">{child.username}</strong></p>
    {saved && <p role="status" className="text-caption text-foreground">{t('family:clSaved', { name: child.first_name })}</p>}
    {signOutFailed && <p role="alert" className="text-caption text-destructive">{t('family:clSignOutFailed', { name: child.first_name })}</p>}
    {open ? <form onSubmit={e => { e.preventDefault(); void save() }} className="space-y-3">
      <PasswordInput label={t('family:clNewPassword', { name: child.first_name })} autoComplete="new-password" placeholder={passwordHint()}
        value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
      <PasswordInput label={t('family:clConfirm', { name: child.first_name })} autoComplete="new-password"
        value={confirm} disabled={busy} onChange={e => setConfirm(e.target.value)} />
      {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
      <Button className="arc" type="submit" disabled={busy}>{busy ? t('family:clSaving') : t('family:clSave')}</Button>
      {/* type="button": inside the form, a plain button would submit it. */}
      <Button className="arc" type="button" variant="ghost" disabled={busy} onClick={clearForm}>{t('common:cancel')}</Button>
    </form> : <div className="flex"><ConsentButton onClick={() => { setOpen(true); setError(null); setSaved(false); setSignOutFailed(false) }}>{t('family:clSetNew')}</ConsentButton></div>}
  </section>
}
