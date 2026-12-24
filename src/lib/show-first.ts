import { useMutation, useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query'

/* TRAK-991 (Imad, 22 Dec; docs/design-system/feedback-and-loading.md): a safe save shows first. The screen changes at
   once and the save runs behind it; when the save fails, that one change goes back and the screen says so. Not for a
   save that reaches a family (a shared plan, a published report): those wait for the server. */

const turns = new Map<string, Promise<unknown>>()
/** Two saves of the same thing go one after the other, so a quick tap and its undo reach the server in order. */
function inTurn(thing: string, save: () => Promise<void>) {
  const turn = (turns.get(thing) ?? Promise.resolve()).catch(() => {}).then(save)
  turns.set(thing, turn)
  const done = () => { if (turns.get(thing) === turn) turns.delete(thing) }
  turn.then(done, done)
  return turn
}

/** How many saves are on their way under each key: the list is read again after the last, never between two. */
const waiting = new WeakMap<QueryClient, Map<string, number>>()
function count(client: QueryClient, key: string, by: 1 | -1) {
  const counts = waiting.get(client) ?? new Map<string, number>()
  waiting.set(client, counts)
  const left = (counts.get(key) ?? 0) + by
  counts.set(key, left)
  return left
}

export function useShowFirst<V>({ reads, thing, save, show, onFailed }: {
  /** The queries the change is drawn from. */
  reads: QueryKey
  /** What is being changed (a to-do's id). */
  thing: (change: V) => string
  save: (change: V) => Promise<void>
  /** Draws the change and returns how to take only that change back: another may have been made meanwhile. */
  show: (change: V, client: QueryClient) => () => void
  /** Runs even when the button that was tapped is gone. */
  onFailed?: (error: Error & { code?: string }, change: V) => void
}) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (change: V) => inTurn(`${JSON.stringify(reads)} ${thing(change)}`, () => save(change)),
    // What settles is what was read when it was tapped: the screen may be on another event by then.
    onMutate: async (change: V) => {
      count(client, JSON.stringify(reads), 1)
      await client.cancelQueries({ queryKey: reads })
      return { reads, takeBack: show(change, client) }
    },
    onError: (error: Error & { code?: string }, change, tapped) => { tapped?.takeBack(); onFailed?.(error, change) },
    onSettled: (_data, _error, _change, tapped) => {
      if (tapped && count(client, JSON.stringify(tapped.reads), -1) === 0) void client.invalidateQueries({ queryKey: tapped.reads })
    },
  })
}
