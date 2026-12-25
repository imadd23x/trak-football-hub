import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useFeature } from '@/components/trak/parked'
import type { Json, Tables } from '@/integrations/supabase/types'
import { WEEK, trainingEnd } from '@/lib/training/sessions'
import type { NearMatch, SavedPractice } from '@/lib/training/plans'
import { partsFromSaved, toSave, type Part, type SavedPart } from '@/lib/training/parts'
import { sessionParts, withoutGone } from '@/lib/training/build'
import type { Again } from '@/lib/training/next'
import type { EventRow } from '@/lib/coach-events'
import { clubDrillFromRow, type ClubDrill } from '@/lib/training/club'
import { objectiveKey, type ObjectiveKey } from '@/lib/objective-words'

/* TRAK-294 (Training 1/5): the coach's own trainings for Training home, not cancelled (a published event is cancelled,
   never deleted), from a week ago on. (Coach-made drills left on 8 Nov; TRAK-390 bookmarks Library drills instead.)
   TRAK-295 (Training 2/5): one training, its plan, which trainings are planned, and saving a plan whole.
   TRAK-297 (Training 4/5): every planned session, to copy. Nothing new is stored: a past session is its plan.
   TRAK-298 (Training 5/5): which trainings have their register taken (the loop's Who's here and Close).
   TRAK-339 (Training redo 1/5, spec TRAK-338): each training's Notes, how many came, every past training, and the
   message to families the card shows from Logistics. */

export type Training = Pick<Tables<'coach_calendar_events'>, 'id' | 'squad' | 'title' | 'published' | 'status' | 'starts_at'
  | 'ends_at' | 'event_date' | 'start_time' | 'venue' | 'family_note'>

const TRAINING_COLUMNS = 'id, squad, title, published, status, starts_at, ends_at, event_date, start_time, venue, family_note'

export function useTrainings() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'trainings'],
    enabled: !!user,
    queryFn: async (): Promise<Training[]> => {
      // A training a week and a day ago can still have ended inside the last seven days (one with no time lasts all day).
      const from = new Date(Date.now() - WEEK - 24 * 60 * 60_000).toISOString()
      const { data, error } = await supabase.from('coach_calendar_events')
        .select(TRAINING_COLUMNS)
        .eq('coach_user_id', user!.id).eq('event_type', 'training').neq('status', 'cancelled').gte('starts_at', from)
        .order('starts_at')
      if (error) throw error
      return data ?? []
    },
  })
}

/** One of the coach's trainings, cancelled or not, or null when it isn't theirs or isn't a training. TRAK-456: the whole
 *  row, as a match's page reads its match, for its Logistics and Share. */
export function useTraining(eventId: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training', eventId],
    enabled: !!user && !!eventId,
    queryFn: async (): Promise<(Training & EventRow) | null> => {
      const { data, error } = await supabase.from('coach_calendar_events').select('*')
        .eq('id', eventId!).eq('coach_user_id', user!.id).eq('event_type', 'training').maybeSingle()
      // An address that isn't a training's id (a typo, a shortened link): the database refuses it as malformed (22P02).
      // That's no such training, not a lost connection.
      if (error?.code === '22P02') return null
      if (error) throw error
      return data
    },
  })
}

const PRACTICE_COLUMNS = 'position, name, minutes, how, tell, area, numbers, direction, targets, conditions, source, drill_id, library_session, part, part_type, trak_drill, players_kind, group_size, trak_level, club_drill, time_label'
export type Plan = { updatedAt: string; note: string; practices: SavedPractice[] }

/** A training's plan, or null before its first save. Only its coach reads it (the database's rule). */
export function usePlan(eventId: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-plan', eventId],
    enabled: !!user && !!eventId,
    queryFn: () => readPlan(eventId!),
  })
}

async function readPlan(eventId: string): Promise<Plan | null> {
  const plan = await supabase.from('training_plans').select('updated_at, note').eq('event_id', eventId).maybeSingle()
  // The same malformed address (22P02), read for its plan: there is no plan.
  if (plan.error?.code === '22P02') return null
  if (plan.error) throw plan.error
  if (!plan.data) return null
  const practices = await supabase.from('training_plan_practices').select(PRACTICE_COLUMNS)
    .eq('event_id', eventId).order('position')
  if (practices.error) throw practices.error
  return { updatedAt: plan.data.updated_at, note: plan.data.note, practices: practices.data ?? [] }
}

