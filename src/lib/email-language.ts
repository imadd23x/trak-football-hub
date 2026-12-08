import { currentLanguage } from '@/lib/i18n'

/**
 * TRAK-412 (Languages 7/8): the reset and sign-in emails come in the language of the screen they were asked from.
 * Someone who has forgotten their password can't sign in to pick a language, so the sign-in screen's own pick has to
 * reach Supabase. The only thing a request carries into Supabase's email template is the link back to Trak, so the
 * language rides on it as ?lang=el or ?lang=en, and the template compares the whole link (Supabase's templates can
 * only check that two words are equal). With no ?lang (an older page), the template falls back to the account's
 * language. The sign-in code page keeps the ?lang when it opens the page, and nothing reads it there.
 */
export function linkWithLanguage(path: string, origin = window.location.origin): string {
  const url = new URL(path, origin)
  url.searchParams.set('lang', currentLanguage())
  return url.toString()
}
