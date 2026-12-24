import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bone, BONE_CARD, Outline } from '@/components/coach/Outline'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { Textarea } from '@/components/arc/textarea/textarea'
import { Input } from '@/components/arc/input/input'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { SliderInput } from '@/components/trak/SliderInput'
import { StageButtons } from '@/components/trak/StageButtons'
import { ReportPopup } from '@/components/coach/squad/PlayerReport'
import { remember, remembered } from '@/lib/screen-memory'
import { trackEvent } from '@/lib/telemetry'
import { BANDS } from '@/lib/types'
import { scoreToBand } from '@/lib/rating-engine'
import { i18n, useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { bandWord } from '@/lib/band-words'
import {
  NOTE_MAX, allSet, asSaved, bandMove, bandOf, evalDay, startEntry, toPublish,
  type EvaluationEntry, type Ratings,
} from '@/lib/evaluation'
import { AREA_WORD, SIX_AREAS, STAGES, isStage, lowBands, type Scheme } from '@/lib/rating-areas'
import {
  PROGRESS_OPTIONS, allRated, progressLabel, cleanAddition, emptyObjectives, homeworkToSend, isProgress, openAfter, toObjectivesPayload,
  type HomeworkPick, type ObjectivesEntry, type Progress,
} from '@/lib/objective-progress'
import { MAX_PLAYER_OBJECTIVES, PLAYER_OBJECTIVE_MAX } from '@/lib/player-objectives'
import { seasonEvaluationsKey, sentOnDayKey } from './useEvaluation'
import { objectiveProgressKey, stuckObjectivesKey } from './useObjectiveProgress'
import { playerObjectivesKey } from './usePlayerObjectives'
import { shownObjective } from '@/lib/objective-words'
import type { Band, Reflection } from '@/lib/self-reflection'
import { ReflectionCard, TheirWord } from './ReflectionParts'
import { BandHomework, type LastHomework } from './HomeworkParts'
import { homeworkName } from '@/lib/training/library/homework'
import { AllSent, BandChip, DayCard, DayFilters, DayList, SendConfirm, type DayFilter, type DayRow, type DayState } from './ReportDayList'
import { coachHomeworkKey } from './useHomework'
import { ReportRail } from './ReportRail'
import { nextToDo } from './report-steps'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-364 (Season plan 16/18, spec TRAK-348; mockup: Evaluation, Players → Publish), TRAK-531 (Reports 8/10, Imad
   21 Nov): report day. Every consented player of the squad, each starting from his latest assessment: his six ratings,
   and his objectives' answers from one since the last report day; the band follows the six. A name opens that player
   alone: the ratings, last time's band, his objectives and an optional note to him and his parents, which goes in both
   copies of the report. Preview shows his report as Send will store it; "Send {name}'s report" sends his alone, and the
   list then says Sent. "Send to N players" sends the rest, and closes the day. A player with no ratings yet starts at 5
   each, as the assessment does, and has to be opened before he is sent: no band is made up for a child the coach hasn't
   rated. A send writes all its players or nothing: a failed one keeps everything entered, on the screen and while the
   coach is away from it.
   TRAK-821: with idp, the day's self-reflections: how many are in with Remind, each player's on their page with Add for
   their choice, and their word on each objective once the coach has picked theirs (ReflectionParts).
   TRAK-826: with idp, homework under each band rated low, until the next report day, and last time's (HomeworkParts).
   TRAK-842 (coach fixes 3/6, Imad 15 Dec): one page in place of the two steps. A summary row and one row a player, each
   To do, Ready (Done pressed this time, every objective answered) or Sent (ReportDayList); Send sends the ready ones, and closes the day
   when they are all that's left. On a laptop the list and the open player sit side by side, the first still to do open
   until the coach picks another; on a phone the player's page replaces the list. A player's rating bands are cards,
   two by two where there's room, each with its slider, last time's value and its homework; then the objectives, the
   note and one bar: Preview and Done.
   TRAK-905 (Reports, rethought 1/4, Imad 18 Dec): a player opens on his own screen on every size, at his own address,
   with every player of the day along the top (ReportRail). Done opens the next still to do, and after the last, the
   list; until every objective has an answer it says how many are left.
   TRAK-906 (Reports, rethought 2/4): the list is one card for where the day stands (DayCard), with Send in it alone,
   asking first; All, To do, Ready and Sent above the players. Once all are sent, AllSent. */

const REPORTS = '/coach/evaluation'

const first = (name: string) => name.trim().split(/\s+/)[0] || name

export type EvaluationPlayer = { id: string; name: string; detail: string }

/** Last time's value of one rating band: "6 · Steady", or its stage. */
function lastValue(value: number | undefined, scheme: Scheme): string | null {
  if (value == null) return null
  if (scheme.scale === 'stages') return isStage(value) ? i18n.t(STAGES[value].word) : null
  const band = BANDS.find(b => b.word.toLowerCase() === scoreToBand(value))
  return band ? `${value} (${bandWord(band.word)})` : String(value)
}

/** The report day `dueOn`. `players` are the consented players of the squad; `latest` each one's latest ratings;
 *  `sent` those already sent their report on this day. `scheme`: what the squad rates (TRAK-813). */
export function EvaluationSteps({ coachId, planId, squad, dueOn, lastReportDay, players, waiting, latest, sent, answersOf, objectivesOf, onPublished, onRefused, scheme = SIX_AREAS, reflections, homeworkUntil = null, nextOn = null, lastHomework }: {
  coachId: string
  planId: string
  squad: string
  dueOn: string
  /** The last report day sent before this one, which the report counts from. */
  lastReportDay: string | null
  players: EvaluationPlayer[]
  /** Waiting for a parent: not in the report day, as nothing is recorded about them. */
  waiting: string[]
  latest: Map<string, Ratings>
  sent: Set<string>
  /** His latest answer to each objective since the last report day, where the objectives start. */
  answersOf: (playerId: string) => Partial<Record<string, Progress>> | undefined
  /** TRAK-365: a player's open objectives, which the report day asks Progress for. */
  objectivesOf: (playerId: string) => { id: string; title: string }[]
  /** The day is closed: how many reports it sent, all told. */
  onPublished: (players: number) => void
  /** The database refused a player (consent withdrawn, a player gone): read the squad again. */
  onRefused: () => void
  scheme?: Scheme
  /** TRAK-821: the day's self-reflections by player, with the idp switch on; none without it. */
  reflections?: Map<string, Reflection>
  /** TRAK-826: the next report day, which homework runs until; none at the season's last, or without idp. */
  homeworkUntil?: string | null
  /** TRAK-906: the next report day; none after the season's last. */
  nextOn?: string | null
  /** TRAK-826: last report day's homework by band, with how much was done. */
  lastHomework?: (playerId: string) => Partial<Record<Band, LastHomework>> | undefined
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const navigate = useNavigate()
  const { playerId } = useParams()
  const stages = scheme.scale === 'stages'
  // Six keeps its old address; four keeps its own, so ratings kept on one scale never open on another.
  const memory = `evaluation:${planId}:${dueOn}${scheme === SIX_AREAS ? '' : `:${scheme.scale}`}`
  const [entries, setEntries] = useState<Record<string, EvaluationEntry>>(() => remembered<Record<string, EvaluationEntry>>(memory, coachId) ?? {})
  const [objectives, setObjectives] = useState<Record<string, ObjectivesEntry>>(() => remembered<Record<string, ObjectivesEntry>>(`${memory}:objectives`, coachId) ?? {})
  const [filter, setFilter] = useState<DayFilter>('all')
  const [confirm, setConfirm] = useState(false)
  // TRAK-908: the pop-up: Preview, or a sent player's report. What it shows stays while it closes.
  const [shown, setShown] = useState<{ id: string; name: string; sent: boolean } | null>(null)
  const [showing, setShowing] = useState(false)
  const show = (p: { id: string; name: string }, sent: boolean) => { setShown({ id: p.id, name: p.name, sent }); setShowing(true) }
  const [sentNow, setSentNow] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const entryOf = (id: string) => entries[id] ?? startEntry(latest.get(id), scheme)
  const change = (id: string, next: Partial<EvaluationEntry>) => {
    const all = { ...entries, [id]: { ...entryOf(id), ...next } }
    setEntries(all)
    // Kept while the coach is away from the screen (in memory only, never on the device), so nothing entered is lost.
    remember(memory, coachId, all)
    setProblem(null)
  }
  const objectivesEntry = (id: string): ObjectivesEntry => objectives[id] ?? {
    ...emptyObjectives(),
    progress: Object.fromEntries(objectivesOf(id).flatMap(o => { const said = answersOf(id)?.[o.id]; return said ? [[o.id, said]] : [] })),
  }
  const changeObjectives = (id: string, next: ObjectivesEntry) => {
    const all = { ...objectives, [id]: next }
    setObjectives(all)
    remember(`${memory}:objectives`, coachId, all)
    setProblem(null)
  }
  const setHomework = (id: string, band: Band, pick: HomeworkPick | undefined) => {
    const now = objectivesEntry(id), homework = { ...now.homework }
    if (pick) homework[band] = pick
    else delete homework[band]
    changeObjectives(id, { ...now, homework })
  }
  // Homework goes only for a band still rated low when it's sent: raising the band takes it away.
  const lowOf = (id: string) => (homeworkUntil ? lowBands(entryOf(id).ratings, scheme) : [])
  const toSend = players.filter(p => !sent.has(p.id))
  const isRated = (entry: EvaluationEntry) => entry.rated && allSet(entry.ratings, scheme)
  // Ready once the coach has pressed Done on it this time: last time's ratings alone don't make a report.
  const stateOf = (id: string): DayState => sent.has(id) ? 'sent'
    : entryOf(id).done && isRated(entryOf(id)) && allRated(objectivesOf(id), objectivesEntry(id)) ? 'ready' : 'todo'
  const ready = toSend.filter(p => stateOf(p.id) === 'ready')
  const todo = toSend.filter(p => stateOf(p.id) === 'todo')

  const send = useMutation({
    // `close`: the last of the day's reports, which closes it; a send that leaves some still to do keeps it open.
    mutationFn: async ({ ids, close }: { ids: string[]; close: boolean }) => {
      const { data, error } = await supabase.rpc('publish_evaluation_with_objectives', {
        p_plan_id: planId, p_due_on: dueOn, p_players: toPublish(ids, Object.fromEntries(ids.map(id => [id, entryOf(id)])), scheme),
        p_objectives: toObjectivesPayload(ids, objectivesOf, Object.fromEntries(ids.map(id => [id, objectivesEntry(id)])), lowOf),
        p_close: close,
      })
      if (error) throw error
      return data as { evaluation_id?: string; assessments?: { squad_player_id: string; assessment_id: string }[] } | null
    },
    onSuccess: async (result, { ids, close }) => {
      // J7 counts each assessment the coach writes, a report day's as a session's.
      for (const row of result?.assessments ?? []) {
        const entry = entryOf(row.squad_player_id)
        void trackEvent('assessment_submitted', {
          mode: 'evaluation', players: ids.length, assessment_id: row.assessment_id, squad_player_id: row.squad_player_id,
          band: stages ? null : bandOf(entry.ratings, scheme).word.toLowerCase(), updated: false, has_message: entry.note.trim().length > 0,
        })
      }
      // Sent at once, before the day's list is read again, so nobody shows as still to send.
      if (result?.evaluation_id) client.setQueryData(sentOnDayKey(coachId, result.evaluation_id), (had: Set<string> | undefined) => new Set([...(had ?? []), ...ids]))
      if (close) {
        remember(memory, coachId, undefined)
        remember(`${memory}:objectives`, coachId, undefined)
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: seasonEvaluationsKey(coachId) }),
        client.invalidateQueries({ queryKey: objectiveProgressKey(coachId) }),
        client.invalidateQueries({ queryKey: stuckObjectivesKey(coachId) }),
        client.invalidateQueries({ queryKey: playerObjectivesKey(coachId) }),
        client.invalidateQueries({ queryKey: coachHomeworkKey(coachId) }),
        client.invalidateQueries({ queryKey: ['coach', coachId, 'squad-roster'] }),
        ...ids.map(id => client.invalidateQueries({ queryKey: ['coach', coachId, 'sent-reports', id] })),
      ])
      setConfirm(false)
      if (close) onPublished(players.length)
      else {
        setSentNow(ids.length)
        setShowing(false)
        setFilter('all')
      }
    },
    onError: (error: { code?: string; message?: string }) => {
      // The database says why it refused (a child waiting for a parent, already sent; TRAK-826: homework on a band no
      // longer low, after the season's last report day) in words for the coach.
      setConfirm(false)
      setProblem((error.code === 'P0001' || error.code === '42501' || error.code === '22023') && error.message ? t('seasonPlan:rdRefused', { message: refusalText(error.message) }) : t('seasonPlan:rdSendFailed'))
      if (error.code === '42501') onRefused()
    },
  })

  // The open player is the address's; one already sent, or no longer in the day, opens the list.
  const open = toSend.find(p => p.id === playerId)
  const missing = !!playerId && !open
  useEffect(() => { if (missing) navigate(REPORTS, { replace: true }) }, [missing, navigate])
  // From the list a player is a step forward; from one player to the next, the same step, so Back returns to the list.
  const pick = (id: string, from: 'list' | 'player') => {
    setSentNow(null)
    setShowing(false)
    navigate(`${REPORTS}/${id}`, { replace: from === 'player' })
    window.scrollTo({ top: 0 })
  }
  const done = (id: string) => {
    change(id, { rated: true, done: true })
    const next = nextToDo(players, stateOf, id)
    if (next) pick(next.id, 'player')
    else navigate(REPORTS)
  }

  // TRAK-908: Preview, the open player's report as Send will store it, in a pop-up over their sheet.
  const previewOf = (id: string) => {
    const entry = entryOf(id), objectives = objectivesEntry(id)
    return { ratings: asSaved(entry.ratings, scheme), progress: objectives.progress, note: entry.note, add: objectives.add,
      choice: reflections?.get(id)?.next_title,
      homework: homeworkUntil ? homeworkToSend(objectives, lowOf(id)).map(h => ({ ...h, id: h.area, ends_on: homeworkUntil })) : undefined }
  }
  const popup = shown && <ReportPopup open={showing} onClose={() => setShowing(false)} playerId={shown.id} name={shown.name} coachId={coachId}
    reportDay={dueOn} lastReportDay={lastReportDay} entry={shown.sent ? undefined : previewOf(shown.id)} />

  let player = null
  if (open) {
    const entry = entryOf(open.id), before = latest.get(open.id) ?? null, name = first(open.name)
    const left = objectivesOf(open.id).filter(o => !objectivesEntry(open.id).progress[o.id]).length
    const reflection = reflections?.get(open.id)
    const choice = reflection?.next_title?.toLowerCase()
    const added = !!choice && [...objectivesOf(open.id).map(o => o.title), ...objectivesEntry(open.id).add].some(title => title.toLowerCase() === choice)
    // Two at a time, as the report day's own Add: false when there's no room.
    const addChoice = () => {
      const now = objectivesEntry(open.id)
      if (!reflection?.next_title || openAfter(objectivesOf(open.id), now) >= MAX_PLAYER_OBJECTIVES) return false
      changeObjectives(open.id, { ...now, add: [...now.add, reflection.next_title] })
      return true
    }
    // TRAK-907: one sheet, no cards inside it: who, their self-reflection, a row per band, the objectives, the note, and
    // Preview and Done in a bar that stays in reach at the bottom.
    player = <article aria-labelledby="report-player" className="grid gap-8 rounded-2xl border border-line bg-surface px-5 pt-5 laptop:px-8 laptop:pt-8">
      <header className="flex flex-wrap items-center gap-4">
        <PlayerFace name={open.name} playerId={open.id} size="lg" aria-hidden />
        <div className="grid min-w-0 flex-1 gap-1">
          <h1 id="report-player" className="break-words text-card font-medium tracking-[-0.01em] text-ink laptop:text-title">{open.name}</h1>
          {open.detail && <p className="text-caption text-ink-3">{open.detail}</p>}
        </div>
        {!stages && <p className="flex basis-full items-center gap-2.5 tablet:grid tablet:basis-auto tablet:justify-items-end tablet:gap-1.5">
          <span className="text-caption font-semibold text-ink-2">{t('seasonPlan:rdOverall')}</span>
          <BandChip ratings={entry.ratings} scheme={scheme} move={before ? bandMove(entry.ratings, before, scheme) : null} />
        </p>}
      </header>
      {reflection && <ReflectionCard flat name={name} squad={squad} reflection={reflection} added={added} onAdd={addChoice} />}
      <section aria-labelledby="evaluation-ratings" className="grid gap-1">
        <h2 id="evaluation-ratings" className={SECTION_LABEL}>{t(scheme === SIX_AREAS ? 'seasonPlan:rdRatings' : 'coachSquad:reportBands')}</h2>
        {/* A row per band: its slider (or stages) with the number and band word, then last time beside it where there's
            room; homework under it while the band is rated low. */}
        <div className="grid divide-y divide-line">
          {scheme.keys.map(key => {
            const set = (value: number) => change(open.id, { ratings: { ...entry.ratings, [key]: value } })
            const band = key as Band, last = lastHomework?.(open.id)?.[band], was = lastValue(before?.[key], scheme)
            const low = scheme !== SIX_AREAS && lowOf(open.id).includes(band)
            return <div key={key} className="grid items-center gap-x-8 gap-y-2 py-4 tablet:grid-cols-[minmax(0,1fr)_200px]">
              {stages ? <StageButtons label={t(AREA_WORD[key])} value={entry.ratings[key]} onChange={set} />
                : <SliderInput label={t(AREA_WORD[key])} value={entry.ratings[key]} onChange={set} />}
              {(was || last) && <p className="grid gap-0.5 text-caption text-ink-3">
                {was && <span>{t('seasonPlan:rdLastTime', { value: was })}</span>}
                {last && <span>{t('seasonPlan:hwLast', { drill: homeworkName(last), done: last.done, total: last.total })}</span>}
              </p>}
              {low && <div className="tablet:col-span-2"><BandHomework band={band} low pick={objectivesEntry(open.id).homework?.[band]}
                until={homeworkUntil ?? ''} onChange={pick => setHomework(open.id, band, pick)} /></div>}
            </div>
          })}
        </div>
      </section>
      <ObjectivesSection flat name={name} open={objectivesOf(open.id)} entry={objectivesEntry(open.id)} onChange={next => changeObjectives(open.id, next)}
        theirs={reflection && Object.fromEntries(reflection.objectives.map(o => [o.objective_id, o.word]))} />
      <Textarea label={t('seasonPlan:rdNoteLabel', { name })} rows={3}
        maxLength={NOTE_MAX} value={entry.note} placeholder={t('seasonPlan:rdNotePlaceholder')}
        onChange={event => change(open.id, { note: event.target.value.slice(0, NOTE_MAX) })} />
      <div className="sticky bottom-0 z-10 -mx-5 flex justify-end gap-2.5 rounded-b-2xl border-t border-line bg-surface/95 px-5 pt-4 backdrop-blur [padding-bottom:max(1rem,env(safe-area-inset-bottom))] laptop:-mx-8 laptop:px-8 laptop:pb-5">
        <Button variant="ghost" size="lg" onClick={() => show(open, false)}>{t('seasonPlan:rdPreview')}</Button>
        {/* Done: ready to send, and the next still to do opens. Until every objective has an answer, how many are left. */}
        <Button size="lg" className="flex-1 tablet:min-w-[220px] tablet:flex-none" disabled={!allSet(entry.ratings, scheme) || left > 0} onClick={() => done(open.id)}>
          {left ? t('seasonPlan:rdAnswerObjectives', { count: left }) : t('seasonPlan:rdDone')}</Button>
      </div>
    </article>
  }

  // A sent player opens their sent report; the rest, their sheet.
  const openRow = (id: string, from: 'list' | 'player') => {
    const p = players.find(q => q.id === id)
    if (p && stateOf(id) === 'sent') show(p, true)
    else pick(id, from)
  }
  if (open && player) return <div className="arc grid gap-5">
    <ReportRail players={players} stateOf={stateOf} openId={open.id} onOpen={id => openRow(id, 'player')} />
    {player}
    {popup}
  </div>

  const rows: DayRow[] = players.map(p => {
    const entry = entryOf(p.id), before = latest.get(p.id) ?? null, state = stateOf(p.id)
    return { id: p.id, name: p.name, detail: p.detail, state,
      ratings: state === 'ready' ? entry.ratings : null, move: before ? bandMove(entry.ratings, before, scheme) : null }
  })
  const counts = { all: rows.length, todo: todo.length, ready: ready.length, sent: players.length - toSend.length }
  const sendReady = () => { setProblem(null); setSentNow(null); send.mutate({ ids: ready.map(p => p.id), close: ready.length === toSend.length }) }

  if (players.length === 0) return <div className="arc grid gap-4">
    <p className="rounded-2xl border border-line bg-surface p-5 laptop:p-6 text-caption text-ink-2">{t('seasonPlan:rdNobodyCan', { squad })}</p>
    {waiting.length > 0 && <p className="text-caption text-ink-3">{t('seasonPlan:rdWaiting', { names: waiting.join(', ') })}</p>}
  </div>

  return (
    <div className="arc grid gap-5">
      {sentNow !== null && <Alert tone="success" title={t('seasonPlan:rdSentTo', { count: sentNow })} />}
      {/* Everyone sent while the day is still open (the rest left the squad): going home closes it. */}
      {toSend.length === 0 ? <AllSent count={players.length} next={nextOn ? evalDay(nextOn, true) : null} busy={send.isPending}
        onHome={() => send.mutate({ ids: [], close: true }, { onSuccess: () => navigate('/coach/home') })} />
        : <DayCard states={players.map(p => stateOf(p.id))} ready={ready.length} toSend={toSend.length} next={todo[0]}
          onStart={id => pick(id, 'list')} onSend={() => setConfirm(true)}
          reflections={reflections && { done: players.filter(p => reflections.has(p.id)).length, total: players.length, squad, reportDay: dueOn }} />}
      {problem && <Alert tone="danger" title={problem} />}
      <div className="grid gap-4">
        <DayFilters filter={filter} counts={counts} onFilter={setFilter} />
        <DayList rows={filter === 'all' ? rows : rows.filter(row => row.state === filter)} scheme={scheme} onOpen={id => openRow(id, 'list')} />
        {waiting.length > 0 && <p className="text-caption text-ink-3">{t('seasonPlan:rdWaiting', { names: waiting.join(', ') })}</p>}
      </div>
      <SendConfirm open={confirm} onOpenChange={setConfirm} players={ready} busy={send.isPending} onSend={sendReady} />
      {popup}
    </div>
  )
}