/** The trainings the coach has planned. The database returns only their own plans. */
export function usePlannedTrainings(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-plans'],
    enabled: !!user && enabled,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await supabase.from('training_plans').select('event_id')
      if (error) throw error
      return new Set((data ?? []).map(plan => plan.event_id))
    },
  })
}

/** The coach's trainings whose register is taken, to the completed session it made (one per event, TRAK-138). */
export function useRegisters() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-registers'],
    enabled: !!user,
    queryFn: async (): Promise<Map<string, string>> => {
      const { data, error } = await supabase.from('coach_sessions').select('id, event_id')
        .eq('coach_user_id', user!.id).not('event_id', 'is', null)
      if (error) throw error
      return new Map((data ?? []).flatMap(row => row.event_id ? [[row.event_id, row.id] as const] : []))
    },
  })
}

export type PastSession = Training & { practices: SavedPractice[] }

/** Every training the coach has planned, with its practices, newest first. The database returns only their own. */
export function usePastSessions(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'past-sessions'],
    enabled: !!user && enabled,
    queryFn: async (): Promise<PastSession[]> => {
      const plans = await supabase.from('training_plans').select('event_id')
      if (plans.error) throw plans.error
      const ids = (plans.data ?? []).map(plan => plan.event_id)
      if (!ids.length) return []
      const [events, practices] = await Promise.all([
        supabase.from('coach_calendar_events').select(TRAINING_COLUMNS).eq('coach_user_id', user!.id).in('id', ids),
        supabase.from('training_plan_practices').select(`event_id, ${PRACTICE_COLUMNS}`).in('event_id', ids).order('position'),
      ])
      if (events.error) throw events.error
      if (practices.error) throw practices.error
      return (events.data ?? []).map(event => ({
        ...event,
        practices: (practices.data ?? []).filter(p => p.event_id === event.id).map(({ event_id: _e, ...p }) => p),
      })).filter(session => session.practices.length > 0)
        .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
    },
  })
}

/** Saves the whole plan in one go (save_training_plan: every part or none), with the coach's note. The training's
 *  draft goes with it (TRAK-340). */
export function useSavePlan(eventId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ parts, note }: { parts: Part[]; note: string }) => savePlan(eventId, parts, note),
    onSuccess: () => planChanged(client, user?.id, eventId),
  })
}

async function savePlan(eventId: string, parts: Part[], note: string) {
  const { error } = await supabase.rpc('save_training_plan', { p_event_id: eventId, p_practices: toSave(parts), p_note: note.trim() })
  if (error) throw error
}

/** Every list that shows a training's plan, read again. */
const planChanged = (client: QueryClient, uid: string | undefined, eventId: string) =>
  Promise.all(['training-plan', 'training-plans', 'past-sessions', 'past-trainings', 'training-drafts']
    .map(key => client.invalidateQueries({ queryKey: key === 'training-plan' ? ['coach', uid, key, eventId] : ['coach', uid, key] })))

/* ── TRAK-340: drafts ─────────────────────────────────────────────────── */

export type Draft = { step: number; parts: Part[]; note: string; updatedAt: string }

const asDraft = (row: { step: number; body: Json; updated_at: string }): Draft | null => {
  const body = row.body as { parts?: Part[]; note?: string } | null
  return Array.isArray(body?.parts) ? { step: row.step, parts: body!.parts!, note: body!.note ?? '', updatedAt: row.updated_at } : null
}

/** The trainings the coach has a draft for, with where they stopped. Only their own. */
export function useDrafts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-drafts'],
    enabled: !!user,
    queryFn: async (): Promise<Map<string, Draft>> => {
      const { data, error } = await supabase.from('training_plan_drafts').select('event_id, step, body, updated_at')
      if (error) throw error
      return new Map((data ?? []).flatMap(row => { const draft = asDraft(row); return draft ? [[row.event_id, draft] as const] : [] }))
    },
  })
}

