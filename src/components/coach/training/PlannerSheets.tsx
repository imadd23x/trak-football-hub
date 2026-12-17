import { useLanguage, useTranslation } from '@/lib/i18n'
import { partName, partNote } from '@/lib/training/words'
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ClipboardList } from 'lucide-react'
import { PART_TYPES, type PartType } from '@/lib/training/shelf'
import {
  PART_NAME_MAX, clubFor, drillKey, fromClub, fromLibrary, hasOwnDrills, isSameDrill, libraryFor, libraryOf, tagFor, type Part, type PlanDrill, type Usage,
} from '@/lib/training/parts'
import { playersAndTime, searchClubDrills, type ClubDrill } from '@/lib/training/club'
import { ClubPicture } from './club/ClubDrillCard'
import { useClubDrillUses, useClubPictures } from './useTraining'
import { KIND_ORDER, LIBRARY, START_LEVEL, changedBy, fit, kindLong, kindName, nextLevel, typeName, searchDrills, shownDrill, step, type Changed, type LibraryDrill } from '@/lib/training/library'
import { DrillPitch, PitchKey } from './library/DrillPitch'
import { AboutDrill, CHIP, ChangeNote, DetailList } from './library/DrillInfo'
import { HEADING } from '@/components/coach/pitch-ready'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { SearchField } from '@/components/arc/search-field/search-field'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { EmptyState } from '@/components/arc/empty-state/empty-state'

/* TRAK-340 (Training redo 2/5, spec TRAK-338, 2 Nov prototype): the planner's pop-ups. Add a part (Trak's eight, or
   the coach's own name). TRAK-404 took Leave out: drafts save themselves. TRAK-392 (Drill Library 7/11): See more drills lists the part's Library drills by
   drill type, with search; View drill shows one with its picture and Easier / Harder, then Use this drill. Write your
   own and the My drills filter left with coach-made drills (Kostas, 8 Nov). */

