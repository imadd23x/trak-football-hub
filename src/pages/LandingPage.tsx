import { useState, useEffect, useRef } from 'react';
import { takeReturnTo } from '@/lib/return-to';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { IconRolePlayer, IconRoleParent } from '@/components/icons/TrakIcons';
import { Eye, EyeOff } from 'lucide-react';
import { requireDevPassword } from '@/lib/dev-credentials';
import { isGuardianCreatedChild, isTechnicalChildAddress } from '@/lib/child-login';
import { i18n, LANGUAGES, showLanguage, useLanguage, useTranslation } from '@/lib/i18n';
import { linkWithLanguage } from '@/lib/email-language';

const IS_DEV = import.meta.env.DEV;

const DEV_ACCOUNTS = [
  { role: 'coach',  label: 'Coach',  email: 'coach@trak.dev',  color: 'hsl(40,78%,60%)' },
  { role: 'player', label: 'Player', email: 'player@trak.dev', color: 'rgb(var(--t-brand))' },
  { role: 'parent', label: 'Parent', email: 'parent@trak.dev', color: 'hsl(214,60%,57%)' },
  { role: 'club',   label: 'Admin',  email: 'club@trak.dev',   color: 'rgb(var(--t-ink-2))' },
] as const;

// Read from the environment, never a literal: this file is in the ENTRY bundle,
// so a literal here ships to every visitor of the production site.

type View = 'signin' | 'register';

// ─── Main page ────────────────────────────────────────────────────────────────

export default function LandingPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [view, setView] = useState<View>('signin');
  const { user, profile, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      const homeMap: Record<string, string> = {
        player: '/player/home',
        coach: '/coach/home',
        parent: '/parent/home',
        club: '/club/home',
      };

      // A missing role must never fall through to the player home. The only way
      // to be signed in without a profile is an invitation that was not
      // completed. A roster invitation (TRAK-11) marks its role in invited_as:
      // send that child or guardian back to their own setup. A child whose
      // guardian made their login (TRAK-84) finishes as a player too. Anyone
      // else is a parent invited by a player: the parent invitation page.
      const invitedAs = user.user_metadata?.invited_as;
      const setup = !profile && (invitedAs === 'player' || invitedAs === 'parent') ? `/onboarding/${invitedAs}` : null;
      // TRAK-168: someone who opened a shared event link signed out goes to it
      // now (only an /event/<id> path is ever remembered).
      const back = profile ? takeReturnTo() : null;
      navigate(setup ?? back ?? homeMap[profile?.role ?? ''] ?? (isGuardianCreatedChild(user) ? '/onboarding/player' : '/parent-invite'), { replace: true });
    }
  }, [loading, user, profile, navigate]);

  // /auth/confirm verifies the email, signs the person out on purpose, and
  // sends them here. Without this they would arrive at a bare sign-in form with
  // no sign that the confirmation worked, and try the email link again.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('confirmed') !== '1') return;
    toast.success(i18n.t('signIn:emailConfirmed'));
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  const handleRoleSelect = (role: string) => {
    navigate(role === 'parent' ? '/parent-info' : `/onboarding/${role}`);
  };

  return (
    <div
      className="app-container relative flex flex-col min-h-screen overflow-hidden"
      style={{ background: 'rgb(var(--t-ground))' }}
    >
      {/* Ambient glow — top centre */}
      <div
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[420px] h-[320px] opacity-[0.07]"
        style={{
          background: 'radial-gradient(ellipse at center top, rgb(var(--t-brand)) 0%, transparent 70%)',
        }}
      />

      {/* TRAK-410: English / Ελληνικά before signing in. It stays on this device; once signed in, the account's own
          language (Settings) takes over. */}
      <LanguageSwitch />

      <div className="relative flex flex-col items-center justify-center flex-1 px-6 py-12">

        {/* ── Wordmark ── */}
        <div className="text-center mb-12">
          <h1
            className="text-[72px] leading-none text-ink select-none"
            style={{
              fontFamily: 'var(--t-font)',
              fontWeight: 300,
              letterSpacing: '-0.04em',
            }}
          >
            TRAK
          </h1>
          <p
            className="text-brand italic mt-1 tracking-[0.14em]"
            style={{ fontFamily: 'var(--t-font)', fontSize: 16, fontWeight: 400 }}
          >
            football
          </p>
          <p
            className="mt-3 text-ink-3 tracking-[0.08em] uppercase"
            style={{ fontFamily: 'var(--t-font-mono)', fontSize: 10 }}
          >
            {t('signIn:tagline')}
          </p>
        </div>

        {/* ── Sign in view ── */}
        {view === 'signin' && (
          <SignInForm onCreateAccount={() => setView('register')} />
        )}

        {/* ── Register view ── */}
        {view === 'register' && (
          <RegisterView
            onRoleSelect={handleRoleSelect}
            onBack={() => setView('signin')}
          />
        )}

        {/* ── Dev panel (localhost only) ── */}
        {IS_DEV && <DevLoginPanel />}

      </div>
    </div>
  );
}

