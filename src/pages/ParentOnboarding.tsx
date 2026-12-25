import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Button } from '@/components/arc/button/button';
import { Checkbox } from '@/components/arc/checkbox/checkbox';
import { FormOutline } from '@/components/trak/Outline';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { passwordHint } from '@/lib/password';
import { i18n, useTranslation } from '@/lib/i18n';
import { refusalText } from '@/lib/refusal-words';
import { linkWithLanguage } from '@/lib/email-language';
import { isTechnicalChildAddress } from '@/lib/child-login';
import { completeParentInvitation, loadParentInvitations, sendInvitationCode, type ParentInvitation, type ParentInvitationState } from '@/lib/parent-invites';

const messageOf = (error: unknown) => refusalText(error instanceof Error ? error.message
  : (error as { message?: string })?.message || i18n.t('signIn:tryAgain'));

export default function ParentOnboarding() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, loading: authLoading, refreshProfile, signIn, signOut } = useAuth();
  const userId = user?.id;
  const identity = `${userId ?? 'signed-out'}:${token ?? ''}`;
  const active = useRef(identity);
  active.current = identity;
  const mounted = useRef(false);
  const [resolution, setResolution] = useState<{ identity: string; value: ParentInvitationState } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [newAccount, setNewAccount] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [signInMethod, setSignInMethod] = useState<'email' | 'password'>('email');
  const [signInPassword, setSignInPassword] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setName(''); setPassword(''); setConfirmPassword(''); setEmail(''); setEmailSent(false); setSubmitting(false);
    setSignInPassword(''); setSignInMethod('email'); setNewAccount(false); setSwitchingAccount(false);
  }, [identity]);
  useEffect(() => {
    let cancelled = false;
    setResolution(null); setLoadError(null);
    if (!userId || authLoading) return;
    void loadParentInvitations(userId, token).then(value => {
      if (!cancelled) setResolution({ identity, value });
    }).catch(error => { if (!cancelled) setLoadError(messageOf(error)); });
    return () => { cancelled = true; };
  }, [userId, token, identity, authLoading, retry]);

  const state = resolution?.identity === identity ? resolution.value : null;
  const isCurrent = () => mounted.current && active.current === identity;
  const retryButton = <Button variant="secondary" className="arc" onClick={() => setRetry(value => value + 1)}>{t('common:retry')}</Button>;
  const switchAccount = <Button variant="secondary" className="arc" disabled={submitting || switchingAccount} onClick={() => {
    setSwitchingAccount(true);
    // AuthProvider keeps this public route open after a confirmed sign-out.
    // A failure leaves the current account here; it must not reveal a sign-in
    // form while that account is still authenticated on a shared device.
    void signOut().catch(error => {
      if (isCurrent()) toast.error(t('signIn:couldNotSignOut', { reason: messageOf(error) }));
    }).finally(() => { if (isCurrent()) setSwitchingAccount(false); });
  }}>{switchingAccount ? t('signIn:signingOut') : t('signIn:signOutOther')}</Button>;

  const requestSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      if (signInMethod === 'password') {
        const { error } = await signIn(email.trim(), signInPassword);
        if (error) throw error;
        return; // The authenticated account is resolved on this same route.
      }
      // TRAK-482: from a child's invitation, the server sends the email that
      // names the child. No match or any failure: a plain code, as before.
      if (token && await sendInvitationCode(token, email.trim())) {
        if (isCurrent()) setEmailSent(true);
        return;
      }
      // TRAK-412: a plain sign-in code comes in this screen's language (an invitation stays as it is).
      const redirect = new URL(token ? '/parent-invite' : linkWithLanguage('/parent-invite'), window.location.origin);
      if (token) redirect.searchParams.set('token', token);
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: redirect.toString(), shouldCreateUser: newAccount },
      });
      if (error) throw error;
      if (isCurrent()) setEmailSent(true);
    } catch (error) {
      if (isCurrent()) toast.error(t(signInMethod === 'password' ? 'signIn:couldNotSignIn' : 'signIn:couldNotSendLink', { reason: messageOf(error) }));
    }
    finally { if (isCurrent()) setSubmitting(false); }
  };

  const accept = async (invite: ParentInvitation, setup = false) => {
    if (!user || submitting || switchingAccount) return;
    if (setup && password !== confirmPassword) { toast.error(t('signIn:passwordsDontMatch')); return; }
    setSubmitting(true);
    try {
      await completeParentInvitation(user.id, invite, isCurrent, setup ? { fullName: name, password } : undefined);
      if (!isCurrent()) return;
      await refreshProfile();
      if (!isCurrent()) return;
      toast.success(t('signIn:invitationAccepted'));
      navigate('/parent/consent', { replace: true });
    } catch (error) { if (isCurrent()) toast.error(messageOf(error)); }
    finally { if (isCurrent()) setSubmitting(false); }
  };

  return <div className="app-container px-6 py-8 min-h-screen">
    <h1 className="text-title text-foreground mb-4">{t('signIn:inviteTitle')}</h1>
    {authLoading ? <FormOutline label={t('common:loading')} fields={1} /> : !user ? <>
      <p className="text-muted-foreground text-caption mb-6">{t('signIn:inviteVerifyEmail')}</p>
      {emailSent ? <div role="status" className="space-y-4">
        <p>{t('signIn:inviteCheckInbox')}</p>
        <Button variant="secondary" className="arc" onClick={() => setEmailSent(false)}>{t('signIn:inviteTryAnotherEmail')}</Button>
      </div> : <form onSubmit={requestSignIn} className="space-y-4">
        <label className="block text-caption">{t('signIn:inviteYourEmail')}
          <Input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required className="mt-2" />
        </label>
        {signInMethod === 'password' ? <div className="block text-caption"><label htmlFor="parent-sign-in-password">{t('signIn:password')}</label>
          <PasswordInput id="parent-sign-in-password" label={t('signIn:password')} autoComplete="current-password" value={signInPassword} onChange={event => setSignInPassword(event.target.value)} required className="mt-2" />
        </div> : <div className="arc text-caption">
          <Checkbox label={t('signIn:inviteCreateAccount')} checked={newAccount} onCheckedChange={value => setNewAccount(value === true)} />
        </div>}
        {/* TRAK-857: buttons side by side keep a gap, and wrap on a narrow phone. */}
        <div className="flex flex-wrap gap-3">
        <Button type="submit" className="arc" disabled={submitting}>{signInMethod === 'password'
          ? submitting ? t('signIn:inviteSigningIn') : t('signIn:signIn')
          : submitting ? t('signIn:inviteSending') : t('signIn:inviteSendLink')}</Button>
        <Button type="button" variant="secondary" className="arc" disabled={submitting} onClick={() => {
          setSignInMethod(method => method === 'email' ? 'password' : 'email');
          setSignInPassword(''); setNewAccount(false);
        }}>{signInMethod === 'email' ? t('signIn:inviteWithPassword') : t('signIn:inviteWithLink')}</Button>
        </div>
      </form>}
    </> : loadError ? <div role="alert" className="space-y-4">
      <p>{t('signIn:inviteLoadFailed', { reason: loadError })}</p><div className="flex flex-wrap gap-3">{retryButton}{switchAccount}</div>
    </div> : !state ? <FormOutline label={t('common:loading')} />
      : state.kind === 'wrong-role' ? <div role="alert" className="space-y-4">
        <p>{t('signIn:inviteNotParent')}</p>
        <p className="text-caption text-muted-foreground">{t('signIn:inviteSignedInAs', { who: isTechnicalChildAddress(state.email) ? t('signIn:inviteChildAccount') : state.email })}</p>{switchAccount}
      </div> : state.kind === 'verify-email' ? <div className="space-y-4">
        <p>{t('signIn:inviteVerifyFirst')}</p>
        <div className="flex flex-wrap gap-3">{retryButton}{switchAccount}</div>
      </div> : <>
        <p className="text-caption text-muted-foreground mb-4">{t('signIn:inviteSignedInAs', { who: isTechnicalChildAddress(state.account.user.email) ? t('signIn:inviteChildAccount') : state.account.user.email })}</p>
        {state.tokenUnavailable && <div className="mb-4 space-y-3">
          <p role="status" className="text-caption text-muted-foreground">{t('signIn:inviteLinkInactive')}</p>
          {state.invites.length > 0 && switchAccount}
        </div>}
        {!state.invites.length ? <div className="space-y-4">
          <h2 className="text-heading">{t('signIn:inviteNone')}</h2>
          <p className="text-caption text-muted-foreground">{t('signIn:inviteNoneText')}</p>
          <div className="flex flex-wrap gap-3">
            {state.account.profile?.role === 'parent' && <Button className="arc" onClick={() => navigate('/parent/home', { replace: true })}>{t('signIn:inviteParentHome')}</Button>}
            {retryButton}{switchAccount}
          </div>
        </div> : state.account.profile ? <div className="space-y-4">
          <p className="text-caption text-muted-foreground">{t('signIn:inviteChooseChild')}</p>
          {state.invites.map(invite => <div key={invite.invite_id} className="rounded-lg border border-border p-4">
            <p className="text-foreground mb-3">{invite.player_name}</p>
            <Button className="arc" disabled={submitting || switchingAccount} onClick={() => { void accept(invite); }}>{t('signIn:inviteLink', { name: invite.player_name })}</Button>
          </div>)}
        </div> : <form onSubmit={event => { event.preventDefault(); void accept(state.invites[0], true); }} className="space-y-4">
          <p className="text-caption text-muted-foreground">{t('signIn:inviteSetUpText', { names: state.invites.map(invite => invite.player_name).join(', ') })}</p>
          <Input aria-label={t('signIn:fullName')} placeholder={t('signIn:fullName')} autoComplete="name" value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={80} />
          <PasswordInput label={t('signIn:newPassword')} placeholder={passwordHint()} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required />
          <PasswordInput label={t('signIn:confirmPassword')} placeholder={t('signIn:confirmPassword')} autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required />
          <Button type="submit" className="arc" disabled={submitting || switchingAccount}>{submitting ? t('signIn:inviteSaving') : t('signIn:inviteSetUp')}</Button>
        </form>}
      </>}
  </div>;
}
