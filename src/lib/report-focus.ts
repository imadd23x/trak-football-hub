import { useSyncExternalStore } from 'react'
import type { FamilyReport } from '@/lib/player-report'

/* TRAK-1083 (Player reports 10/12, index TRAK-1073): the next objective a player selected in a report's Up next to work
   on first, shown on that report's card. Session only, as the prototype: held in memory, gone on reload and on sign-out
   (AuthContext's clearAccountData). One for each account, report and sending, so another account, another report or the
   same report sent again starts with none, and switching back finds only its own. Never sent anywhere: not to the
   objectives, the report or the onboarding focus (TRAK-1053). */
const memory = new Map<string, string>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach(listener => listener())
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

/** The objective selected for this report, while it is still one of its next objectives, and how to select another. */
export function useReportFocus(userId: string | undefined, one: Pick<FamilyReport, 'evaluation_id' | 'sent_at' | 'report'>) {
  const key = userId ? `${userId}\u0000${one.evaluation_id}\u0000${one.sent_at}` : null
  const id = useSyncExternalStore(subscribe, () => key ? memory.get(key) : undefined)
  const focus = one.report.next_objectives?.find(o => o.id === id)
  const select = (next: string) => { if (key) { memory.set(key, next); changed() } }
  return { focus, select }
}

/** Every account's (sign-out). */
export function forgetFocuses(): void {
  memory.clear()
  changed()
}
