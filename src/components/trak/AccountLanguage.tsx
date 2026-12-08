import { useEffect, useRef } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { currentLanguage, isLanguage, showLanguage } from '@/lib/i18n'

/**
 * TRAK-406 (Languages 1/8): once someone is signed in, Trak shows the language saved on their account, whatever this
 * device showed before; so a coach who picked Ελληνικά on their phone gets Greek on the laptop too. An account that has
 * never picked keeps this device's language. A tag the app doesn't know is ignored (English stays).
 *
 * TRAK-412 (Languages 7/8): the same language is also noted on the login itself (user_metadata.language), the only
 * place Supabase's sign-in email templates can read, so a reset or sign-in code comes in that language. Written when it
 * differs: just after a pick, or on the next visit of someone who picked before this note existed. Best effort: if it
 * fails, the emails stay English and the next visit tries again.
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
  return null
}