// ─── Sign in form ─────────────────────────────────────────────────────────────

function SignInForm({ onCreateAccount }: { onCreateAccount: () => void }) {
  const { signIn } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw]     = useState(false);
  const [loading, setLoading]   = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await signIn(email, password);
    setLoading(false);
    if (error) toast.error(error.message);
  };

  const handleForgot = async () => {
    if (email && (!email.includes('@') || isTechnicalChildAddress(email))) {
      toast.info(t('settings:childPassword')); return;
    }
    if (!email) {
      toast.info(t('signIn:forgotUsername'));
      return;
    }
    // TRAK-412: the email comes in this screen's language.
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: linkWithLanguage('/reset-password'),
    });
    if (error) toast.error(error.message);
    else toast.success(t('settings:resetSent'));
  };

  return (
    <form onSubmit={handleSubmit} className="w-full flex flex-col gap-4">

      {/* Email */}
      <PremiumInput
        type="text"
        id="email-or-username"
        label={t('signIn:emailOrUsername')}
        value={email}
        onChange={setEmail}
        autoComplete="username"
      />

      {/* Password */}
      <div className="relative">
        <PremiumInput
          type={showPw ? 'text' : 'password'}
          id="password"
          label={t('signIn:password')}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <button
          type="button"
          onClick={() => setShowPw(v => !v)}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink-2 transition-colors"
          tabIndex={-1}
        >
          {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      {/* Forgot */}
      <button
        type="button"
        onClick={handleForgot}
        className="text-[11px] text-ink-3 hover:text-brand transition-colors self-end -mt-1 tracking-[0.04em]"
        style={{ fontFamily: 'var(--t-font-mono)' }}
      >
        {t('signIn:forgotPassword')}
      </button>

      {/* CTA */}
      <button
        type="submit"
        disabled={loading}
        className="w-full py-[15px] rounded-2xl text-[14px] font-semibold tracking-[0.04em] transition-all active:scale-[0.98] disabled:opacity-50 mt-1"
        style={{
          background: loading ? 'rgb(var(--t-brand) / 0.5)' : 'rgb(var(--t-brand))',
          color: 'rgb(var(--t-ground))',
          fontFamily: 'var(--t-font)',
        }}
      >
        {loading ? t('signIn:signingIn') : t('signIn:signIn')}
      </button>

      {/* Divider */}
      <div className="flex items-center gap-3 my-1">
        <div className="flex-1 h-px bg-raised" />
        <span
          className="text-ink-3 text-[10px] tracking-[0.08em] uppercase"
          style={{ fontFamily: 'var(--t-font-mono)' }}
        >
          {t('signIn:newToTrak')}
        </span>
        <div className="flex-1 h-px bg-raised" />
      </div>

      {/* Create account */}
      <button
        type="button"
        onClick={onCreateAccount}
        className="w-full py-[14px] rounded-2xl text-[14px] font-medium transition-all active:scale-[0.98] border"
        style={{
          background: 'transparent',
          border: '1px solid rgb(var(--t-brand) / 0.2)',
          color: 'rgb(var(--t-brand))',
          fontFamily: 'var(--t-font)',
        }}
      >
        {t('signIn:createAccount')}
      </button>

    </form>
  );
}

