import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { LANGUAGES, showLanguage, useLanguage } from '@/lib/i18n';
import SegmentedControl from '@/components/arc/segmented-control/segmented-control';

type Code = typeof LANGUAGES[number]['code'];

// TRAK-410: English / Ελληνικά before signing in, top right of the sign-in screen.
// TRAK-412 (Kostas, 8 Dec): also on the pages an email's button opens (a parent's invitation, setting up an invited
// account, a new password), so someone who opens a Greek email on a phone that has never used Trak can switch there.

/** Each language by its own name, so someone who reads only that language finds it. The pick is kept on this device. */
export function LanguageSwitch({ className = 'px-4 pt-4' }: { className?: string }) {
  const { t, language } = useLanguage();
  const choose = async (code: Code) => {
    if (code === language) return;
    try { await showLanguage(code); } catch { toast.error(t('settings:languageLoadError')); }
  };
  return (
    <div className={cn('arc relative z-10 flex justify-end', className)}>
      <SegmentedControl label={t('signIn:languages')} value={language} onValueChange={code => { void choose(code as Code); }}
        options={LANGUAGES.map(option => ({ value: option.code, label: option.name, lang: option.code }))} />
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
