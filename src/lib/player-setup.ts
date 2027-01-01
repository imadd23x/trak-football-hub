import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from '@/integrations/supabase/client'
import { markOpened } from '@/lib/games/news'
import { i18n } from '@/lib/i18n'
import { keepJoining, keptJoining } from '@/lib/joining-kept'
import { createOnboardingSession } from '@/lib/onboarding-session'
import { forgetPasswordJustSet, passwordJustSet } from '@/lib/password-recovery'
import { refusalText } from '@/lib/refusal-words'

/* TRAK-1052 (Player onboarding 8/11, index TRAK-1044): what the setup of an invited player's account does and keeps. */

/** Where a player is in the setup, on this device until they sign out (joining-kept.ts): what they answered on the welcome
 *  (nothing: it is still to come), and that their password is set. Never the password. */
export type Setup = { later?: boolean; passwordSet?: boolean }
const PLACE = 'setup'

export function keptSetup(userId: string): Setup {
  const kept = keptJoining(userId, PLACE) as Setup | null
  // TRAK-109: someone who has just reset their password has one.
  return { later: typeof kept?.later === 'boolean' ? kept.later : undefined, passwordSet: kept?.passwordSet === true || passwordJustSet(userId) }
}
export const keepSetup = (userId: string, setup: Setup) => keepJoining(userId, PLACE, setup)

/** Saves the password; '' when it is set, else why not, and whether that is the password's own fault. */
export async function setPlayerPassword(password: string): Promise<{ why: string; weak?: boolean }> {
  const { error } = await supabase.auth.updateUser({ password })
  // TRAK-109: `same_password` means it already is their password, so carry on. A leaked one is refused as weak.
  if (!error || error.code === 'same_password') return { why: '' }
  return error.code === 'weak_password' ? { why: i18n.t('signIn:weakPassword'), weak: true } : { why: i18n.t('signIn:setupPasswordFailed') }
}

/** Admits the signed-in player from their academy's roster, which supplies the name, date of birth, academy and age group
 *  (J1, TRAK-54, TRAK-103); they never name a guardian (G2). '' when it's done, else why not. Safe to ask again. */
export async function finishPlayerSetup(userId: string, position?: string): Promise<string> {
  try {
    const { data, error: unread } = await supabase.auth.getSession()
    if (unread) throw unread
    if (data.session?.user.id !== userId) return i18n.t('signIn:setupFinishFailedSignIn')
    const account = await createOnboardingSession(data.session)
    const { error } = await account.client.rpc('provision_my_profile' as never, {
      p: { role: 'player', player_details: position ? { position } : {} },
    } as never)
    // 42501 carries the academy's own reason (not on the roster, or waiting for a guardian's approval).
    if (error) return error.code === '42501' ? refusalText(error.message) : i18n.t('signIn:cantFinishSetup')
    // They have had the welcome: Home doesn't open it again, also for a player who can only be asked later.
    const { data: squads } = await account.client.from('squad_players').select('id').eq('linked_player_id', userId)
    for (const squad of squads ?? []) markOpened(userId, userId, 'welcome', squad.id)
    forgetPasswordJustSet()
    return ''
  } catch (cause) {
    return i18n.t(isAuthRetryableFetchError(cause) ? 'signIn:cantFinishSetup' : 'signIn:setupFinishFailedSignIn')
  }
}
