import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { getSettingsAccount } from '@/lib/settings-account'
import { MetadataLabel } from '@/components/trak'
import { LoadAlert } from '@/components/trak/LoadError'
import { BoneText, Outline } from '@/components/trak/Outline'
import { useTranslation } from '@/lib/i18n'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* Who the player is linked to. Moved from Settings to the Profile tab
   (TRAK-71, use-case test 25 Sep). Only active coaches count: a coach who left
   keeps read access to history, not a place here. A name hidden by RLS does
   not hide the link. A failed load says so and offers a retry. */
/** The player's active coaches and linked parents, by name; undefined where RLS hides a name (TRAK-441 slice 6: Profile
 *  reads it too). */
export async function loadConnections(userId: string, signal: AbortSignal, current: () => boolean = () => true) {
  const { client } = await getSettingsAccount(userId, current)
  const [squad, links] = await Promise.all([
    client.from('squad_players').select('coach_user_id').eq('linked_player_id', userId).eq('status', 'active').abortSignal(signal),
    client.from('player_parent_links').select('parent_user_id').eq('player_user_id', userId).abortSignal(signal),
  ])
  if (squad.error) throw squad.error
  if (links.error) throw links.error
  const coachIds = [...new Set((squad.data ?? []).flatMap(row => row.coach_user_id ? [row.coach_user_id] : []))]
  const parentIds = [...new Set((links.data ?? []).map(row => row.parent_user_id))]
  const ids = [...new Set([...coachIds, ...parentIds])]
  const names = new Map<string, string>()
  if (ids.length) {
    const { data, error } = await client.from('profiles').select('user_id, full_name').in('user_id', ids).abortSignal(signal)
    if (error) throw error
    for (const row of data ?? []) names.set(row.user_id, row.full_name)
  }
  return { coaches: coachIds.map(id => names.get(id) || undefined), parents: parentIds.map(id => names.get(id) || undefined) }
}

export function PlayerConnections() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const userId = user?.id
  const [coaches, setCoaches] = useState<string[]>([])
  const [parents, setParents] = useState<string[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const controller = new AbortController()
    const current = () => !cancelled
    setState('loading')
    void loadConnections(userId, controller.signal, current).then(({ coaches, parents }) => {
      if (!current()) return
      setCoaches(coaches.map(name => name ?? 'Linked coach'))
      setParents(parents.map(name => name ?? 'Linked parent'))
      setState('ready')
    }).catch(() => { if (current()) setState('error') })
    return () => { cancelled = true; controller.abort() }
  }, [userId, attempt])

  return (
    <section aria-label="Connections" className={`${CARD_EDGE} px-5 pt-5 pb-2 laptop:px-6 laptop:pt-6`}>
      <MetadataLabel text="CONNECTIONS" />
      {state === 'loading' && <Outline label={t('common:loading')}>{[0, 1].map(i => <div key={i} className="py-3"><BoneText className="w-24 text-note" /><BoneText className="w-36 text-caption" /></div>)}</Outline>}
      {state === 'error' && <LoadAlert className="my-3" title="Connections could not be loaded." onRetry={() => setAttempt(value => value + 1)} />}
      {state === 'ready' && <>
        <ConnectionRow label={coaches.length > 1 ? 'Linked coaches' : 'Linked coach'} names={coaches} />
        <ConnectionRow label={parents.length > 1 ? 'Linked parents' : 'Linked parent'} names={parents} />
      </>}
    </section>
  )
}

function ConnectionRow({ label, names }: { label: string; names: string[] }) {
  const connected = names.length > 0
  return (
    <div className="py-3 flex items-center gap-2 border-b border-line last:border-b-0">
      {/* TRAK-960: no green/red dot; the words say whether it's connected. */}
      <div className="min-w-0">
        <div className="text-note font-medium uppercase tracking-[0.12em] text-ink-3" style={{ fontFamily: 'var(--t-font-mono)' }}>{label}</div>
        <div className={`truncate text-meta ${connected ? 'text-ink' : 'text-ink-3'}`}>{connected ? names.join(', ') : 'Not connected'}</div>
      </div>
    </div>
  )
}