// ─── Premium input ────────────────────────────────────────────────────────────

function PremiumInput({
  type, id, label, value, onChange, autoComplete,
}: {
  type: string;
  /** Fixed, so the field keeps its id whatever the language showing. */
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
}) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="relative">
      <label
        htmlFor={id}
        className="absolute left-4 transition-all pointer-events-none"
        style={{
          fontFamily: 'var(--t-font)',
          fontSize: focused || value ? 10 : 14,
          top: focused || value ? 10 : '50%',
          transform: focused || value ? 'none' : 'translateY(-50%)',
          color: focused ? 'rgb(var(--t-brand))' : 'rgb(var(--t-ink-3))',
          letterSpacing: focused || value ? '0.08em' : '0',
          textTransform: focused || value ? 'uppercase' : 'none',
          fontWeight: focused || value ? 500 : 400,
        }}
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoComplete={autoComplete}
        required
        className="w-full outline-none transition-all text-[15px]"
        style={{
          background: 'rgb(var(--t-raised))',
          border: `1px solid ${focused ? 'rgb(var(--t-brand) / 0.35)' : 'rgb(var(--t-line))'}`,
          borderRadius: 16,
          padding: value || focused ? '24px 16px 10px' : '16px',
          color: 'rgb(var(--t-ink))',
          fontFamily: 'var(--t-font)',
          caretColor: 'rgb(var(--t-brand))',
        }}
      />
    </div>
  );
}

// ─── Register view ────────────────────────────────────────────────────────────

