import { useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { assertSettingsAccount, getSettingsAccount } from '@/lib/settings-account'
import { isTechnicalChildAddress } from '@/lib/child-login'
import { useTranslation } from '@/lib/i18n'
import { linkWithLanguage } from '@/lib/email-language'

type Operation = 'name' | 'player' | 'delete' | 'password' | 'signout' | 'photo'

/**
 * TRAK-765: one change at a time on the account, and the Account section's three actions: a password reset email, sign
 * out on this device, and delete the account. Settings uses them, and so does a player's Profile › Account in the look.
 * `beforeDelete` runs first and can stop the delete (a coach's picture is removed before the account goes).
 */
export function useAccountActions(userId: string, beforeDelete?: (client: Awaited<ReturnType<typeof getSettingsAccount>>['client']) => Promise<boolean>) {
  const { user, profile, signOut } = useAuth()
  const { t } = useTranslation()
  const role = profile?.role
  const childLogin = isTechnicalChildAddress(user?.email)
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const isCurrent = () => mounted.current
  const operation = useRef<Operation | null>(null)
  const [pending, setPending] = useState<Operation | null>(null)
  const begin = (next: Operation) => {
    if (!isCurrent() || operation.current) return false
    operation.current = next
    setPending(next)
    return true
  }
  const finish = () => {
    if (isCurrent()) { operation.current = null; setPending(null) }
  }

  const changePassword = async () => {
    if (childLogin) {toast.info(t('settings:childPassword'));return}
    if (!user?.email || !begin('password')) return
    try {
      const account = await getSettingsAccount(userId, isCurrent)
      if (isTechnicalChildAddress(account.user.email)) return
      const { error } = await supabase.auth.resetPasswordForEmail(account.user.email!, {
        redirectTo: linkWithLanguage('/reset-password'),
      })
      if (error) throw error
      if (isCurrent()) toast.success(t('settings:resetSent'))
    } catch { if (isCurrent()) toast.error(t('settings:resetError')) }
    finally { finish() }
  }

  const deleteAccount = async () => {
    // TRAK-155: deleting a guardian account withdraws the approvals they gave.
    const approvals = role === 'parent' ? t('settings:deleteApprovals') : ''
    if (operation.current || !window.confirm(t('settings:deleteConfirm', { approvals })) || !begin('delete')) return
    try {
      const { client } = await getSettingsAccount(userId, isCurrent)
      if (beforeDelete && !(await beforeDelete(client))) return
      const { error } = await client.rpc('delete_my_account')
      if (error) throw error
      await assertSettingsAccount(userId, isCurrent)
      // RouteGuard owns navigation after a confirmed sign-out.
      await signOut(userId)
    } catch { if (isCurrent()) toast.error(t('settings:deleteError')) }
    finally { finish() }
  }

  const signOutAccount = async () => {
    if (!begin('signout')) return
    try {
      await assertSettingsAccount(userId, isCurrent)
      await signOut(userId)
    } catch { if (isCurrent()) toast.error(t('settings:signOutError')) }
    finally { finish() }
  }

  return { mounted, pending, begin, finish, isCurrent, childLogin, changePassword, deleteAccount, signOutAccount }
}