/** TRAK-365: a player's open objectives, each Not yet, Some progress, On track or Met (which closes it), and room to add
 *  another while they keep fewer than two open. */
export function ObjectivesSection({ name, open, entry, onChange, theirs, flat = false }: {
  name: string; open: { id: string; title: string }[]; entry: ObjectivesEntry; onChange: (next: ObjectivesEntry) => void
  /** TRAK-821: the player's own word on each objective, from their self-reflection. */
  theirs?: Partial<Record<string, Progress>>
  /** TRAK-907: a section of the report's sheet, not a card of its own. */
  flat?: boolean
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const room = openAfter(open, entry) < MAX_PLAYER_OBJECTIVES
  const addition = cleanAddition(text, [...open.flatMap(o => [o.title, shownObjective(o.title)]), ...entry.add], PLAYER_OBJECTIVE_MAX)
  if (open.length === 0 && !room) return null
  return (
    <section aria-labelledby="evaluation-objectives" className={flat ? 'grid gap-5' : 'grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6'}>
      <div className="grid gap-2">
        {flat ? <h2 id="evaluation-objectives" className={SECTION_LABEL}>{t('seasonPlan:rdObjectives')}</h2>
          : <h3 id="evaluation-objectives" className={SECTION_LABEL}>{t('seasonPlan:rdObjectives')}</h3>}
        {!open.length && <p className="text-caption text-ink-3">{t('seasonPlan:rdNoObjectives', { name })}</p>}
      </div>
      {open.map(o => (
        <div key={o.id} className="grid gap-2">
          <p className="text-caption font-medium text-ink">{shownObjective(o.title)}</p>
          {/* TRAK-534: four answers don't fit a phone's card in one row, so there they sit two by two instead of scrolling out of view.
              TRAK-852 (fault F2): from a tablet up they spread across the track, where they sat bunched at its left. */}
          <SegmentedControl label={t('seasonPlan:rdProgressOn', { title: shownObjective(o.title) })} options={PROGRESS_OPTIONS.map(p => ({ value: p.value, label: progressLabel(p.value) }))} value={entry.progress[o.id] ?? ''}
            className="[&>div]:grid [&>div]:w-full [&>div]:grid-cols-2 tablet:[&>div]:grid-cols-4"
            onValueChange={value => { if (isProgress(value)) onChange({ ...entry, progress: { ...entry.progress, [o.id]: value } }) }} />
          {theirs?.[o.id] && <TheirWord name={name} mine={entry.progress[o.id]} theirs={theirs[o.id]!} />}
        </div>
      ))}
      {entry.add.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{entry.add.map(title => (
        <li key={title} className="flex items-center justify-between gap-3 text-caption text-ink">
          <span className="min-w-0 truncate">{t('seasonPlan:rdNew', { title })}</span>
          <Button variant="ghost" size="sm" aria-label={t('seasonPlan:remove')} onClick={() => onChange({ ...entry, add: entry.add.filter(a => a !== title) })}><Trash2 size={16} aria-hidden="true" /></Button>
        </li>))}
      </ul>}
      {room && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Input label={t('seasonPlan:rdAddAnother')} value={text} maxLength={PLAYER_OBJECTIVE_MAX} placeholder={t('seasonPlan:rdAddPlaceholder')}
              onChange={event => setText(event.target.value)} />
          </div>
          <Button variant="secondary" disabled={!addition} onClick={() => { if (addition) { onChange({ ...entry, add: [...entry.add, addition] }); setText('') } }}>{t('seasonPlan:rdAdd')}</Button>
        </div>
      )}
    </section>
  )
}