/** Add a part: it goes at the end; the planner then opens it. */
export function AddPartSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (type: PartType, name: string) => void }) {
  const [picked, setPicked] = useState<PartType | null>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const { t } = useTranslation()
  useEffect(() => { if (open) { setPicked(null); setName(''); setProblem(null) } }, [open])
  const add = () => {
    const own = name.trim()
    if (own) return onAdd('own', own.slice(0, PART_NAME_MAX))
    if (!picked) return setProblem(t('coachTraining:pickPartOrName'))
    onAdd(picked, PART_TYPES.find(p => p.key === picked)!.name)
  }
  // TRAK-520 (Imad, 20 Nov): no "It goes at the end of the session. Drag it to move it." under the title.
  return <BottomSheet className="arc" open={open} onOpenChange={next => { if (!next) onClose() }} detents={[0.92]} title={t('coachTraining:addAPart')}>
    <div className="grid gap-5 pb-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium text-ink">{t('coachTraining:pickAPart')}</legend>
        <div className="grid grid-cols-1 gap-2 tablet:grid-cols-2">
          {PART_TYPES.map(type => <button key={type.key} type="button" aria-pressed={picked === type.key}
            onClick={() => { setPicked(type.key); setName(''); setProblem(null) }}
            className={`grid gap-1 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${picked === type.key ? 'border-brand bg-brand/10' : 'border-line bg-surface'}`}>
            <span className="text-[15px] font-medium text-ink">{partName(type.name)}</span>
            {partNote(type.key) && <span className="text-sm text-ink-3">{partNote(type.key)}</span>}
          </button>)}
        </div>
      </fieldset>
      {/* TRAK-520: the example sits in the box, not under it. */}
      <Input label={t('coachTraining:orNameOwn')} placeholder={t('coachTraining:orNameOwnEx')} value={name}
        maxLength={PART_NAME_MAX} autoComplete="off" onChange={e => { setName(e.target.value); if (e.target.value.trim()) setPicked(null); setProblem(null) }} />
      {problem && <p role="alert" className="text-[15px] text-danger">{problem}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{t('coachSchedule:cancel')}</Button>
        <Button onClick={add}>{t('coachTraining:addPart')}</Button>
      </div>
    </div>
  </BottomSheet>
}

type Filter = 'all' | 'club' | 'used'

/** Find another drill (TRAK-404, Kostas 10 Nov: a fourth choice, from the whole Drill Library). The part's own drills
 *  first, grouped by drill type (team drills first, then Individual and Goalkeeping), then the rest of the Library by
 *  kind; the search covers it all. */
export function MoreDrillsSheet({ part, players, usage, bookmarks, club = [], onClose, onPick }: {
  part: Part | null; players: number; usage: Usage; bookmarks: readonly string[]; club?: readonly ClubDrill[]; onClose: () => void
  onPick: (drill: PlanDrill) => void
}) {
  const [query, setQuery] = useState('')
  // TRAK-641: an academy with club drills opens on them; All is the Trak Library.
  const start: Filter = club.length ? 'club' : 'all'
  const [filter, setFilter] = useState<Filter>(start)
  const { t } = useTranslation()
  useEffect(() => { if (part) { setQuery(''); setFilter(start) } }, [part?.key]) // eslint-disable-line react-hooks/exhaustive-deps -- a new part starts afresh
  const own = useMemo(() => part ? libraryFor(part.type) : [], [part])
  const rest = useMemo(() => part && hasOwnDrills(part.type) ? LIBRARY.filter(d => !own.includes(d)) : [], [part, own])
  const pool = useMemo(() => [...own, ...rest], [own, rest])
  const all = useMemo(() => pool.map(d => fromLibrary(d, players, START_LEVEL)), [pool, players])
  if (!part) return null
  const byId = new Map(all.map(d => [d.trak_drill, d]))
  const found = query.trim() ? searchDrills(query, { players, level: START_LEVEL }, () => true, pool) : pool
  const shown = found.filter(d => filter === 'all' || usage.byDrill.has(drillKey(byId.get(d.id)!) ?? ''))
  // TRAK-409: groups are named in the words the coach reads.
  const individual = t('coachTraining:libShowIndividual'), goalkeeping = t('coachTraining:libShowGoalkeeping')
  const groupOf = (d: LibraryDrill) => d.focus === 'individual' ? individual : d.focus === 'goalkeeping' ? goalkeeping
    : d.kind === 'warmup' ? kindName(d.kind) : typeName(d.type)
  // Searching, the best match first, in one list; otherwise by drill type, in the Library's order.
  const mine = shown.filter(d => own.includes(d)), others = shown.filter(d => !own.includes(d))
  const groups = query.trim() ? [{ name: t('coachTraining:drillsFound'), drills: shown }]
    : [...[...new Set(mine.filter(d => d.focus === 'team').map(groupOf)), individual, goalkeeping]
        .map(name => ({ name, drills: mine.filter(d => groupOf(d) === name) })),
      // The rest of the Library, by kind.
      ...KIND_ORDER.map(kind => ({ name: kindLong(kind), drills: others.filter(d => d.kind === kind), rest: true }))]
      .filter(g => g.drills.length)
  const firstRest = groups.findIndex(g => 'rest' in g)
  return <BottomSheet className="arc" open onOpenChange={next => { if (!next) onClose() }} detents={[0.92]}
    title={t('coachTraining:findFor', { part: partName(part.name) })}>
    <div className="grid gap-4 pb-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1"><SearchField label={t('coachTraining:searchDrills')} placeholder={t('coachTraining:searchDrillsEx')} value={query} onValueChange={setQuery} /></div>
        <SegmentedControl label={t('coachTraining:show')} value={filter} onValueChange={value => setFilter(value as Filter)}
          options={[{ value: 'all', label: t('coachTraining:filterAll') },
            ...(club.length ? [{ value: 'club', label: t('coachTraining:clubDrills') }] : []),
            { value: 'used', label: t('coachTraining:youveUsed') }]} />
      </div>
      {filter === 'club' ? <ClubChoices part={part} club={club} query={query} onPick={onPick} /> : <>
      {/* TRAK-457: nothing used yet is an empty state (an icon, "No drills yet"), not a sentence. */}
      {groups.length === 0 ? filter === 'used' && !query.trim()
        ? <EmptyState icon={<ClipboardList size={24} strokeWidth={1.5} />} title={t('coachTraining:noneUsed')} />
        : <p className="text-[15px] text-ink-2">{t('coachTraining:noDrillsMatch')}</p>
        : groups.map((group, i) => <section key={group.name} aria-label={group.name} className="grid gap-2">
          {/* TRAK-520 (Imad, 20 Nov): a rule where the rest of the Library starts, without "The rest of the Drill Library". */}
          {i === firstRest && i > 0 && <hr aria-hidden className="border-line" />}
          <h3 className={HEADING}>{group.name}</h3>
          <ul aria-label={group.name} className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {group.drills.map(lib => {
              const d = byId.get(lib.id)!
              const picked = isSameDrill(d, part.drill)
              const tag = tagFor(d, part.type, all, usage, bookmarks)
              return <li key={lib.id} className="flex items-center justify-between gap-3 py-3">
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="text-[15px] font-medium text-ink break-words">{lib.name}</p>
                  <p className="text-[13px] text-ink-3">{[d.numbers, d.area].filter(Boolean).join(' · ')}</p>
                  {tag && <p className="text-[13px] text-brand">{tag}</p>}
                </div>
                {picked ? <Badge tone="success"><Check aria-hidden size={14} />{t('coachTraining:picked')}</Badge>
                  : <Button size="sm" variant="secondary" aria-label={t('coachTraining:pickNamed', { name: lib.name })} onClick={() => onPick(d)}>{t('coachTraining:pick')}</Button>}
              </li>
            })}
          </ul>
        </section>)}
      </>}
      <div className="flex justify-end"><Button variant="secondary" onClick={onClose}>{t('coachSchedule:close')}</Button></div>
    </div>
  </BottomSheet>
}

/** TRAK-641: Find another drill's Club drills choice: the club drills that fit the part first, then the club's other
 *  drills, each with its picture, players · time and how many trainings used it. The search looks through them. */
function ClubChoices({ part, club, query, onPick }: { part: Part; club: readonly ClubDrill[]; query: string; onPick: (drill: PlanDrill) => void }) {
  const { t } = useTranslation()
  const found = query.trim() ? searchClubDrills(query, club) : [...club]
  const fits = clubFor(part.type, found)
  const others = found.filter(d => !fits.includes(d))
  const pictures = useClubPictures(found.map(d => d.pictures[0] ?? ''))
  const uses = useClubDrillUses()
  const groups = [
    { name: t('coachTraining:clubFor', { part: partName(part.name) }), drills: fits },
    { name: t('coachTraining:clubOthers'), drills: others },
  ].filter(g => g.drills.length)
  if (!groups.length) return <p className="text-[15px] text-ink-2">{t('coachTraining:noDrillsMatch')}</p>
  return <>{groups.map((group, i) => <section key={group.name} aria-label={group.name} className="grid gap-2">
    {i > 0 && <hr aria-hidden className="border-line" />}
    <h3 className={HEADING}>{group.name}</h3>
    <ul aria-label={group.name} className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
      {group.drills.map(drill => {
        const picked = part.drill?.source === 'club' && part.drill.club_drill === drill.id
        const used = uses.data?.[drill.id]?.length ?? 0
        return <li key={drill.id} className="flex items-center justify-between gap-3 py-3">
          <ClubPicture src={drill.pictures[0] ? pictures.data?.[drill.pictures[0]] : undefined} className="w-[88px] flex-none rounded-lg border border-line" />
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="text-[15px] font-medium text-ink break-words">{drill.name}</p>
            <p className="text-[13px] text-ink-3">{playersAndTime(drill)}</p>
            {uses.isSuccess && <p className="text-[13px] text-brand">{t('coachTraining:clubUsedIn', { count: used })}</p>}
          </div>
          {picked ? <Badge tone="success"><Check aria-hidden size={14} />{t('coachTraining:picked')}</Badge>
            : <Button size="sm" variant="secondary" aria-label={t('coachTraining:pickNamed', { name: drill.name })} onClick={() => onPick(fromClub(drill))}>{t('coachTraining:pick')}</Button>}
        </li>
      })}
    </ul>
  </section>)}</>
}

/** View drill: a Library drill fitted to the squad, with its picture, Easier / Harder (and what changed), the five
 *  details, why, how and what to watch for. Use this drill picks it at the level set here; the picked drill opens at
 *  its own level, and Done keeps a change. */
export function ViewDrillSheet({ drill, part, players, onClose, onUse }: {
  drill: LibraryDrill | null; part: Part | null; players: number; onClose: () => void; onUse: (drill: PlanDrill) => void
}) {
  const picked = !!drill && libraryOf(part?.drill)?.id === drill.id
  const start = picked ? part?.drill?.trak_level ?? START_LEVEL : START_LEVEL
  const [level, setLevel] = useState(start)
  const [changed, setChanged] = useState<Changed | null>(null)
  const { t, language } = useLanguage()
  useEffect(() => { setLevel(start); setChanged(null) }, [drill?.id]) // eslint-disable-line react-hooks/exhaustive-deps -- each drill opens afresh
  if (!drill || !part) return null
  // TRAK-409: shown in the coach's language; the plan still saves the English drill (fromLibrary).
  const shown = shownDrill(drill)
  const fitted = fit(shown, players, level, language)
  const press = (by: -1 | 1) => {
    const next = step(shown, players, level, by, language)
    if (next) { setLevel(next.level); setChanged(changedBy(by, next.changes, language)) }
  }
  const use = () => onUse(fromLibrary(drill, players, level))
  // Kostas, 10 Nov: wider than the other pop-ups, so the picture and the words beside it have room.
  return <BottomSheet className="arc" wide open onOpenChange={next => { if (!next) onClose() }} detents={[0.96]} title={shown.name}>
    <div className="grid gap-4 pb-4">
      <p className="flex flex-wrap gap-1.5">
        <span className={CHIP}>{kindName(drill.kind)}</span>
        {drill.kind !== 'warmup' && <span className={CHIP}>{typeName(drill.type)}</span>}
      </p>
      <div className="grid items-start gap-4 laptop:grid-cols-[minmax(0,1.4fr)_minmax(260px,1fr)]">
        <div className="grid gap-3">
          <DrillPitch drill={shown} players={players} level={level} />
          <PitchKey legend={fitted.legend} />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={nextLevel(drill, players, level, -1) === null} onClick={() => press(-1)}><ArrowDown aria-hidden size={16} />{t('coachTraining:easier')}</Button>
            <Button variant="secondary" disabled={nextLevel(drill, players, level, 1) === null} onClick={() => press(1)}><ArrowUp aria-hidden size={16} />{t('coachTraining:harder')}</Button>
          </div>
          <ChangeNote changed={changed} />
        </div>
        <div className="grid gap-4"><AboutDrill drill={shown} /></div>
      </div>
      <DetailList details={fitted.details} changed={changed} />
      <div className="flex flex-wrap justify-end gap-2">
        {picked ? <Button onClick={use}><Check aria-hidden size={16} />{t('coachTraining:done')}</Button> : <>
          <Button variant="secondary" onClick={onClose}>{t('coachSchedule:close')}</Button>
          <Button onClick={use}>{t('coachTraining:useThisDrill')}</Button>
        </>}
      </div>
    </div>
  </BottomSheet>
}
