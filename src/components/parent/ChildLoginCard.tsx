import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { createChildLogin } from '@/lib/parent-consent'
import { ChildPasswordError, validateChildUsername, type ChildLoginState } from '@/lib/child-login'
import { passwordHint, validatePassword } from '@/lib/password'
import { useTranslation } from '@/lib/i18n'

export function ChildLoginCard({parentId,child,onContinue}:{parentId:string;child:ChildLoginState;onContinue:()=>void}) {
  const { t } = useTranslation()
  const [username,setUsername]=useState(child.username??'')
  const [password,setPassword]=useState('')
  const [confirm,setConfirm]=useState('')
  const [ready,setReady]=useState(child.ready)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const request=useRef<AbortController|null>(null)
  useEffect(()=>()=>{request.current?.abort()},[])
  const save=async()=>{
    if(request.current) return
    const problem=validateChildUsername(username)||validatePassword(password)
      || (password!==confirm ? t('consent:passwordsDontMatch') : null)
    if(problem){setError(problem);return}
    const controller=new AbortController();request.current=controller
    setBusy(true);setError(null)
    try {
      await createChildLogin(parentId,child.roster_child_id,username,password,controller.signal)
      if(controller.signal.aborted)return
      setPassword('');setConfirm('');setReady(true)
    } catch(e) {
      // TRAK-106: only a refused reservation is about the username or approval.
      const reason=e instanceof ChildPasswordError ? e.reason : 'failed'
      if(controller.signal.aborted)return
      if(reason==='weak_password'){setPassword('');setConfirm('');setError(t('signIn:weakPassword'))}
      else setError(reason==='refused'
        ? t('consent:loginRefused')
        : t('consent:loginFailed'))
    }
    finally {if(!controller.signal.aborted){request.current=null;setBusy(false)}}
  }
  return <div className="p-6 flex flex-col gap-4">
    <h1 className="text-card text-foreground">{ready ? t('consent:loginReady', { name: child.first_name }) : t('consent:createLogin', { name: child.first_name })}</h1>
    {ready ? <>
      <p className="text-caption text-foreground">{t('consent:loginUsername')} <strong>{username}</strong></p>
      <p className="text-caption text-muted-foreground">{t('consent:loginShare', { name: child.first_name })}</p>
      <Button className="arc" onClick={onContinue}>{t('consent:continue')}</Button>
    </> : <form onSubmit={e=>{e.preventDefault();void save()}} className="flex flex-col gap-4">
      <p className="text-caption text-muted-foreground">{t('consent:loginIntro')}</p>
      <label htmlFor="child-username" className="text-caption text-muted-foreground">{t('consent:loginUsernameLabel')}</label>
      <Input id="child-username" autoComplete="off" value={username} disabled={!!child.username||busy}
        onChange={e=>setUsername(e.target.value.toLowerCase())} maxLength={30}/>
      <p className="text-note text-muted-foreground">{t('consent:loginUsernameHint')}</p>
      <PasswordInput label={t('consent:loginPassword')} autoComplete="new-password" placeholder={passwordHint()} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)} />
      <PasswordInput label={t('consent:loginConfirm')} autoComplete="new-password" value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)} />
      {error&&<p role="alert" className="text-caption text-destructive">{error}</p>}
      <Button className="arc" type="submit" disabled={busy}>{busy?t('consent:creating'):t('consent:createLoginButton')}</Button>
    </form>}
  </div>
}
