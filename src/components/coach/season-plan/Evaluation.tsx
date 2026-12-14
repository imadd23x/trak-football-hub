import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, ChevronLeft } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Alert } from '@/components/arc/alert/alert'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { Stepper } from '@/components/arc/stepper/stepper'
import { Textarea } from '@/components/arc/textarea/textarea'
import { Input } from '@/components/arc/input/input'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { SliderInput } from '@/components/trak/SliderInput'
import { StageButtons } from '@/components/trak/StageButtons'
import { ReportPreview } from '@/components/coach/squad/PlayerReport'
import { reportPeriod } from '@/lib/player-report'
import { remember, remembered } from '@/lib/screen-memory'
import { trackEvent } from '@/lib/telemetry'
import { BANDS } from '@/lib/types'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { bandWord } from '@/lib/band-words'
import {
  NOTE_MAX, allSet, asSaved, bandMove, bandOf, evalDay, ratingsAverage, sameRatings, startEntry, toPublish,
  type EvaluationEntry, type Ratings,
} from '@/lib/evaluation'
import { AREA_WORD, SIX_AREAS, fourLine, lowBands, type Scheme } from '@/lib/rating-areas'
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
import { ReflectionCard, ReflectionsCount, TheirWord } from './ReflectionParts'
import { BandHomework, type LastHomework } from './HomeworkParts'
import { coachHomeworkKey } from './useHomework'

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
   TRAK-826: with idp, homework under each band rated low, until the next report day, and last time's (HomeworkParts). */

const first = (name: string) => name.trim().split(/\s+/)[0] || name
const average = (r: Ratings, scheme: Scheme) => ratingsAverage(r, scheme).toFixed(1)

export type EvaluationPlayer = { id: string; name: string; detail: string }

/** The band chip; none in stages (TRAK-813: stages have no band). */
function BandChip({ ratings, scheme, move = 0 }: { ratings: Ratings; scheme: Scheme; move?: number }) {
  const { t } = useTranslation()
  if (scheme.scale === 'stages') return null
  const band = bandOf(ratings, scheme)
  return <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs"
    style={{ color: 'rgb(var(--t-ink))', background: band.bg, border: `1px solid ${band.border}` }}>
    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ background: band.color }} />
    {bandWord(band.word)}
    {move > 0 && <><ArrowUp size={12} aria-hidden="true" /><span className="sr-only">{t('seasonPlan:rdUpBand')}</span></>}
    {move < 0 && <><ArrowDown size={12} aria-hidden="true" /><span className="sr-only">{t('seasonPlan:rdDownBand')}</span></>}
  </span>
}

/** The report day `dueOn`, Players then Send. `players` are the consented players of the squad; `latest` each one's
 *  latest ratings; `sent` those already sent their report on this day. `scheme`: what the squad rates (TRAK-813). */
