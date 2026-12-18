import type { DayState } from './ReportDayList'

/* TRAK-905: moving through the report day's players, one at a time. */

/** Each state's word, in the list and along the top. */
export const STATE_WORD = { todo: 'seasonPlan:rdToDo', ready: 'seasonPlan:rdReady', sent: 'seasonPlan:rdSent' } as const

type Player = { id: string; name: string }

/** The next player still to do after `from`, going round; none when `from` was the last. */
export function nextToDo<P extends Player>(players: P[], stateOf: (id: string) => DayState, from: string): P | undefined {
  const at = players.findIndex(p => p.id === from)
  return [...players.slice(at + 1), ...players.slice(0, Math.max(at, 0))].find(p => p.id !== from && stateOf(p.id) === 'todo')
}

/** The player before (-1) or after (1) `from` among those still to send, going round. */
export function stepFrom<P extends Player>(players: P[], stateOf: (id: string) => DayState, from: string, by: -1 | 1): P | undefined {
  const open = players.filter(p => stateOf(p.id) !== 'sent')
  const at = open.findIndex(p => p.id === from)
  return at < 0 ? open[0] : open[(at + by + open.length) % open.length]
}
