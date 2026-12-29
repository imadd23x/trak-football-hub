/* TRAK-1049 (Player onboarding 5/11): a player's half-finished answers to the questions on joining, and the screen they
   left. On this device only, one entry for each account and squad row. Deleted when the answers are sent and when anyone
   signs out, so a brother or sister on the same phone never sees them. Read back and checked in joining/started.ts. */
const PREFIX = 'trak:joining:'
const key = (userId: string, squadPlayerId: string) => `${PREFIX}${userId}:${squadPlayerId}`

export function keptJoining(userId: string, squadPlayerId: string): unknown {
  try { return JSON.parse(localStorage.getItem(key(userId, squadPlayerId)) ?? 'null') } catch { return null }
}

export function keepJoining(userId: string, squadPlayerId: string, started: object): void {
  try { localStorage.setItem(key(userId, squadPlayerId), JSON.stringify(started)) } catch { /* private window: the next visit starts over */ }
}

/** One squad's, or everyone's on this device (sign-out). */
export function forgetJoining(userId?: string, squadPlayerId?: string): void {
  try {
    if (userId && squadPlayerId) localStorage.removeItem(key(userId, squadPlayerId))
    else for (const one of Object.keys(localStorage)) if (one.startsWith(PREFIX)) localStorage.removeItem(one)
  } catch { /* storage unavailable: nothing was kept */ }
}
