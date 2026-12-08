import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { LANGUAGES, showLanguage, useLanguage } from '@/lib/i18n';

// TRAK-410: English / Ελληνικά before signing in, top right of the sign-in screen.
// TRAK-412 (Kostas, 8 Dec): also on the pages an email's button opens (a parent's invitation, setting up an invited
// account, a new password), so someone who opens a Greek email on a phone that has never used Trak can switch there.

/** Each language by its own name, so someone who reads only that language finds it. The pick is kept on this device. */
export function LanguageSwitch() {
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

/** A page an email's button opens, with the switch above it. */
export function WithLanguageSwitch({ children }: { children: ReactNode }) {
  return <>
    <LanguageSwitch />
    {children}
  </>;
}