/** Keeps the planner as it is, to carry on later. Only the coach sees it; it never counts as planned. */
export function useSaveDraft(eventId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ step, parts, note }: { step: number; parts: Part[]; note: string }) => {
      const { error } = await supabase.from('training_plan_drafts')
        .upsert({ event_id: eventId, step: Math.min(step, 12), body: { parts, note } as unknown as Json }, { onConflict: 'event_id' })
        .select('event_id').single()
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['coach', user?.id, 'training-drafts'] }),
  })
}

/* ── TRAK-339: Notes, who came, past trainings ──────────────────────────── */

/** TRAK-929: the Drills tab's builder emptied of drills: its draft goes, so the training reads as it was. */
export function useDropDraft(eventId: string) {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('training_plan_drafts').delete().eq('event_id', eventId)
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['coach', user?.id, 'training-drafts'] }),
  })
}

export type Notes = { again: Again | null; note: string }

/** Every training the coach has answered Notes for (or skipped), by training. The database returns only their own. */
export function useNotes(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-notes'],
    enabled: !!user && enabled,
    queryFn: async (): Promise<Map<string, Notes>> => {
      const { data, error } = await supabase.from('training_notes').select('event_id, again, note')
      if (error) throw error
      return new Map((data ?? []).map(row => [row.event_id, { again: row.again as Again | null, note: row.note }]))
    },
  })
}

const NOTHING_NOTED = new Set<string>()

/** TRAK-367: the trainings with Notes saved or skipped, for the pages outside Training that ask for a register. Nothing
 *  where Training is off. */
export function useNotedTrainings(): Set<string> {
  const { data } = useNotes(useFeature('training'))
  return useMemo(() => data ? new Set(data.keys()) : NOTHING_NOTED, [data])
}

/** Saves a training's Notes; no answer and no note is a skip. Either way the training leaves the Next training card. */
export function useSaveNotes() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ eventId, again, note }: { eventId: string } & Notes) => {
      const { error } = await supabase.from('training_notes')
        .upsert({ event_id: eventId, again, note: note.trim() }, { onConflict: 'event_id' }).select('event_id').single()
      if (error) throw error
    },
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: ['coach', user?.id, 'training-notes'] }),
      client.invalidateQueries({ queryKey: ['coach', user?.id, 'past-trainings'] }),
    ]),
  })
}

/** How many were marked present in each register taken, by the session it made. */
export function useHere(sessionIds: string[]) {
  const { user } = useAuth()
  const ids = [...new Set(sessionIds)].sort()
  return useQuery({
    queryKey: ['coach', user?.id, 'training-here', ids],
    enabled: !!user && ids.length > 0,
    queryFn: async (): Promise<Map<string, number>> => {
      const { data, error } = await supabase.from('session_attendance').select('session_id').in('session_id', ids).eq('status', 'present')
      if (error) throw error
      const counts = new Map(ids.map(id => [id, 0]))
      for (const row of data ?? []) counts.set(row.session_id, (counts.get(row.session_id) ?? 0) + 1)
      return counts
    },
  })
}

export type PastTraining = Training & { practices: SavedPractice[]; planned: boolean; notes: Notes | null }

const PAST_SHOWN = 100

/** The coach's trainings that are over, newest first (the last 100), published and not cancelled: each with its plan,
 *  if it had one, and its Notes. TRAK-939: a draft was never the squad's, so it never becomes a past training. */
export function usePastTrainings() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'past-trainings'],
    enabled: !!user,
    queryFn: async (): Promise<PastTraining[]> => {
      const now = Date.now()
      const events = await supabase.from('coach_calendar_events').select(TRAINING_COLUMNS)
        .eq('coach_user_id', user!.id).eq('event_type', 'training').eq('published', true).neq('status', 'cancelled')
        .lte('starts_at', new Date(now).toISOString()).order('starts_at', { ascending: false }).limit(PAST_SHOWN)
      if (events.error) throw events.error
      const over = (events.data ?? []).filter(event => trainingEnd(event) <= now)
        .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))
      const ids = over.map(event => event.id)
      if (!ids.length) return []
      const [plans, practices, notes] = await Promise.all([
        supabase.from('training_plans').select('event_id').in('event_id', ids),
        supabase.from('training_plan_practices').select(`event_id, ${PRACTICE_COLUMNS}`).in('event_id', ids).order('position'),
        supabase.from('training_notes').select('event_id, again, note').in('event_id', ids),
      ])
      if (plans.error) throw plans.error
      if (practices.error) throw practices.error
      if (notes.error) throw notes.error
      const planned = new Set((plans.data ?? []).map(plan => plan.event_id))
      return over.map(event => {
        const note = notes.data?.find(n => n.event_id === event.id)
        return {
          ...event,
          planned: planned.has(event.id),
          practices: (practices.data ?? []).filter(p => p.event_id === event.id).map(({ event_id: _e, ...p }) => p),
          notes: note ? { again: note.again as Again | null, note: note.note } : null,
        }
      })
    },
  })
}

