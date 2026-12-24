import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, LayoutGrid, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { MorphSelect } from '@/components/arc/morph-select/morph-select'
import { Select } from '@/components/arc/select/select'
import { useCoachSquad } from '@/lib/coach-squad'
import { NumberBlock, SectionCard, StatusPill } from '@/components/trak/standard'
import { HEADING } from '@/components/coach/pitch-ready'
import { LoadError } from '@/components/trak/LoadError'
import { ARRIVE, Bone, BONE_CARD, Outline } from '@/components/coach/Outline'
import { usePlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { DEFAULT_FORMATION, FORMATIONS, FORMATS, type Format } from '@/lib/games/formations'
import { shapeItems } from '@/lib/games/shape-items'
import { isPosition } from '@/lib/positions'
import { FORMATION_SEEDS, firstXI, reshapeXI, swapXI, type Spot } from '@/lib/squad/formation-board'
import type { SquadRoster } from '../useSquadRoster'
import { FormationBoard, type BoardPlayer } from './FormationBoard'
import { NameSheet, NAME_MAX, type NameSheetMode } from './NameSheet'
import { InlineEdit } from '@/components/arc/inline-edit/inline-edit'
import { inlineEditWords } from '@/lib/inline-edit-words'
import { UseForMatchesSheet } from './UseForMatchesSheet'
import { weekdayDayMonth } from '@/lib/squad/format'
import { i18n, useTranslation } from '@/lib/i18n'
import { refusal, useFormationWrites, useFormations, type Formation, type FormationDraft } from './useFormations'

/* TRAK-357 (Season plan 9/18, spec TRAK-348; Tarek's My Formations mockup, without its Instructions tab): Squad ›
   Formations, the coach's whiteboard of saved line-ups for one squad. Saved formations sit above the editor: a format
   and a shape (Matches' lists), the pitch beside the bench, Undo, Discard changes and Save. Edits stay a draft until
   Save. New, Rename and Delete (it asks first). It opens once every consented player in the squad has a position;
   until then it says how many to place. A squad starts with the mockup's three, saved for it once (Tarek, 5 Nov). The
   formation in view is in the address (?formation=).
   TRAK-360: Use for matches copies the saved formation into upcoming matches; Make default loads it into a fresh match of
   its format; Set for matchday lists the matches it was copied to. */

const saveFailed = () => i18n.t('coachSquad:fmSaveFailed')
/** TRAK-407: read when shown, so the labels follow the language. */
const formatOptions = () => FORMATS.map(format => ({ value: String(format), label: i18n.t('coachSquad:fmASide', { count: format }) }))
const same = (a: FormationDraft, b: FormationDraft) => JSON.stringify([a.name, a.format, a.shape, a.starters]) === JSON.stringify([b.name, b.format, b.shape, b.starters])
const draftOf = ({ name, format, shape, starters }: Formation): FormationDraft => ({ name, format, shape, starters })
type Edit = { draft: FormationDraft; history: FormationDraft[] }

export function FormationsTab({ roster }: { roster: SquadRoster }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const { pick } = useCoachSquad(user?.id)
  // The squad picked, or a coach's only squad.
  const squad = roster.squad ?? (roster.squads.length === 1 ? roster.squads[0] : null)
  // TRAK-562 (phone review, 23 Nov): with All squads selected, a squad dropdown here. Selecting one picks it as the side
  // menu does, so every coach page follows it.
  if (!squad && user && roster.squads.length >= 2) return <div className="arc pt-6 max-w-sm">
    <Select label={t('nav:squad')} description={t('coachSquad:fmPickSquad')} placeholder={t('coachSquad:fmSelectSquad')}
      value="" onValueChange={pick} options={roster.squads.map(name => ({ value: name, label: name }))} />
  </div>
  // TRAK-432: Arc's empty state, while there is no squad to select.
  if (!squad || !user) return <div className="arc pt-10">
    <EmptyState icon={<LayoutGrid size={24} strokeWidth={1.5} />} title={t('coachSquad:fmPickSquad')} description={t('coachSquad:fmPickSquadBody')} />
  </div>
  // Keyed by squad, so one squad's edits never show in another's.
  return <Playbook key={squad} coachId={user.id} squad={squad} roster={roster} />
}

function Playbook({ coachId, squad, roster }: { coachId: string; squad: string; roster: SquadRoster }) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const formations = useFormations(coachId, squad)
  const roles = usePlayerRoles(coachId)
  const writes = useFormationWrites(coachId, squad)
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [naming, setNaming] = useState<NameSheetMode | null>(null)
  const [namingProblem, setNamingProblem] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [using, setUsing] = useState(false)
  // TRAK-453: the last copy into matches, shown on the page with an Undo until the coach closes it (no timer).
  const [copied, setCopied] = useState<{ id: string; name: string; eventIds: string[] } | null>(null)
  const [useProblem, setUseProblem] = useState<string | null>(null)
  const started = useRef(false)

  // Everyone consented in the squad, in shirt order, as the board shows them.
  const squadPlayers = useMemo(() => roster.players.filter(p => p.age_group?.trim() === squad)
    .sort((a, b) => (a.shirt_number ?? 999) - (b.shirt_number ?? 999) || a.player_name.localeCompare(b.player_name)), [roster.players, squad])
  const consented = useMemo(() => squadPlayers.filter(p => !roster.consentPending.has(p.id)), [squadPlayers, roster.consentPending])
  const unplaced = consented.filter(p => !isPosition(p.position)).length
  const boardPlayers = useMemo(() => {
    const byId = new Map<string, BoardPlayer>()
    for (const p of squadPlayers) byId.set(p.id, {
      id: p.id, name: p.player_name, shirt: p.shirt_number, position: p.position, also: roles.of(p.id).also, canPlay: !roster.consentPending.has(p.id),
    })
    return byId
  }, [squadPlayers, roster.consentPending, roles])

  // Leaving or reloading with edits not saved asks first.
  const unsaved = Object.keys(edits).length > 0
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  // The squad's first three, saved once, with starters picked by position. A squad that has had them (and deleted
  // them) gets none again: the database says so, and the list stays empty.
  const list = formations.data
  useEffect(() => {
    if (!list || list.length > 0 || unplaced > 0 || roles.isPending || started.current) return
    started.current = true
    const pickable = consented.map(p => ({ id: p.id, position: p.position }))
    writes.start.mutate(FORMATION_SEEDS.map(seed => ({ ...seed, starters: firstXI(pickable, seed.shape) })))
  }, [list, unplaced, roles.isPending, consented, writes.start])

  // Arc's styles apply inside .arc; a phone's frame doesn't give one (the laptop's does), so each view brings its own.
  // Design standard step 3: how many are placed, as a number block, until everyone is.
  const placed = consented.length - unplaced
  if (unplaced > 0) return <div className="arc"><SectionCard titleAs="h2" title={t('coachSquad:fmPlaceToOpen', { count: unplaced })}>
    <NumberBlock value={`${placed} / ${consented.length}`} caption={t('coachSquad:fmPlacedCaption')} progress={consented.length ? placed / consented.length : 0} tone="needs" />
    <p className="max-w-prose text-body text-ink-2">{t('coachSquad:fmNeedsPosition', { squad })}</p>
    <div><Button variant="secondary" onClick={() => navigate('/coach/season-plan/positions')}>{t('coachSquad:fmGoPositions')}</Button></div>
  </SectionCard></div>
  if (formations.isError || roles.isError) return <LoadError what={t('coachSquad:fmWhat')} onRetry={() => { void formations.refetch(); void roles.refetch() }} />
  if (!list || roles.isPending || writes.start.isPending) return <FormationsOutline label={t('coachSquad:fmLoading')} />

  // Design standard step 3: the saved formations sit under their label, New on its right.
  // TRAK-852 (D1): a coach's section heading is in sentence case, as Pen writes it.
  const header = <div className="flex items-center justify-between gap-4"><h2 id="formations-saved" className={HEADING}>{t('coachSquad:fmSavedList')}</h2><Button variant="secondary" onClick={() => { setNamingProblem(null); setNaming({ format: 11, shape: DEFAULT_FORMATION[11] }) }}>
    <Plus size={18} aria-hidden="true" />{t('coachSquad:fmNew')}</Button></div>
  const nameSheet = naming && <NameSheet mode={naming} problem={namingProblem} saving={writes.save.isPending} onClose={() => setNaming(null)} onDone={named => {
    const from = current ?? { name: named.name, format: named.format, shape: named.shape, starters: {} }
    const draft = { ...named, starters: current ? reshapeXI(from.starters, from.shape, named.shape, named.format) : {} }
    writes.save.mutate({ id: null, draft }, {
      onSuccess: id => { setNaming(null); if (id) choose(id); toast(t('coachSquad:fmCreated', { name: named.name })) },
      onError: error => setNamingProblem(refusal(error) ?? saveFailed()),
    })
  }} />

  const activeId = list.find(f => f.id === params.get('formation'))?.id ?? list[0]?.id
  const saved = list.find(f => f.id === activeId)
  const edit = saved ? edits[saved.id] : undefined
  const current = saved ? edit?.draft ?? draftOf(saved) : undefined
  function choose(id: string) { setConfirming(false); setProblem(null); setParams(p => { const next = new URLSearchParams(p); next.set('formation', id); return next }, { replace: true }) }
  // TRAK-882: the name saves on its own, as Inline edit's onSave: it shows saving and saved itself, and rolls back when refused.
  function rename(name: string) {
    if (!saved) return
    const id = saved.id
    setRenaming(true)
    return writes.save.mutateAsync({ id, draft: { ...draftOf(saved), name } })
      .then(() => setEdits(all => (all[id] ? { ...all, [id]: { ...all[id], draft: { ...all[id].draft, name } } } : all)),
        (error: unknown) => { const why = refusal(error); if (why) setProblem(why); throw error })
      .finally(() => setRenaming(false))
  }
  const nameTaken = (name: string) => list.some(f => f.id !== saved?.id && f.name.toLowerCase() === name.toLowerCase())

  if (!saved || !current) return <div className="arc grid gap-6 laptop:gap-8">
    {header}
    <div className="grid justify-items-center gap-2 rounded-2xl border border-line bg-surface p-8 text-center">
      <p className="text-body font-medium text-ink">{t('coachSquad:fmNone')}</p>
      <p className="max-w-sm text-caption text-ink-3">{t('coachSquad:fmNoneBody')}</p>
    </div>
    {nameSheet}
  </div>

  const dirty = !!edit && !same(edit.draft, draftOf(saved))
  const copyTo = (eventIds: string[]) => writes.use.mutate({ id: saved.id, eventIds }, {
    onSuccess: () => { setUsing(false); setUseProblem(null); setCopied({ id: saved.id, name: saved.name, eventIds }) },
    onError: error => setUseProblem((error as { code?: string }).code === 'P0001' ? t('coachSquad:fmLocked')
      : t('coachSquad:fmCopyFailed')),
  })
  // Undo puts each match back to what it held before the copy; the saved formation is not touched.
  const undoCopy = () => { if (copied) writes.undoCopy.mutate({ id: copied.id, eventIds: copied.eventIds }, {
    onSuccess: () => { toast(t('coachSquad:fmUndoneCopy', { name: copied.name, count: copied.eventIds.length })); setCopied(null) },
    onError: error => setProblem((error as { code?: string }).code === 'P0001' ? t('coachSquad:fmUndoCopyLocked') : t('coachSquad:fmUndoCopyFailed')),
  }) }
  // The draft's format: a save just before (saveThen) may have changed it.
  const makeDefault = (on: boolean) => writes.setDefault.mutate({ id: saved.id, on }, {
    onSuccess: () => toast(on ? t('coachSquad:fmDefaultOn', { name: current.name, count: current.format }) : t('coachSquad:fmDefaultOff', { name: current.name })),
    onError: () => setProblem(t('coachSquad:fmDefaultFailed')),
  })
  // TRAK-515 (Imad, 20 Nov): Use for a match and Make default save unsaved changes first, then carry on. A failed save
  // says so and does nothing else.
  const saveThen = (next: () => void) => dirty ? writes.save.mutate({ id: saved.id, draft: current }, {
    onSuccess: () => { setEdits(({ [saved.id]: _gone, ...rest }) => rest); setProblem(null); next() },
    onError: error => setProblem(refusal(error) ?? saveFailed()),
  }) : next()
  const change = (next: (draft: FormationDraft) => FormationDraft) => {
    setProblem(null)
    setEdits(all => {
      const was = all[saved.id]?.draft ?? draftOf(saved)
      return { ...all, [saved.id]: { draft: next(was), history: [...(all[saved.id]?.history ?? []), was] } }
    })
  }
  const undo = () => setEdits(all => {
    const history = all[saved.id]?.history ?? []
    if (!history.length) return all
    const draft = history[history.length - 1]
    if (same(draft, draftOf(saved)) && history.length === 1) { const { [saved.id]: _gone, ...rest } = all; return rest }
    return { ...all, [saved.id]: { draft, history: history.slice(0, -1) } }
  })
  const discard = () => { setEdits(({ [saved.id]: _gone, ...rest }) => rest); setProblem(null); toast(t('coachSquad:fmDiscarded')) }
  const save = () => writes.save.mutate({ id: saved.id, draft: current }, {
    onSuccess: () => { setEdits(({ [saved.id]: _gone, ...rest }) => rest); setProblem(null); toast(t('coachSquad:fmSaved', { name: current.name })) },
    onError: error => setProblem(refusal(error) ?? saveFailed()),
  })
  const remove = () => writes.remove.mutate(saved.id, {
    onSuccess: () => {
      setEdits(({ [saved.id]: _gone, ...rest }) => rest)
      setConfirming(false)
      setParams(p => { const next = new URLSearchParams(p); next.delete('formation'); return next }, { replace: true })
      toast(t('coachSquad:fmDeleted', { name: saved.name }))
    },
    onError: () => setProblem(t('coachSquad:fmDeleteFailed')),
  })
  const starting = new Set(Object.values(current.starters))
  const bench = [...boardPlayers.values()].filter(p => p.canPlay && !starting.has(p.id))

  // TRAK-873: the page's own width, as every coach page; the board keeps its own cap (TRAK-514).
  return <div className={`arc grid gap-6 laptop:gap-8 ${ARRIVE}`}>
    {header}
    <div role="group" aria-labelledby="formations-saved" className="-mt-2 grid gap-2 tablet:grid-cols-2 laptop:grid-cols-3 laptop:-mt-4">
      {list.map(f => {
        const shown = edits[f.id]?.draft ?? draftOf(f), changed = !!edits[f.id] && !same(edits[f.id].draft, draftOf(f))
        return <button key={f.id} type="button" aria-pressed={f.id === saved.id} onClick={() => choose(f.id)}
          className={`flex min-h-16 items-center gap-3 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${f.id === saved.id ? 'border-brand bg-brand/10' : 'border-line bg-surface'}`}>
          <span className="grid min-w-0 flex-1">
            <span className="truncate text-body font-semibold text-ink">{shown.name}</span>
            <span className="text-caption text-ink-3">{shown.shape}, {changed ? t('coachSquad:fmUnsaved') : t('coachSquad:fmStartersSaved', { count: Object.keys(shown.starters).length })}</span>
          </span>
          {f.id === saved.id && <Check size={18} aria-hidden="true" className="shrink-0 text-brand" />}
        </button>
      })}
    </div>

    {/* Design standard step 3: the formation in view is a card titled with its name; its saved state a pill. */}
    {/* TRAK-882 (coach mockup 11/13): the name is an Inline edit: click it, type, Enter saves, Escape cancels. */}
    <SectionCard label={current.name}
      pill={<>
        <InlineEdit key={saved.id} as="h3" className="![--weight:700]" label={t('coachSquad:fmName')} value={current.name} maxLength={NAME_MAX} words={inlineEditWords()}
          validate={next => !next ? t('coachSquad:fmNameMissing') : nameTaken(next) ? t('coachSquad:fmNameTaken') : null} onSave={rename} />
        {/* TRAK-965 (Mist, Imad 22 Dec: every status one pill): unsaved waits on the coach, saved is done with its tick. */}
        <span role="status">{dirty ? <StatusPill tone="needs" size="sm">{t('coachSquad:fmUnsaved')}</StatusPill>
          : <StatusPill tone="done" size="sm">{t('coachSquad:fmAllSaved')}</StatusPill>}</span>
      </>}
      action={<div className="flex flex-wrap items-center gap-2">
        {dirty && <Button variant="ghost" onClick={discard}>{t('coachSquad:fmDiscard')}</Button>}
        <Button onClick={save} disabled={!dirty || renaming} loading={writes.save.isPending && !naming && !renaming}>{t('coachSchedule:saveChanges')}</Button>
      </div>}
      footer={<div className="grid gap-5">
        {/* TRAK-452 (11 Nov walk-through): Set for matchday shows only once the formation has been copied to a match. */}
        {saved.copies.length > 0 && <section aria-labelledby="formation-matchday" className="grid gap-2">
          <h4 id="formation-matchday" className="text-caption font-medium text-ink-2">{t('coachSquad:fmSetMatchday')}</h4>
          <ul className="m-0 grid list-none gap-1 p-0">{saved.copies.map(copy => <li key={copy.eventId} className="text-caption text-ink-2">
            {t('coachSquad:fmCopiedOn', { label: copy.label, day: weekdayDayMonth(copy.copiedAt.slice(0, 10)) })}
            {copy.notComing > 0 && t('coachSquad:fmNotComing', { count: copy.notComing })}
            {copy.skipped > 0 && t('coachSquad:fmSkipped', { count: copy.skipped })}</li>)}</ul>
        </section>}
        <div className="flex flex-wrap items-center gap-2">
          {confirming
            ? <>
              <span className="text-caption text-ink-2">{t('coachSquad:fmDeleteAsk', { name: saved.name })}</span>
              <Button variant="danger" size="sm" loading={writes.remove.isPending} onClick={remove}>{t('coachSchedule:delete')}</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>{t('coachSquad:fmKeep')}</Button>
            </>
            : <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>{t('coachSquad:fmDelete')}</Button>}
        </div>
      </div>}>
      {copied && <Alert open tone="success" title={t('coachSquad:fmCopied', { name: copied.name, count: copied.eventIds.length })} onDismiss={() => setCopied(null)}>
        <Button size="sm" variant="secondary" loading={writes.undoCopy.isPending} onClick={undoCopy}>{t('coachSquad:fmUndoCopy')}</Button>
      </Alert>}
      {problem && <Alert tone="danger" title={problem} />}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={writes.save.isPending} onClick={() => saveThen(() => { setUseProblem(null); setUsing(true) })}>{t('coachSquad:fmUse')}</Button>
        <Button variant="secondary" size="sm" disabled={writes.save.isPending} loading={writes.setDefault.isPending} onClick={() => saveThen(() => makeDefault(!saved.isDefault))}>
          {saved.isDefault ? t('coachSquad:fmRemoveDefault') : t('coachSquad:fmMakeDefault', { count: current.format })}</Button>
        {saved.isDefault && <StatusPill tone="fact" size="sm">{t('coachSquad:fmDefaultBadge', { count: saved.format })}</StatusPill>}
      </div>

      {/* TRAK-453: one control for format and shape, the one a match's line-up has; a shape in another format switches the format. */}
      <div className="tablet:max-w-sm">
        <span className="arc"><MorphSelect label={t('coachSquad:fmFormatAndShape')} items={shapeItems()} value={current.shape} searchable={false} panelWidth={200}
          onValueChange={shape => change(d => {
            const format = FORMATS.find(size => FORMATIONS[size].includes(shape)) ?? d.format
            return { ...d, format, shape, starters: reshapeXI(d.starters, d.shape, shape, format) }
          })} /></span>
      </div>

      <FormationBoard title={current.name} shape={current.shape} format={current.format} starters={current.starters} players={boardPlayers} bench={bench}
        onSwap={(a: Spot, b: Spot) => change(d => ({ ...d, starters: swapXI(d.starters, a, b) }))} onUndo={undo} canUndo={!!edit?.history.length} />
    </SectionCard>
    {nameSheet}
    {using && <UseForMatchesSheet formation={saved} squad={squad} using={writes.use.isPending} problem={useProblem} onClose={() => setUsing(false)} onUse={copyTo} />}
  </div>
}

