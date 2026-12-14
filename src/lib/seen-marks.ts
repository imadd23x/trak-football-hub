import { useSyncExternalStore } from 'react'
import { supabase } from '@/integrations/supabase/client'
import type { Json } from '@/integrations/supabase/types'

/*
 * TRAK-681 fix 11 (Kostas's 29 Nov review): what a person has already seen is saved on their account, so a new phone,
 * another browser or cleared data doesn't show everything as New again. The browser keeps working from its own copy in
 * localStorage, as before (it works offline and in a private window). On top of it:
 *   - on sign-in, and when the page comes back into view, the account's marks are read and merged into this browser's;
 *   - each time a mark changes here, it's merged with the account's copy and saved back (a second later, once).
 * Which marks: the bell's read and dismissed alerts (player, parent, coach), the bell's first-seen list (New or
 * Changed), the opened marks behind "New" on reports, evaluations, plans and reviews, and (TRAK-834) the badges a
 * player has seen, for "New badge". Each key carries its owner's
 * id, and only the signed-in person's own keys move; the table (user_seen_marks) refuses any other.
 * Not here: the per-event change numbers and copies behind a parent's "Changed" badge and "Time: 18:00 → 19:00".
 * A new browser starts those from what it first shows, so it says less, never something wrong.
 */

type Merge = (here: unknown, account: unknown) => unknown
const ID = '[0-9a-f-]{36}'

const asMap = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const asList = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const num = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null

/** Each map's numbers, keeping the larger (opened at: the latest open counts). */
function keepLatest(here: unknown, account: unknown) {
  const out: Record<string, number> = {}
  for (const [key, value] of [...Object.entries(asMap(account)), ...Object.entries(asMap(here))]) {
    const n = num(value)
    if (n !== null) out[key] = Math.max(out[key] ?? n, n)
  }
  return out
}

/** Each map's numbers, keeping the smaller (first seen: the earliest listing decides New or Changed). */
function keepEarliest(here: unknown, account: unknown) {
  const out: Record<string, number> = {}
  for (const [key, value] of [...Object.entries(asMap(account)), ...Object.entries(asMap(here))]) {
    const n = num(value)
    if (n !== null) out[key] = Math.min(out[key] ?? n, n)
  }
  return out
}

/** Read or unread, alert by alert: read anywhere counts as read. */
function readAnywhere(here: unknown, account: unknown) {
  const out: Record<string, boolean> = {}
  for (const [key, value] of [...Object.entries(asMap(account)), ...Object.entries(asMap(here))]) {
    if (typeof value === 'boolean') out[key] = out[key] === true || value
  }
  return out
}

/** Dismissed anywhere stays dismissed. */
function both(here: unknown, account: unknown) {
  return [...new Set([...asList(account), ...asList(here)].filter((x): x is string => typeof x === 'string'))]
}

const KINDS: [RegExp, Merge][] = [
  [new RegExp(`^trak:(player|parent|coach)-alerts-seen:${ID}(:${ID})?:read$`), readAnywhere],
  [new RegExp(`^trak:(player|parent|coach)-alerts-seen:${ID}(:${ID})?:dismissed$`), both],
  [new RegExp(`^trak:(player|parent)-alerts-events:${ID}$`), keepEarliest],
  [new RegExp(`^trak:family-news-opened:${ID}$`), keepLatest],
  // TRAK-834: badge → when it was first seen; the earliest counts.
  [new RegExp(`^trak:badges-seen:${ID}$`), keepEarliest],
]

/** How a mark merges, or null when the key isn't one that moves with the account. */
export function mergeFor(key: string): Merge | null {
  return KINDS.find(([pattern]) => pattern.test(key))?.[1] ?? null
}

function readHere(key: string): unknown {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : undefined } catch { return undefined }
}
function writeHere(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable: this visit only */ }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

// The browser's marks changed from the account: pages that show them draw again (useSeenMarks).
let version = 0
const listeners = new Set<() => void>()
function changed() { version++; listeners.forEach(listener => listener()) }

/** Draws the caller again when marks arrive from the account. */
export function useSeenMarks() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => version, () => 0)
}

let owner: string | null = null
const waiting = new Set<string>()
let timer: ReturnType<typeof setTimeout> | null = null
export const SAVE_AFTER_MS = 1000

const ownKey = (key: string) => !!owner && key.includes(owner) && !!mergeFor(key)

/** A mark changed in this browser: save it to the account a moment later, once, merged with the account's copy. */
export function noteSeenWrite(key: string) {
  if (!ownKey(key)) return
  waiting.add(key)
  if (!timer) timer = setTimeout(() => { timer = null; void saveWaiting() }, SAVE_AFTER_MS)
}

async function saveWaiting() {
  const keys = [...waiting].filter(ownKey)
  waiting.clear()
  if (!keys.length) return
  // The account's copy first, so another device's marks since the last read aren't written over.
  const { data, error } = await supabase.from('user_seen_marks').select('mark_key, value').in('mark_key', keys)
  if (error) return
  const account = new Map((data ?? []).map(row => [row.mark_key, row.value as unknown]))
  let drew = false
  const rows = keys.map(key => {
    const merged = mergeFor(key)!(readHere(key), account.get(key))
    if (!same(merged, readHere(key))) { writeHere(key, merged); drew = true }
    return { mark_key: key, value: merged as Json }
  }).filter(row => !same(row.value, account.get(row.mark_key)))
  if (drew) changed()
  if (rows.length) await supabase.from('user_seen_marks').upsert(rows, { onConflict: 'user_id,mark_key' })
}

/** On sign-in and when the page comes back: merge the account's marks into this browser's, and save what only this
 *  browser has. A failed read changes nothing; the browser's own marks still work. */
export async function pullSeenMarks(userId: string) {
  owner = userId
  const { data, error } = await supabase.from('user_seen_marks').select('mark_key, value')
  if (error || owner !== userId) return
  let drew = false
  const onAccount = new Set<string>()
  for (const row of data ?? []) {
    const merge = mergeFor(row.mark_key)
    if (!merge || !row.mark_key.includes(userId)) continue
    onAccount.add(row.mark_key)
    const here = readHere(row.mark_key)
    const merged = merge(here, row.value)
    if (!same(merged, here)) { writeHere(row.mark_key, merged); drew = true }
    if (!same(merged, row.value)) noteSeenWrite(row.mark_key)
  }
  // Marks only this browser has (from before this change, or written offline) go up too.
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && !onAccount.has(key) && ownKey(key)) noteSeenWrite(key)
    }
  } catch { /* storage unavailable */ }
  if (drew) changed()
}

/** Signed out: nothing more is saved for the person who left. */
export function forgetSeenOwner() {
  owner = null
  waiting.clear()
  if (timer) { clearTimeout(timer); timer = null }
}