/** TRAK-342: how many players a training's squad has (its whole roster when it has none), the number a plan is made
 *  for. Players whose coach left don't count. */
export function useSquadSize(squad: string | null) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'squad-size', squad],
    enabled: !!user,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.from('squad_players').select('id, age_group, status').eq('coach_user_id', user!.id)
      if (error) throw error
      return (data ?? []).filter(p => p.status !== 'coach_departed' && (squad == null || p.age_group?.trim() === squad)).length
    },
  })
}

/* ── TRAK-638: club drills ────────────────────────────────────────────────── */

/** The academy's own drills (TRAK-636), in the club's order. None when the academy has no club drills or its
 *  club_drills switch is off: the database shows a coach only their own academy's, and only while it's on. */
export function useClubDrills() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'club-drills'],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ClubDrill[]> => {
      const { data, error } = await supabase.from('club_drills').select('*').order('position').order('name')
      if (error) throw error
      return (data ?? []).map(clubDrillFromRow)
    },
  })
}

/** Short-lived links to club drill pictures (a private bucket), by picture name. A picture the coach can't read
 *  has no link, and its card shows no picture. */
export function useClubPictures(names: readonly string[]) {
  const wanted = [...new Set(names.filter(Boolean))].sort()
  return useQuery({
    queryKey: ['club-drill-pictures', wanted],
    // Each picture has its place already (Arriving).
    meta: { movesNothing: true },
    enabled: wanted.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase.storage.from('club-drills').createSignedUrls(wanted, 60 * 60)
      if (error) throw error
      return Object.fromEntries((data ?? []).filter(x => x.path && x.signedUrl && !x.error).map(x => [x.path as string, x.signedUrl]))
    },
  })
}

/** One of the coach's trainings that used a club drill. */
export type ClubUse = { id: string; title: string; starts_at: string; event_date: string | null; start_time: string | null }

/** TRAK-639: which of the coach's saved trainings used each club drill (its practices name it), by club drill id, oldest
 *  first. TRAK-640: with each training's title and time, for "Used in" on the drill's page. */
export function useClubDrillUses() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'club-drill-uses'],
    enabled: !!user,
    queryFn: async (): Promise<Record<string, ClubUse[]>> => {
      const { data, error } = await supabase.from('training_plan_practices').select('event_id, club_drill').not('club_drill', 'is', null)
      if (error) throw error
      const rows = (data ?? []).filter(r => r.club_drill)
      const ids = [...new Set(rows.map(r => r.event_id))]
      if (!ids.length) return {}
      const events = await supabase.from('coach_calendar_events').select('id, title, starts_at, event_date, start_time').in('id', ids)
      if (events.error) throw events.error
      const byId = new Map((events.data ?? []).map(e => [e.id, e as ClubUse]))
      const uses: Record<string, ClubUse[]> = {}
      for (const row of rows) {
        const event = byId.get(row.event_id)
        if (!event) continue
        const list = uses[row.club_drill!] ??= []
        if (!list.some(u => u.id === event.id)) list.push(event)
      }
      for (const list of Object.values(uses)) list.sort((x, y) => x.starts_at.localeCompare(y.starts_at))
      return uses
    },
  })
}

/** TRAK-642: the coach's matches, for View's note ("4 days before …"). Not cancelled; the type is checked here too. */
export function useNearMatches() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'near-matches'],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<NearMatch[]> => {
      const { data, error } = await supabase.from('coach_calendar_events').select('id, squad, title, opponent, event_date, event_type, status')
        .eq('coach_user_id', user!.id).eq('event_type', 'match').neq('status', 'cancelled')
      if (error) throw error
      return (data ?? []).filter(e => e.event_type === 'match' && e.status !== 'cancelled')
    },
  })
}