function RegisterView({
  onRoleSelect,
  onBack,
}: {
  onRoleSelect: (role: string) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const roles = [
    {
      role: 'player',
      icon: <IconRolePlayer size={24} />,
      name: t('signIn:rolePlayer'),
      desc: t('signIn:rolePlayerDesc'),
      bg: 'rgb(var(--t-brand) / 0.08)',
      border: 'rgb(var(--t-brand) / 0.18)',
    },
    {
      role: 'parent',
      icon: <IconRoleParent size={24} />,
      name: t('signIn:roleParent'),
      desc: t('signIn:roleParentDesc'),
      bg: 'rgb(var(--t-success) / 0.08)',
      border: 'rgb(var(--t-success) / 0.18)',
    },
  ];

  return (
    <div className="w-full">
      <p
        className="text-[10px] tracking-[0.12em] uppercase text-ink-3 mb-5 text-center"
        style={{ fontFamily: 'var(--t-font-mono)' }}
      >
        {t('signIn:iAmA')}
      </p>

      <div className="flex flex-col gap-2.5">
        {roles.map(r => (
          <button
            key={r.role}
            onClick={() => onRoleSelect(r.role)}
            className="group w-full flex items-center gap-4 text-left rounded-2xl px-4 py-[14px] transition-all active:scale-[0.98]"
            style={{
              background: r.bg,
              border: `1px solid ${r.border}`,
            }}
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgb(var(--t-raised))', border: `1px solid ${r.border}` }}
            >
              {r.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className="text-ink text-[16px] leading-tight"
                style={{ fontFamily: 'var(--t-font)', fontWeight: 400 }}
              >
                {r.name}
              </p>
              <p
                className="text-ink-3 text-[11px] mt-1 leading-snug"
                style={{ fontFamily: 'var(--t-font)' }}
              >
                {r.desc}
              </p>
            </div>
            <span className="text-ink-3 text-lg group-hover:text-ink-2 transition-colors">→</span>
          </button>
        ))}
      </div>
      {/* TRAK-12: staff are set up by Trak; the database refuses a self-made
          coach or academy admin (#151), so the screen does not offer one. */}
      <p
        className="text-ink-3 text-[12px] mt-4 text-center leading-snug"
        style={{ fontFamily: 'var(--t-font)' }}
      >
        {t('signIn:staffNote')}
      </p>

      <button
        onClick={onBack}
        className="w-full mt-6 text-[13px] text-ink-3 hover:text-ink-2 transition-colors text-center"
        style={{ fontFamily: 'var(--t-font)' }}
      >
        {t('signIn:backToSignIn')}
      </button>
    </div>
  );
}

// ─── Language switch (TRAK-410) ──────────────────────────────────────────────

/** Each language by its own name, so someone who reads only that language finds it. The pick is kept on this device. */
function LanguageSwitch() {
  const { t, language } = useLanguage();
  const choose = async (code: typeof LANGUAGES[number]['code']) => {
    if (code === language) return;
    try { await showLanguage(code); } catch { toast.error(t('settings:languageLoadError')); }
  };
  return (
    <div role="group" aria-label={t('signIn:languages')} className="relative z-10 flex justify-end gap-1 px-4 pt-4">
      {LANGUAGES.map(option => {
        const on = option.code === language;
        return (
          <button
            key={option.code}
            type="button"
            lang={option.code}
            aria-pressed={on}
            onClick={() => { void choose(option.code); }}
            className="min-h-11 px-3 rounded-full text-[12px] transition-colors"
            style={{
              fontFamily: 'var(--t-font)',
              color: on ? 'rgb(var(--t-brand))' : 'rgb(var(--t-ink-3))',
              background: on ? 'rgb(var(--t-brand) / 0.08)' : 'transparent',
              fontWeight: on ? 600 : 400,
            }}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );
}

// ─── Dev login panel (localhost only) ────────────────────────────────────────

const DEV_PIN = '013';

function DevLoginPanel() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin]           = useState('');
  const [shake, setShake]       = useState(false);
  const [busyRole, setBusyRole] = useState<string | null>(null);

  const handlePinChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    setPin(digits);
    if (digits.length === 3) {
      if (digits === DEV_PIN) {
        setUnlocked(true);
      } else {
        setShake(true);
        setTimeout(() => { setShake(false); setPin(''); }, 600);
      }
    }
  };

  const loginAs = async (account: typeof DEV_ACCOUNTS[number]) => {
    setBusyRole(account.role);
    await supabase.auth.signOut();
    const { error } = await signIn(account.email, requireDevPassword());
    if (error) {
      toast.error(`Dev login failed: ${error.message}`);
      setBusyRole(null);
    } else {
      navigate(`/${account.role}/home`, { replace: true });
    }
  };

  return (
    <div className="mt-10 w-full">
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 h-px bg-raised" />
        <span
          className="text-[9px] font-medium tracking-[0.12em] text-ink-3 uppercase"
          style={{ fontFamily: 'var(--t-font-mono)' }}
        >
          Dev quick-login
        </span>
        <div className="flex-1 h-px bg-raised" />
      </div>

      {!unlocked ? (
        <div className="flex flex-col items-center gap-2">
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={e => handlePinChange(e.target.value)}
            placeholder="PIN"
            maxLength={3}
            className={`w-20 text-center py-2 rounded-xl text-[18px] tracking-[0.3em] outline-none transition-all ${shake ? 'animate-shake' : ''}`}
            style={{
              background: shake ? 'rgb(var(--t-danger) / 0.08)' : 'rgb(var(--t-raised))',
              border: `1.5px solid ${shake ? 'rgb(var(--t-danger) / 0.35)' : 'rgb(var(--t-line))'}`,
              color: 'rgb(var(--t-ink-2))',
              fontFamily: 'var(--t-font-mono)',
            }}
            autoComplete="off"
          />
          <span style={{ fontFamily: 'var(--t-font-mono)', fontSize: 9, color: 'rgb(var(--t-ink-3))', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            Enter PIN to access
          </span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2">
            {DEV_ACCOUNTS.map(account => (
              <button
                key={account.role}
                onClick={() => loginAs(account)}
                disabled={busyRole !== null}
                className="rounded-xl py-3 text-center text-[11px] font-semibold transition-opacity disabled:opacity-50"
                style={{
                  background: 'rgb(var(--t-raised))',
                  border: '1.5px solid rgb(var(--t-line))',
                  color: account.color,
                }}
              >
                {busyRole === account.role ? '…' : account.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate('/dev-setup')}
            className="w-full text-[9px] text-ink-3 hover:text-ink-2 text-center mt-2 transition-colors"
            style={{ fontFamily: 'var(--t-font-mono)' }}
          >
            First time? Run setup → /dev-setup
          </button>
        </>
      )}
    </div>
  );
}
