import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { Welcome } from '@/components/player/joining/Welcome'
import { WelcomeOutline } from '@/components/player/PlayerOutlines'
import { LessonBar, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { usePlayerLook } from '@/components/player/use-player-look'
import { LanguageSwitch } from '@/components/trak/LanguageSwitch'
import { readPlayerFrame } from '@/components/trak/parked'
import { IconButton } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { isGuardianCreatedChild } from '@/lib/child-login'
import { useTranslation } from '@/lib/i18n'
import { finishPlayerSetup, keepSetup, keptSetup, setPlayerPassword, type Setup } from '@/lib/player-setup'
import { IsThisYou } from './IsThisYou'
import { PasswordIsSet, SetPassword } from './SetPassword'

/* TRAK-1052 (Player onboarding 8/11, index TRAK-1044): an invited player's account, set up on the way to the coach's three
   questions: the welcome first, then what the account needs. A player who came with the code from their email (TRAK-11)
   sets a password; one whose guardian made their login (TRAK-84) has one, and checks their name instead. Trak then
   finishes the setup by itself. Until that is done there is no profile, so the welcome says only what the invitation or
   the roster can: no squad, coach or training. "Maybe later" leaves the questions, never the setup: the emailed code
   works once. Where they are is kept, so leaving halfway goes on from there. */

const HOME = '/player/home'
const QUESTIONS = `${HOME}/self-reflection?joining`
const NOTHING = () => {}
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const LANGUAGE = <LanguageSwitch className="p-0" />

function Opening() {
  const { user } = useAuth()
  const { t } = useTranslation()
  return <LessonScreen open title={t('signIn:playerSetup')} onLeave={NOTHING}><WelcomeOutline top={LANGUAGE} academy={!!text(user?.user_metadata?.academy_name)} /></LessonScreen>
}

/** Until it's known whether they have an account. */
export function PlayerSetupOutline() {
  usePlayerLook()
  return <Opening />
}

/** The academy's name for the player (TRAK-103); undefined while it's read, null with none. A failed read never blocks the setup. */
function useRosterName(userId: string) {
  const [name, setName] = useState<string | null>()
  useEffect(() => {
    let current = true
    const show = (read: unknown) => { if (current) setName(text(read) || null) }
    void supabase.rpc('my_roster_name' as never).then(({ data }) => show(data), () => show(null))
    return () => { current = false }
  }, [userId])
  return name
}

/** `onDone`: where to go once the account is there, said just before it is (OnboardingPage then opens it). */
export function PlayerSetup({ userId, onDone }: { userId: string; onDone: (to: string) => void }) {
  const { user, refreshProfile } = useAuth()
  const queries = useQueryClient()
  const { t } = useTranslation()
  usePlayerLook()
  const guardianMade = isGuardianCreatedChild(user)
  const invitation = user?.user_metadata ?? {}
  const academy = text(invitation.academy_name)
  const rosterName = useRosterName(userId)
  const firstName = text(invitation.child_first_name) || rosterName?.split(/\s+/)[0]
  const [setup, setSetup] = useState<Setup>(() => keptSetup(userId))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const change = (some: Setup) => {
    setSetup({ ...setup, ...some })
    keepSetup(userId, { ...setup, ...some })
    setProblem('')
  }
  const finish = async (position?: string) => {
    setBusy(true)
    setProblem('')
    const why = await finishPlayerSetup(userId, position)
    if (!why) {
      // What the next page waits for, while the button still turns: the screen goes from here to there, not through a blank one.
      await Promise.all([readPlayerFrame(queries, userId), !setup.later && import('@/pages/player/PlayerSelfReflection').catch(NOTHING)])
      onDone(setup.later ? HOME : QUESTIONS)
      await refreshProfile()
    }
    // Still here: it wasn't finished, or the new account couldn't be read.
    setBusy(false)
    setProblem(why || t('signIn:cantFinishSetup'))
  }
  /** Why the password itself was refused, if it was. */
  const savePassword = async (password: string) => {
    setBusy(true)
    setProblem('')
    const { why, weak } = await setPlayerPassword(password)
    if (why) {
      setBusy(false)
      if (!weak) setProblem(why)
      return weak ? why : ''
    }
    // Kept at once, for a reload; its own screen shows only if the setup then can't finish.
    keepSetup(userId, { ...setup, passwordSet: true })
    await finish()
    setSetup({ ...setup, passwordSet: true })
    return ''
  }

  const welcome = setup.later === undefined
  // Only the roster names a player with no invitation; the welcome waits for it.
  if (welcome && guardianMade && rosterName === undefined) return <Opening />
  const step = { name: rosterName, busy, problem }
  return <LessonScreen open title={t('signIn:playerSetup')} onLeave={NOTHING}>
    {welcome ? <Welcome top={LANGUAGE} academy={academy ? { name: academy } : null} name={firstName} training={null}
      onStart={() => change({ later: false })} onLater={() => change({ later: true })} /> : <>
      <LessonBar>
        <div className="flex items-center justify-between gap-2 py-1.5">
          <IconButton label={t('reflection:back')} onClick={() => change({ later: undefined })} disabled={busy} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton>
          {LANGUAGE}
        </div>
      </LessonBar>
      {guardianMade ? <IsThisYou {...step} onFinish={finish} />
        : setup.passwordSet ? <PasswordIsSet {...step} onFinish={() => finish()} />
        : <SetPassword {...step} email={user?.email} onSave={savePassword} />}
    </>}
  </LessonScreen>
}