/** The coach's academy's name, for "<Academy>'s own". Asked only when it will show (`wanted`). */
export function useAcademyName(wanted = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'academy-name'],
    enabled: !!user && wanted,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.from('coach_details').select('organization_id').eq('user_id', user!.id).maybeSingle()
      if (error) throw error
      if (!data?.organization_id) return null
      const org = await supabase.from('organizations').select('name').eq('id', data.organization_id).maybeSingle()
      return (org.data as { name?: string } | null)?.name ?? null
    },
  })
}

/* ── TRAK-390: bookmarks (My drills) ────────────────────────────────────── */

/** The Library drills the coach bookmarked, newest first (Kostas, 8 Nov: My drills = bookmarks). Only their own. */
export function useBookmarks() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'drill-bookmarks'],
    enabled: !!user,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.from('coach_drill_bookmarks').select('drill, created_at')
        .eq('coach_user_id', user!.id).order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []).map(row => row.drill)
    },
  })
}

/** Adds a drill to My drills, or takes it out. Shown at once; put back if the save fails. */
export function useToggleBookmark() {
  const { user } = useAuth()
  const client = useQueryClient()
  const key = ['coach', user?.id, 'drill-bookmarks']
  return useMutation({
    mutationFn: async ({ drill, on }: { drill: string; on: boolean }) => {
      const { error } = on
        ? await supabase.from('coach_drill_bookmarks').insert({ drill })
        : await supabase.from('coach_drill_bookmarks').delete().eq('coach_user_id', user!.id).eq('drill', drill)
      // Already there (added on another device): it's in My drills all the same.
      if (error && !(on && error.code === '23505')) throw error
    },
    onMutate: async ({ drill, on }) => {
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<string[]>(key)
      client.setQueryData<string[]>(key, (now = []) => on ? [drill, ...now.filter(d => d !== drill)] : now.filter(d => d !== drill))
      return { before }
    },
    onError: (_error, _vars, context) => client.setQueryData(key, context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

/* ── TRAK-930: saved sessions (DB17) ─────────────────────────────────────── */

/** A session the coach built to reuse, like a saved workout: no training, only its parts. */
export type SavedSession = { id: string; name: string; parts: Part[]; createdAt: string }

const SESSIONS_KEY = (uid: string | undefined) => ['coach', uid, 'saved-sessions']

/** The coach's saved sessions, newest first. The database returns only their own. */
export function useSavedSessions() {
  const { user } = useAuth()
  return useQuery({
    queryKey: SESSIONS_KEY(user?.id),
    enabled: !!user,
    queryFn: async (): Promise<SavedSession[]> => {
      const { data, error } = await supabase.from('coach_saved_sessions').select('id, name, practices, created_at')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []).map(row => ({ id: row.id, name: row.name, createdAt: row.created_at,
        parts: sessionParts(Array.isArray(row.practices) ? row.practices as unknown as Omit<SavedPart, 'position'>[] : []) }))
    },
  })
}

/** Saves a session: a new one, or the one it edits (`id`). */
export function useKeepSession() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name, parts }: { id?: string | null; name: string; parts: Part[] }) => {
      const row = { name: name.trim(), practices: toSave(parts) }
      const { error } = id ? await supabase.from('coach_saved_sessions').update(row).eq('id', id).select('id').single()
        : await supabase.from('coach_saved_sessions').insert(row).select('id').single()
      if (error) throw error
    },
    onSuccess: () => client.invalidateQueries({ queryKey: SESSIONS_KEY(user?.id) }),
  })
}