/** TRAK-884: Reports as an outline while it loads. TRAK-905: the list (TRAK-906: the card, the chips, the players), or a player's
 *  report (the faces along the top, then his name, ratings and objectives), as the address says. */
export function ReportsOutline({ label, player = false }: { label: string; player?: boolean }) {
  if (player) return <Outline label={label} className="grid content-start gap-5 pt-2">
    <div className="flex items-center gap-3">
      <div className="flex min-w-0 flex-1 gap-1 overflow-hidden px-1.5 py-2">{Array.from({ length: 14 }, (_, i) =>
        <span key={i} className="grid w-[66px] flex-none justify-items-center gap-2 pt-1"><Bone className="size-9 rounded-full" /><Bone className="h-3 w-12" /></span>)}</div>
      <div className="flex flex-none gap-2"><Bone className="size-10 rounded-full" /><Bone className="size-10 rounded-full" /></div>
    </div>
    {/* TRAK-907: the one sheet: who, a row per band, the objectives. */}
    <div className="grid gap-8 rounded-2xl border border-line bg-surface p-5 laptop:p-8">
      <div className="flex items-center gap-4"><Bone className="size-12 rounded-full" /><div className="grid flex-1 gap-1.5"><Bone className="h-7 w-56" /><Bone className="h-4 w-28" /></div>
        <Bone className="hidden h-7 w-24 rounded-full tablet:block" /></div>
      <div className="grid gap-1"><Bone className="h-6 w-32" />
        <div className="grid divide-y divide-line">{[0, 1, 2, 3].map(i => <div key={i} className="grid items-center gap-x-8 gap-y-2 py-4 tablet:grid-cols-[minmax(0,1fr)_200px]">
          <span className="grid gap-3"><span className="flex justify-between"><Bone className="h-5 w-24" /><Bone className="h-5 w-24" /></span><Bone className="h-6 w-full rounded-full" /></span>
          <Bone className="h-5 w-32" />
        </div>)}</div>
      </div>
      <div className="grid gap-3"><Bone className="h-6 w-28" /><Bone className="h-5 w-48" /><Bone className="h-11 w-full rounded-xl" /><Bone className="h-5 w-40" /><Bone className="h-11 w-full rounded-xl" /></div>
    </div>
  </Outline>
  // TRAK-906: as the list: the day's card, the four chips, then the players, two columns on a laptop.
  return <Outline label={label} className="grid gap-5 pt-2">
    <div className={`${BONE_CARD} grid gap-5`}>
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:gap-9">
        <span className="grid gap-2"><Bone className="h-14 w-28 laptop:h-[68px]" /><Bone className="h-5 w-28" /></span>
        <Bone className="h-3.5 rounded tablet:flex-1" />
        <Bone className="h-12 w-full rounded-full tablet:w-56" />
      </div>
      <div className="flex items-center gap-3 border-t border-line pt-4"><Bone className="h-5 w-48" /><Bone className="h-9 w-24 rounded-full" /></div>
    </div>
    <div className="flex gap-2">{['w-16', 'w-20', 'w-20', 'w-16'].map((w, i) => <Bone key={i} className={`h-9 ${w} rounded-full`} />)}</div>
    <div className="grid overflow-hidden rounded-2xl border border-line bg-surface [&>div+div]:border-t [&>div]:border-line laptop:grid-cols-2 laptop:[&>div:nth-child(2)]:border-t-0 laptop:[&>div:nth-child(odd)]:border-r">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="flex min-h-[72px] items-center gap-3 px-4 py-3 laptop:px-5">
        <Bone className="size-9 flex-none rounded-full" />
        <span className="grid min-w-0 flex-1 gap-1.5"><Bone className={`h-5 ${i % 2 ? 'w-2/5' : 'w-1/2'}`} /><Bone className="h-4 w-1/3" /></span>
        <Bone className="h-6 w-16 flex-none rounded-full" />
      </div>)}
    </div>
  </Outline>
}