/** TRAK-884: Formations as an outline while it loads: the saved formations, then the open one with its pitch and bench. */
export function FormationsOutline({ label }: { label: string }) {
  return <Outline label={label} className="grid gap-6 laptop:gap-8">
    <div className="flex items-center justify-between gap-4"><Bone className="h-7 w-44" /><Bone className="h-11 w-40 rounded-full" /></div>
    <div className="-mt-2 grid gap-2 tablet:grid-cols-2 laptop:-mt-4 laptop:grid-cols-3">
      {[0, 1, 2].map(i => <div key={i} className="grid gap-1.5 rounded-xl border border-line bg-surface px-4 py-3"><Bone className="h-5 w-32" /><Bone className="h-4 w-40" /></div>)}
    </div>
    <div className={`${BONE_CARD} grid gap-5`}>
      <div className="flex items-center justify-between gap-3"><Bone className="h-8 w-48" /><Bone className="h-10 w-32 rounded-full" /></div>
      <div className="flex gap-2"><Bone className="h-9 w-28 rounded-full" /><Bone className="h-9 w-32 rounded-full" /></div>
      <div className="grid gap-2"><Bone className="h-5 w-32" /><Bone className="h-10 w-20 rounded-xl" /></div>
      <div className="grid gap-5 tablet:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div className="grid gap-4"><Bone className="aspect-[0.8] w-full rounded-xl" /><div className="flex justify-between gap-3"><Bone className="h-5 w-44" /><Bone className="h-5 w-36" /></div></div>
        <div className="grid content-start gap-2"><Bone className="h-5 w-20" /><Bone className="h-4 w-64 max-w-full" />
          <div className="flex flex-wrap gap-2 pt-1">{[0, 1, 2, 3].map(i => <Bone key={i} className="h-[72px] w-[68px] rounded-xl" />)}</div></div>
      </div>
      <div className="border-t border-line pt-5"><Bone className="h-11 w-40 rounded-full" /></div>
    </div>
  </Outline>
}
