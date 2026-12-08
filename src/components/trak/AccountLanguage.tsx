import { useEffect, useRef } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { currentLanguage, isLanguage, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'

/**
 * TRAK-406 (Languages 1/8): once someone is signed in, Trak shows the language saved on their account, whatever this
 * device showed before; so a coach who picked Ελληνικά on their phone gets Greek on the laptop too. An account that has
 * never picked keeps this device's language. A tag the app doesn't know is ignored (English stays).
 *
 * TRAK-412 (Languages 7/8): the same language is also noted on the login itself (user_metadata.language), the only
 * place Supabase's sign-in email templates can read, so a reset or sign-in code comes in that language. Written when it
 * differs: just after a pick, or on the next visit of someone who picked before this note existed. Best effort: if it
 * fails, the emails stay English and the next visit tries again.
 *
 * TRAK-413 (Languages 8/8): an account that has never picked, read in another language than English (picked on this
 * device before signing in, or the phone's own), takes that language, once, so Trak's emails come in the language the
 * person reads Trak in, and their other devices open in it too. English needs no write: an empty account already means
 * English. It only ever fills an empty one (`language is null`), never changes a pick. Best effort, once per visit: if
 * it fails, the next visit tries again.
 */
export function AccountLanguage() {
  const { user, profile } = useAuth()
  const saved = profile?.language
  useEffect(() => {
    if (isLanguage(saved) && saved !== currentLanguage()) void showLanguage(saved).catch(() => { /* stays as it is */ })
  }, [saved, profile?.user_id])

  // One write per account and language in this visit: the session's copy of the note can lag behind the write.
  const noted = useRef<string | null>(null)
  const userId = user?.id
  const onLogin = (user?.user_metadata as { language?: unknown } | undefined)?.language
  useEffect(() => {
    if (!userId || profile?.user_id !== userId || !isLanguage(saved) || onLogin === saved) return
    const key = `${userId}:${saved}`
    if (noted.current === key) return
    noted.current = key
    void supabase.auth.updateUser({ data: { language: saved } }).then(({ error }) => { if (error) noted.current = null },
      () => { noted.current = null })
  }, [userId, profile?.user_id, saved, onLogin])

  const filled = useRef<string | null>(null)
  useEffect(() => {
    const code = currentLanguage()
    if (!userId || profile?.user_id !== userId || saved != null || code === SOURCE_LANGUAGE || filled.current === userId) return
    filled.current = userId
    void (async () => {
      try {
        const { data, error } = await supabase.from('profiles').update({ language: code })
          .eq('user_id', userId).is('language', null).select('language').maybeSingle()
        if (error || data?.language !== code) return
        // The emails' note too, as for a pick (the profile in hand still says never picked until the next load).
        noted.current = `${userId}:${code}`
        if (onLogin !== code) await supabase.auth.updateUser({ data: { language: code } })
      } catch { /* the next visit tries again */ }
    })()
  }, [userId, profile?.user_id, saved, onLogin])
  return null
}