export function EvaluationSteps({ coachId, planId, squad, dueOn, periodStart = null, lastReportDay, players, waiting, latest, sent, answersOf, objectivesOf, onPublished, onRefused, scheme = SIX_AREAS, reflections, homeworkUntil = null, lastHomework }: {
  coachId: string
  planId: string
  squad: string
  dueOn: string
  /** TRAK-817: the period's first day, for "Report period 9 Nov to 20 Dec"; without it, the day due. */
  periodStart?: string | null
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
  onPublished: (players: number) => void
  /** The database refused a player (consent withdrawn, a player gone): read the squad again. */
  onRefused: () => void
  scheme?: Scheme
  /** TRAK-821: the day's self-reflections by player, with the idp switch on; none without it. */
  reflections?: Map<string, Reflection>
  /** TRAK-826: the next report day, which homework runs until; none at the season's last, or without idp. */
  homeworkUntil?: string | null
  /** TRAK-826: last report day's homework by band, with how much was done. */
  lastHomework?: (playerId: string) => Partial<Record<Band, LastHomework>> | undefined
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const stages = scheme.scale === 'stages'
  // Six keeps its old address; four keeps its own, so ratings kept on one scale never open on another.
  const memory = `evaluation:${planId}:${dueOn}${scheme === SIX_AREAS ? '' : `:${scheme.scale}`}`
  const [entries, setEntries] = useState<Record<string, EvaluationEntry>>(() => remembered<Record<string, EvaluationEntry>>(memory, coachId) ?? {})
  const [objectives, setObjectives] = useState<Record<string, ObjectivesEntry>>(() => remembered<Record<string, ObjectivesEntry>>(`${memory}:objectives`, coachId) ?? {})
  const [step, setStep] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [sentOne, setSentOne] = useState<string | null>(null)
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
  const moved = (id: string) => { const before = latest.get(id); return !before || !sameRatings(entryOf(id).ratings, before, scheme) }
  const changed = toSend.filter(p => latest.has(p.id) && moved(p.id))
  const isRated = (entry: EvaluationEntry) => entry.rated && allSet(entry.ratings, scheme)
  const unrated = toSend.filter(p => !isRated(entryOf(p.id)))
  const objectivesUnsaid = toSend.filter(p => !allRated(objectivesOf(p.id), objectivesEntry(p.id)))

  const send = useMutation({
    // `close`: the squad's Send, which closes the day; one player's leaves it open for the rest.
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
      if (close) onPublished(ids.length)
      else {
        setSentOne(players.find(p => p.id === ids[0])?.name ?? null)
        setPreview(false)
        setOpenId(null)
      }
    },
    onError: (error: { code?: string; message?: string }) => {
      // The database says why it refused (a child waiting for a parent, already sent; TRAK-826: homework on a band no
      // longer low, after the season's last report day) in words for the coach.
      setProblem((error.code === 'P0001' || error.code === '42501' || error.code === '22023') && error.message ? t('seasonPlan:rdRefused', { message: refusalText(error.message) }) : t('seasonPlan:rdSendFailed'))
      if (error.code === '42501') onRefused()
    },
  })

  const open = toSend.find(p => p.id === openId)
  if (open && preview) {
    const entry = entryOf(open.id)
    return (
      <div className="arc grid gap-5">
        <button type="button" onClick={() => setPreview(false)}
          className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-[15px] font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <ChevronLeft size={16} aria-hidden="true" />{open.name}
        </button>
        <ReportPreview playerId={open.id} name={open.name} coachId={coachId} reportDay={dueOn} lastReportDay={lastReportDay}
          ratings={asSaved(entry.ratings, scheme)} progress={objectivesEntry(open.id).progress} note={entry.note}
          add={objectivesEntry(open.id).add} choice={reflections?.get(open.id)?.next_title}
          homework={homeworkUntil ? homeworkToSend(objectivesEntry(open.id), lowOf(open.id)).map(h => ({ ...h, id: h.area, ends_on: homeworkUntil })) : undefined} />
      </div>
    )
  }
  if (open) {
    const entry = entryOf(open.id), before = latest.get(open.id) ?? null, name = first(open.name)
    const oneBlocked = allRated(objectivesOf(open.id), objectivesEntry(open.id)) ? null : t('seasonPlan:rdObjectivesFirst', { name })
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
    return (
      <div className="arc grid gap-5">
        <button type="button" onClick={() => setOpenId(null)}
          className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-[15px] font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <ChevronLeft size={16} aria-hidden="true" />{t('seasonPlan:rdAllPlayers')}
        </button>
        <header className="flex items-center gap-4">
          <PlayerFace name={open.name} playerId={open.id} size="lg" aria-hidden />
          <div className="grid gap-1">
            <p className="text-sm text-ink-3">{periodStart ? reportPeriod(periodStart, dueOn) : t('seasonPlan:rdReportDue', { date: evalDay(dueOn) })}</p>
            <h2 className="text-[22px] font-medium tracking-[-0.01em] text-ink">{open.name}</h2>
            {open.detail && <p className="text-sm text-ink-3">{open.detail}</p>}
          </div>
        </header>
        {reflections && <ReflectionCard name={name} squad={squad} reflection={reflection} added={added} onAdd={addChoice} />}
        <section aria-labelledby="evaluation-ratings" className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 id="evaluation-ratings" className="text-lg font-medium text-ink">{t('seasonPlan:rdRatings')}</h3>
            {!stages && <span className="flex items-center gap-2 text-sm text-ink-2"><BandChip ratings={entry.ratings} scheme={scheme} move={bandMove(entry.ratings, before, scheme)} />{average(entry.ratings, scheme)}</span>}
          </div>
          <p className="text-sm text-ink-3">{before
            ? (stages ? t('seasonPlan:rdFromLastStages', { line: fourLine(before, scheme) })
              : t('seasonPlan:rdFromLast', { band: bandWord(bandOf(before, scheme).word), average: average(before, scheme) }))
            : t(stages ? 'seasonPlan:rdNoStagesYet' : 'seasonPlan:rdNoRatingsYet', { name })}</p>
          <div className="grid gap-5">
            {scheme.keys.map(key => {
              const set = (value: number) => change(open.id, { ratings: { ...entry.ratings, [key]: value } })
              const band = key as Band, last = lastHomework?.(open.id)?.[band]
              return <div key={key} className="grid gap-2">
                {stages ? <StageButtons label={t(AREA_WORD[key])} value={entry.ratings[key]} onChange={set} />
                  : <SliderInput label={t(AREA_WORD[key])} value={entry.ratings[key]} onChange={set} />}
                {scheme !== SIX_AREAS && <BandHomework band={band} low={lowOf(open.id).includes(band)} pick={objectivesEntry(open.id).homework?.[band]}
                  until={homeworkUntil ?? ''} last={last} onChange={pick => setHomework(open.id, band, pick)} />}
              </div>
            })}
          </div>
        </section>
        <ObjectivesSection name={name} open={objectivesOf(open.id)} entry={objectivesEntry(open.id)} onChange={next => changeObjectives(open.id, next)}
          theirs={reflection && Object.fromEntries(reflection.objectives.map(o => [o.objective_id, o.word]))} />
        <Textarea label={t('seasonPlan:rdNoteLabel', { name })} rows={3}
          maxLength={NOTE_MAX} value={entry.note} placeholder={t('seasonPlan:rdNotePlaceholder')}
          onChange={event => change(open.id, { note: event.target.value.slice(0, NOTE_MAX) })} />
        {problem && <Alert tone="danger" title={problem} />}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {oneBlocked && <span className="text-sm text-ink-3">{oneBlocked}</span>}
          <Button variant="ghost" onClick={() => setPreview(true)}>{t('seasonPlan:rdPreview')}</Button>
          <Button variant="secondary" loading={send.isPending} disabled={!!oneBlocked || send.isPending}
            onClick={() => { setProblem(null); send.mutate({ ids: [open.id], close: false }) }}>{t('seasonPlan:rdSendOne', { name })}</Button>
          <Button disabled={!allSet(entry.ratings, scheme)} onClick={() => { change(open.id, { rated: true }); setOpenId(null) }}>{t('seasonPlan:rdDone')}</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="arc grid gap-5">
      {sentOne && <Alert tone="success" title={t('seasonPlan:rdSentOne', { name: first(sentOne) })} />}
      <Stepper steps={[{ id: 'players', label: t('seasonPlan:rdStepPlayers') }, { id: 'send', label: t('seasonPlan:rdStepSend') }]}
        current={step} onStepSelect={setStep} label={t('seasonPlan:rdStepsLabel')} jumpAhead />
      {step === 0 ? (
        <section aria-labelledby="evaluation-players" className="grid gap-4">
          {reflections && <ReflectionsCount squad={squad} reportDay={dueOn} done={players.filter(p => reflections.has(p.id)).length} total={players.length} />}
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="grid gap-2">
              <h2 id="evaluation-players" className="text-lg font-medium text-ink">{t('seasonPlan:rdHowEach')}</h2>
            </div>
            <span className="text-sm text-ink-3">{changed.length ? t('seasonPlan:rdChanged', { count: changed.length }) : t('seasonPlan:rdNobodyChanged')}</span>
          </div>
          {players.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-5 laptop:p-6 text-sm text-ink-2">{t('seasonPlan:rdNobodyCan', { squad })}</p>
            : <ul aria-label={t('seasonPlan:rdStepPlayers')} className="m-0 grid list-none gap-0 divide-y divide-line rounded-2xl border border-line bg-surface px-4 py-1">
              {players.map(p => {
                if (sent.has(p.id)) return <li key={p.id} className="flex min-h-14 items-center gap-3 py-2">
                  <PlayerFace name={p.name} playerId={p.id} size="sm" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{p.name}</span>
                  <Badge tone="success" size="sm">{t('seasonPlan:rdSent')}</Badge>
                </li>
                const entry = entryOf(p.id), before = latest.get(p.id) ?? null
                const saidObjectives = allRated(objectivesOf(p.id), objectivesEntry(p.id))
                const rated = isRated(entry)
                const line = !rated ? t('seasonPlan:rdNotRated')
                  : !saidObjectives ? t('seasonPlan:rdObjectivesToRate')
                  : [stages ? fourLine(entry.ratings, scheme) : `${bandWord(bandOf(entry.ratings, scheme).word)} · ${average(entry.ratings, scheme)}`,
                    !stages && before && moved(p.id) ? t('seasonPlan:rdWas', { band: bandWord(bandOf(before, scheme).word), average: average(before, scheme) }) : null,
                    entry.note.trim() ? t('seasonPlan:rdNote') : null].filter(Boolean).join(' · ')
                return <li key={p.id}>
                  <button type="button" onClick={() => { setSentOne(null); setOpenId(p.id) }}
                    className="flex min-h-14 w-full items-center gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <PlayerFace name={p.name} playerId={p.id} size="sm" aria-hidden />
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate text-sm font-medium text-ink">{p.name}</span>
                      <span className={`truncate text-xs ${rated ? 'text-ink-3' : 'text-warning'}`}>{line}
                        {reflections?.has(p.id) && <span className="text-success"> · {t('seasonPlan:rdReflectionDone')}</span>}</span>
                    </span>
                    {rated && <BandChip ratings={entry.ratings} scheme={scheme} move={bandMove(entry.ratings, before, scheme)} />}
                  </button>
                </li>
              })}
            </ul>}
          <div className="flex justify-end">
            <Button onClick={() => setStep(1)}>{t('seasonPlan:rdNextSend')}</Button>
          </div>
        </section>
      ) : (
        <SendStep scheme={scheme} players={toSend} everyone={players.length} entries={Object.fromEntries(toSend.map(p => [p.id, entryOf(p.id)]))} latest={latest} waiting={waiting}
          unrated={unrated.map(p => p.name)} objectivesUnsaid={objectivesUnsaid.map(p => p.name)} sending={send.isPending} problem={problem}
          onBack={() => setStep(0)} onSend={() => { setProblem(null); send.mutate({ ids: toSend.map(p => p.id), close: true }) }} />
      )}
    </div>
  )
}

/** TRAK-365: a player's open objectives, each Not yet, Some progress, On track or Met (which closes it), and room to add
 *  another while they keep fewer than two open. */
export function ObjectivesSection({ name, open, entry, onChange, theirs }: {
  name: string; open: { id: string; title: string }[]; entry: ObjectivesEntry; onChange: (next: ObjectivesEntry) => void
  /** TRAK-821: the player's own word on each objective, from their self-reflection. */
  theirs?: Partial<Record<string, Progress>>
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const room = openAfter(open, entry) < MAX_PLAYER_OBJECTIVES
  const addition = cleanAddition(text, [...open.flatMap(o => [o.title, shownObjective(o.title)]), ...entry.add], PLAYER_OBJECTIVE_MAX)
  if (open.length === 0 && !room) return null
  return (
    <section aria-labelledby="evaluation-objectives" className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <div className="grid gap-2">
        <h3 id="evaluation-objectives" className="text-lg font-medium text-ink">{t('seasonPlan:rdObjectives')}</h3>
        {!open.length && <p className="text-sm text-ink-3">{t('seasonPlan:rdNoObjectives', { name })}</p>}
      </div>
      {open.map(o => (
        <div key={o.id} className="grid gap-2">
          <p className="text-sm font-medium text-ink">{shownObjective(o.title)}</p>
          {/* TRAK-534: four answers don't fit a phone's card in one row, so there they sit two by two instead of scrolling out of view. */}
          <SegmentedControl label={t('seasonPlan:rdProgressOn', { title: shownObjective(o.title) })} options={PROGRESS_OPTIONS.map(p => ({ value: p.value, label: progressLabel(p.value) }))} value={entry.progress[o.id] ?? ''}
            className="[&>div]:grid [&>div]:grid-cols-2 tablet:[&>div]:flex"
            onValueChange={value => { if (isProgress(value)) onChange({ ...entry, progress: { ...entry.progress, [o.id]: value } }) }} />
          {theirs?.[o.id] && <TheirWord title={shownObjective(o.title)} name={name} mine={entry.progress[o.id]} theirs={theirs[o.id]!} />}
        </div>
      ))}
      {entry.add.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{entry.add.map(title => (
        <li key={title} className="flex items-center justify-between gap-3 text-sm text-ink">
          <span className="min-w-0 truncate">{t('seasonPlan:rdNew', { title })}</span>
          <Button variant="ghost" size="sm" onClick={() => onChange({ ...entry, add: entry.add.filter(a => a !== title) })}>{t('seasonPlan:remove')}</Button>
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

/** The squad's Send: what changes for the players still to send, and the button that sends them and closes the day. */
function SendStep({ scheme, players, everyone, entries, latest, waiting, unrated, objectivesUnsaid, sending, problem, onBack, onSend }: {
  scheme: Scheme
  players: EvaluationPlayer[]
  /** Everyone on the day, those already sent included. */
  everyone: number
  entries: Record<string, EvaluationEntry>
  latest: Map<string, Ratings>
  waiting: string[]
  unrated: string[]
  objectivesUnsaid: string[]
  sending: boolean
  problem: string | null
  onBack: () => void
  onSend: () => void
}) {
  const { t } = useTranslation()
  const stages = scheme.scale === 'stages'
  // "Nikos and Eleni", or "Nikos and 3 others" past two.
  const names = (all: string[]) => (all.length > 2 ? t('seasonPlan:rdAndOthers', { name: first(all[0]), others: all.length - 1 })
    : all.length === 2 ? t('seasonPlan:rdTwo', { a: first(all[0]), b: first(all[1]) }) : first(all[0]))
  const moves = players.map(p => {
    const before = latest.get(p.id) ?? null, now = entries[p.id].ratings
    return { p, now, before, move: bandMove(now, before, scheme), changed: !!before && !sameRatings(now, before, scheme) }
  })
  const changed = moves.filter(m => m.changed)
  const notes = players.filter(p => entries[p.id].note.trim()).length
  const blocked = !everyone ? t('seasonPlan:rdNobodyToSend')
    : unrated.length ? t('seasonPlan:rdRateFirst', { names: names(unrated) })
    : objectivesUnsaid.length ? t('seasonPlan:rdSayHow', { count: objectivesUnsaid.length, names: names(objectivesUnsaid) })
    : null
  return (
    <div className="grid gap-5">
      <div className="grid items-start gap-4 laptop:grid-cols-2">
        <section aria-labelledby="evaluation-changed" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="evaluation-changed" className="text-lg font-medium text-ink">{t('seasonPlan:rdWhatChanged')}</h2>
            <span className="text-sm text-ink-3">{changed.length}</span>
          </div>
          {changed.length === 0 ? <p className="text-sm text-ink-2">{t('seasonPlan:rdNothingChanged')}</p>
            : <ul className="m-0 grid list-none gap-2 p-0">{changed.map(({ p, now, before, move }) => (
              <li key={p.id} className="flex items-center gap-3">
                <PlayerFace name={p.name} playerId={p.id} size="sm" aria-hidden />
                <span className="grid min-w-0 flex-1">
                  <span className="truncate text-sm font-medium text-ink">{p.name}</span>
                  <span className="text-xs text-ink-3">{stages ? fourLine(now, scheme)
                    : move ? `${bandWord(bandOf(before!, scheme).word)} → ${bandWord(bandOf(now, scheme).word)}` : t('seasonPlan:rdSameBand', { before: average(before!, scheme), now: average(now, scheme) })}</span>
                </span>
                <BandChip ratings={now} scheme={scheme} move={move} />
              </li>))}
            </ul>}
        </section>
        {/* TRAK-813: stages have no band, so no squad by band either. */}
        {!stages && <section aria-labelledby="evaluation-bands" className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
          <h2 id="evaluation-bands" className="text-lg font-medium text-ink">{t('common:bands')}</h2>
          <ul className="m-0 grid list-none gap-2 p-0">{BANDS.map(band => {
            const here = moves.filter(m => entries[m.p.id].rated && bandOf(m.now, scheme).word === band.word)
            return <li key={band.word} className="flex items-start justify-between gap-3">
              <span className="w-24 shrink-0 text-sm text-ink-2">{bandWord(band.word)}</span>
              <span className="min-w-0 flex-1 text-sm text-ink">{here.length ? here.map(m => first(m.p.name)).join(', ') : <span className="text-ink-3">{t('seasonPlan:rdNobody')}</span>}</span>
              <span className="text-sm text-ink-3">{here.length}</span>
            </li>
          })}</ul>
        </section>}
      </div>
      <p className="text-sm text-ink-3">{t('seasonPlan:playersCount', { count: players.length })} · {t('seasonPlan:rdChangesN', { count: changed.length })} · {t('seasonPlan:rdNotesN', { count: notes })}
        {waiting.length ? ` · ${t('seasonPlan:rdNotInIt', { names: waiting.join(', ') })}` : ''}</p>
      {problem && <Alert tone="danger" title={problem} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack}><ChevronLeft size={16} aria-hidden="true" />{t('seasonPlan:rdStepPlayers')}</Button>
        <span className="flex flex-wrap items-center justify-end gap-3">
          {blocked && <span className="text-sm text-ink-3">{blocked}</span>}
          {/* Everyone already sent one by one: Send only closes the day. */}
          <Button loading={sending} disabled={!!blocked} onClick={onSend}>{players.length ? t('seasonPlan:rdSendTo', { count: players.length }) : t('seasonPlan:rdDone')}</Button>
        </span>
      </div>
    </div>
  )
}