/** Deletes a saved session; it leaves the list at once, and comes back if the delete fails. */
export function useDeleteSession() {
  const { user } = useAuth()
  const client = useQueryClient()
  const key = SESSIONS_KEY(user?.id)
  return useMutation({
    mutationFn: async (session: SavedSession) => {
      const { error } = await supabase.from('coach_saved_sessions').delete().eq('id', session.id)
      if (error) throw error
    },
    onMutate: async session => {
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<SavedSession[]>(key)
      client.setQueryData<SavedSession[]>(key, (now = []) => now.filter(s => s.id !== session.id))
      return { before }
    },
    onError: (_error, _session, context) => client.setQueryData(key, context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  })
}

/** Undo for a delete: the session back as it was, in its place (its id and when it was made). Plain, so a toast's Undo
 *  works after the page that deleted it has gone. */
export async function putSessionBack(client: QueryClient, uid: string | undefined, session: SavedSession) {
  const { error } = await supabase.from('coach_saved_sessions')
    .insert({ id: session.id, name: session.name, practices: toSave(session.parts), created_at: session.createdAt }).select('id').single()
  await client.invalidateQueries({ queryKey: SESSIONS_KEY(uid) })
  if (error) throw error
}

/** Which of the parts' club drills and coach's own drills are still there (the database shows only those the coach may
 *  use), as drill keys. */
async function aliveDrills(parts: Part[]): Promise<Set<string>> {
  const ids = (pick: (p: Part) => string | null | undefined) => [...new Set(parts.flatMap(p => pick(p) ? [pick(p)!] : []))]
  const club = ids(p => p.drill?.source === 'club' ? p.drill.club_drill : null), own = ids(p => p.drill?.drill_id)
  const [c, o] = await Promise.all([
    club.length ? supabase.from('club_drills').select('id').in('id', club) : null,
    own.length ? supabase.from('coach_drills').select('id').in('id', own) : null,
  ])
  if (c?.error) throw c.error
  if (o?.error) throw o.error
  return new Set([...(c?.data ?? []).map(r => `club:${r.id}`), ...(o?.data ?? []).map(r => `drill:${r.id}`)])
}

/** What a training had before a saved session replaced it: its saved plan, and its draft. */
export type Replaced = { eventId: string; plan: Plan | null; draft: Draft | undefined }

/** Uses a saved session for a training: its plan becomes the session's (save_training_plan, as the builder saves), the
 *  training's note kept. A drill gone since leaves its part empty. Returns what the training had, for Undo. */
export function useUseSession() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ session, eventId }: { session: SavedSession; eventId: string }): Promise<Replaced> => {
      const [plan, alive] = await Promise.all([readPlan(eventId), aliveDrills(session.parts)])
      const draft = client.getQueryData<Map<string, Draft>>(['coach', user?.id, 'training-drafts'])?.get(eventId)
      await savePlan(eventId, withoutGone(session.parts, alive), plan?.note ?? draft?.note ?? '')
      return { eventId, plan, draft }
    },
    onSuccess: (_replaced, { eventId }) => planChanged(client, user?.id, eventId),
  })
}

/** Undo for Use: the training's saved plan back, and its draft. A plan can't be removed, so this is offered only when
 *  the training had one. Plain, like putSessionBack. */
export async function putPlanBack(client: QueryClient, uid: string | undefined, { eventId, plan, draft }: Replaced) {
  if (plan) {
    const parts = partsFromSaved(plan.practices)
    await savePlan(eventId, withoutGone(parts, await aliveDrills(parts)), plan.note)
  }
  if (draft) {
    const { error } = await supabase.from('training_plan_drafts')
      .upsert({ event_id: eventId, step: Math.min(draft.step, 12), body: { parts: draft.parts, note: draft.note } as unknown as Json }, { onConflict: 'event_id' })
      .select('event_id').single()
    if (error) throw error
  }
  await planChanged(client, uid, eventId)
}

/** TRAK-931: the ready-made season objectives of the squad picked at the top, or of every squad the coach plans on All
 *  (`squad` null), for Drills' "For your objectives". Read again on each visit: the season plan's pages change them. */
export function useObjectiveKeys(squad: string | null) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['coach', user?.id, 'objective-keys', squad],
    enabled: useFeature('season_plan') && !!user,
    staleTime: 0,
    queryFn: async (): Promise<Set<ObjectiveKey>> => {
      let read = supabase.from('season_objectives').select('title, status, season_plans!inner(squad, coach_user_id)').eq('season_plans.coach_user_id', user!.id)
      if (squad) read = read.eq('season_plans.squad', squad)
      const { data, error } = await read
      if (error) throw error
      return new Set(data.flatMap(o => (o.status === 'retired' ? [] : objectiveKey(o.title) ?? [])))
    },
  })
}
