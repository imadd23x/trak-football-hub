import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Bookmark, ChevronRight, ClipboardList, Minus, Plus, Repeat, Search } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import { PRACTICE_KIND_COLOURS } from '@/lib/fixed-colours'
import { SLOTS, clubChoice, libraryChoice } from '@/lib/training/build'
import {
  KINDS, KIND_ORDER, LIBRARY, PLAYERS_TODAY, START_LEVEL, anotherDrill, changedBy, drillPath, kindLong, kindName, typeName, fit, foundAs,
  shownDrill, squadPlayers, type Changed, kindInfo, libraryDrill, type DrillTypeName, nextLevel, refit, searchDrills, step, typesOf,
  type Kind, type LibraryDrill, type Squad,
} from '@/lib/training/library'
import { useAcademyName, useBookmarks, useClubDrills, useClubDrillUses, useClubPictures, useObjectiveKeys, useSquadSize } from '@/components/coach/training/useTraining'
import { forObjectives } from '@/lib/training/library/objectives'
import { ClubDrillCards, ClubPicture } from '@/components/coach/training/club/ClubDrillCard'
import { AddClubToTraining } from '@/components/coach/training/library/AddToTraining'
import { viewPath } from '@/lib/training/plans'
import { gameWhen } from '@/components/coach/games/useGames'
import { CLUB_DRILLS_PATH, CLUB_GROUPS, CLUB_GROUP_WORD, CLUB_KIND_WORD, clubBookmarkId, clubDrillPath, searchClubDrills, type ClubDrill, type ClubGroup } from '@/lib/training/club'
import { DrillCards } from '@/components/coach/training/library/DrillCard'
import { BuildStart, BuilderPanel, DrillAdd, LaterPanel, startLater, useBuilder, useLaterBuilder, useNextPlan, type Builder, type NextPlan } from '@/components/coach/training/SessionBuilder'
import { SavedSessions } from '@/components/coach/training/SavedSessions'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { ExpandingSearch, type ExpandingSearchItem } from '@/components/arc/expanding-search/expanding-search'
import { DrillPitch, PitchKey } from '@/components/coach/training/library/DrillPitch'
import { PageBookmark } from '@/components/coach/training/library/BookmarkButton'
import { AddToTraining } from '@/components/coach/training/library/AddToTraining'
import { AboutDrill, ChangeNote, DetailList } from '@/components/coach/training/library/DrillInfo'
import { HEADING } from '@/components/coach/pitch-ready'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { LoadError, WIDE_COLUMN } from '@/components/trak'
import { Arriving, Bone } from '@/components/trak/Outline'
import { ClubDrillsOutline, DrillCardsOutline, DrillPageOutline, DrillShelvesOutline, DrillsOutline } from '@/components/coach/training/DrillOutlines'
import { SHELF_GRID } from '@/components/coach/training/drill-grid'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Button } from '@/components/arc/button/button'
import { PageTop } from '@/components/coach/PageTop'
import { useLanguage, useTranslation } from '@/lib/i18n'
import { Chip, IconButton, RowButton } from '@/components/trak/standard'
import { EmptyState } from '@/components/arc/empty-state/empty-state'

/* TRAK-387 (Drill Library 3/11, parent TRAK-384): Training › Drills is the new Library, from the 8 Nov mockup. Find a
   drill (results take the place of everything else while the coach types), My drills and All drills, then "What kind
   of practice?" with Steve's three kinds. A practice page lists its drill types simple to complex; All drills groups
   every drill Get ready → Technical → Skill → Game related. Every picture is fitted to the coach's squad at the standard
   level. Searches and filters live in the address, so Back returns to the same spot. No coach-made drills (Kostas,
   8 Nov). TRAK-394 (Drill Library 9/11): Change any practice joins the links under the kinds, and the old FA Library's
   tiles left (Play It Right was only reached through them); players keep Play It Right. No Programmes link (Kostas,
   8 Nov). TRAK-783 (Kostas, 8 Dec): the FA Library's own pages at /coach/trainings, kept for an academy with Training
   off, are gone; their address opens Drills. */

type PracticeKind = Exclude<Kind, 'warmup'>
// TRAK-408: the screens' words in the language showing; the drills' own wording (names, kinds, types) is TRAK-409.
const GROUP_NAME = { warmup: 'coachTraining:libGroupWarmup', technical: 'coachTraining:libGroupTechnical', skill: 'coachTraining:libGroupSkill', game: 'coachTraining:libGroupGame' } as const satisfies Record<Kind, string>

/** The squad every picture is fitted to: the squad picked at the top (or the whole roster on All), kept to what a
 *  drill can be drawn for, at the standard level. */
function useLibrarySquad(): { squad: Squad | null; name: string | null } {
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  // Wait for the squads, so the squad (and the drill page's Easier, Harder and Players today) doesn't start over when
  // they arrive. Without them, the whole roster.
  const known = coachSquad.ready || coachSquad.failed
  const name = known && !coachSquad.everySquad ? coachSquad.squad : null
  const size = useSquadSize(name)
  if (!known || size.isPending) return { squad: null, name }
  const roster = size.data ?? 0
  const players = squadPlayers(roster)
  return {
    squad: { players, level: START_LEVEL },
    name,
  }
}

/** TRAK-520 (Imad, 20 Nov): the Library's pages have no intro line; only a drill's page has something under its title
 *  (its kind and type). */
function SubPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-ground pb-28">
      <div className={WIDE_COLUMN}>
        <PageTop className="arc" title={title} trail={<CoachTrail current={title} />}
          below={intro ? <p className="max-w-[60ch] text-body text-ink-2">{intro}</p> : undefined} />
        {children}
      </div>
    </div>
  )
}

/** The search box: Arc's search field with its magnifier, the same box as Past trainings and Squad (TRAK-431, Kostas
 *  16 Nov, in place of 6 Nov's plain box). The page's heading says what it searches, so its label is for screen readers. */
function FindBox({ value, onChange, big = false }: { value: string; onChange: (q: string) => void; big?: boolean }) {
  const { t } = useTranslation()
  return <div className={`arc [&_label]:sr-only ${big ? '[&_input]:text-heading [&>div>div]:min-h-14' : ''}`}>
    {/* TRAK-520 (Imad, 20 Nov): the example in the box, in place of "Search". */}
    <SearchField label={t('coachTraining:searchDrills')} autoComplete="off" value={value} onValueChange={onChange} placeholder={t('coachTraining:searchDrillsEx')} />
  </div>
}

/** The search in the address: typing replaces it, so Back skips each letter. */
function useQueryParam(key: string): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams()
  const value = params.get(key) ?? ''
  const set = (next: string) => setParams(current => {
    const p = new URLSearchParams(current)
    if (next) p.set(key, next); else p.delete(key)
    return p
  }, { replace: true })
  return [value, set]
}

const Empty = ({ children }: { children: ReactNode }) =>
  <p className="rounded-2xl border border-line bg-surface p-5 laptop:p-6 text-body text-ink-2">{children}</p>

const NoMatch = () => {
  const { t } = useTranslation()
  return <EmptyState className="arc" icon={<Search size={24} strokeWidth={1.5} />} title={t('coachTraining:noDrillsMatch')} />
}

const GroupLabel = ({ id, children }: { id: string; children: ReactNode }) =>
  <h2 id={id} className={`mb-2.5 ${HEADING}`}>{children}</h2>

/* ── Drills (the tab) ───────────────────────────────────────────────────── */

/** TRAK-929 (Coach reimagined Drills 1/3, 19 Dec mockup): Drills opens closed, "Build a session" with the next training
 *  over every drill. Opened, it builds that training's session in four parts (SessionBuilder), and the list below shows
 *  the drills of the part being filled, each with Add. The address keeps it open (?build=<training>), so Back from a
 *  drill's page returns to it. Replaces the landing's tiles, "What kind of practice?" and the links under it. TRAK-935:
 *  Change any practice and My drills' page are gone; Saved drills and the rows take their place. TRAK-930: Saved
 *  sessions sit between the two, and `?build=later` builds a session to reuse. */
export function LibraryHome() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  // TRAK-990: all of it at once, so a saved session never comes late and pushes the drills down.
  return <Arriving outline={<DrillsOutline label={t('coachTraining:libLoadingDrills')} building={params.has('build')} />}><Home /></Arriving>
}

function Home() {
  const plan = useNextPlan()
  const [params, setParams] = useSearchParams()
  // TRAK-930: Undo on a toast can come after the page has gone; only a page still showing closes its builder.
  const showing = useRef(false)
  useEffect(() => { showing.current = true; return () => { showing.current = false } }, [])
  const next = plan.next
  const open = (id: string | null) => setParams(current => {
    const p = new URLSearchParams(current)
    if (id) p.set('build', id); else p.delete('build')
    p.delete('show')
    return p
  }, { replace: true })
  const build = params.get('build')
  if (build === LATER) return <OpenLater onClose={() => open(null)} />
  if (next && build === next.training.id) return <OpenBuilder key={next.training.id} next={next} everySquad={plan.everySquad} onClose={() => open(null)} />
  return <div className="grid gap-9 pt-2">
    <BuildStart plan={plan} onOpen={() => next && open(next.training.id)} onLater={() => { startLater(); open(LATER) }} />
    {/* TRAK-930: after Use, the builder opens on the training if it's the next one; Undo closes it again. */}
    <SavedSessions onEdit={session => { startLater(session); open(LATER) }} onUsed={id => { if (id === next?.training.id) open(id) }}
      onUndone={id => { if (showing.current && new URLSearchParams(window.location.search).get('build') === id) open(null) }} />
    <DrillList />
  </div>
}

/** TRAK-930: `?build=later` is the session being built to reuse (SessionBuilder's startLater). */
const LATER = 'later'

/** The builder waits for the training's squad, whose size every drill is fitted to (as Plan session's are). */
function OpenBuilder({ next, everySquad, onClose }: { next: NextPlan; everySquad: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const size = useSquadSize(next.training.squad)
  if (size.isPending) return <DrillsOutline label={t('coachTraining:libLoadingDrills')} building />
  return <BuilderBody next={next} players={squadPlayers(size.data)} everySquad={everySquad} onClose={onClose} />
}

function BuilderBody({ next, players, everySquad, onClose }: { next: NextPlan; players: number; everySquad: boolean; onClose: () => void }) {
  const b = useBuilder(next, players)
  return <div className="grid gap-9 pt-2">
    <BuilderPanel next={next} b={b} everySquad={everySquad} onClose={onClose} onPick={b.pick} />
    <DrillList adding={next.fits ? b : undefined} />
  </div>
}

/** TRAK-930: a session to reuse has no training: its drills are fitted to the squad picked at the top, as the list is. */
function OpenLater({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { squad } = useLibrarySquad()
  if (!squad) return <DrillsOutline label={t('coachTraining:libLoadingDrills')} building />
  return <LaterBody players={squad.players} onClose={onClose} />
}

function LaterBody({ players, onClose }: { players: number; onClose: () => void }) {
  const b = useLaterBuilder(players, onClose)
  return <div className="grid gap-9 pt-2">
    <LaterPanel b={b} onPick={b.pick} />
    <DrillList adding={b} />
  </div>
}

/* TRAK-935 (Imad's feedback on TRAK-929, 19 Dec, mockup first): the rows, in order. Each drill sits in one: the four
   kinds hold the team drills, Individual work and Goalkeeping the rest. The club's own come first, when it has some. */
type RowKey = Kind | 'individual' | 'goalkeeping'
const ROWS: { key: RowKey; keep: (d: LibraryDrill) => boolean }[] = [
  ...KIND_ORDER.map(k => ({ key: k as RowKey, keep: (d: LibraryDrill) => d.kind === k && d.focus === 'team' })),
  { key: 'individual', keep: d => d.focus === 'individual' },
  { key: 'goalkeeping', keep: d => d.focus === 'goalkeeping' },
]
const CLUB = 'club', SAVED = 'saved', OBJECTIVES = 'objectives', SHELF = 5

function ShowAll({ count, name, onShow }: { count: number; name: string; onShow: () => void }) {
  const { t } = useTranslation()
  return <RowButton onClick={onShow} label={t('coachTraining:rowShowAllAria', { count, row: name })}
    className="flex h-full min-h-[120px] w-full flex-col items-start justify-center rounded-2xl border border-line bg-raised p-4 text-left text-ink hover:bg-ground  tablet:p-5">
    <span className="mb-1.5 font-kit kit-row leading-none text-brand">{count}</span>
    <span className="text-body font-semibold">{t('coachTraining:rowShowAll')}</span>
    <span className="text-meta text-ink-3">{name}</span>
    <ChevronRight aria-hidden size={20} className="mt-2.5 text-brand" />
  </RowButton>
}

/** Every drill in rows of five, each with Show all. Above them: Arc's Expanding search (it opens a drill; it doesn't
 *  narrow the list), the filter (All drills or one row) and Saved drills (the bookmarked ones). The filter and Saved
 *  drills live in the address. TRAK-931: For your objectives, in the filter, keeps the drills that train the squad's
 *  ready-made season objectives (lib/training/library/objectives.ts). While the builder fills a part: that part's
 *  kind, each card with Add, Swap in or In session, and the search adds the drill it finds. A card opens the drill's
 *  page, as before. */
function DrillList({ adding }: { adding?: Builder }) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const { squad, name } = useLibrarySquad()
  const objectives = useObjectiveKeys(name)
  const bookmarks = useBookmarks()
  const club = useClubDrills().data ?? []
  const [show, setShow] = useQueryParam('show')
  const [searching, setSearching] = useState(false)
  const kind = adding ? SLOTS[adding.at].kind : null
  const bm = bookmarks.data ?? []
  const ofKind = (d: { kind: string }) => !kind || d.kind === kind
  const libMarked = (d: LibraryDrill) => bm.includes(d.id)
  const clubMarked = (d: ClubDrill) => bm.includes(clubBookmarkId(d.id))
  const rowName = (key: RowKey | typeof CLUB) => key === CLUB ? t('coachTraining:clubDrills') : key === 'individual' ? t('coachTraining:libIndividualWork')
    : key === 'goalkeeping' ? t('coachTraining:libGoalkeeping') : kindName(key)
  const saved = show === SAVED
  const row = kind ? undefined : ROWS.find(r => r.key === show)
  const clubRow = !kind && show === CLUB && club.length > 0
  const mine = !kind && show === OBJECTIVES, forYours = LIBRARY.filter(forObjectives(objectives.data ?? new Set()))
  const libraryAll = LIBRARY.filter(ofKind), clubAll = club.filter(ofKind)
  const savedCount = libraryAll.filter(libMarked).length + clubAll.filter(clubMarked).length
  // What shows: Saved drills, one row, the part's kind while building, or every row.
  const lib = saved ? libraryAll.filter(libMarked) : row ? LIBRARY.filter(row.keep) : mine ? forYours : clubRow ? [] : libraryAll
  const clubShown = saved ? clubAll.filter(clubMarked) : row || mine ? [] : clubAll
  const title = saved ? t('coachTraining:savedDrills') : kind ? t('coachTraining:kindDrills', { kind: kindName(kind) })
    : row ? (row.key === 'individual' || row.key === 'goalkeeping' ? rowName(row.key) : t('coachTraining:kindDrills', { kind: kindName(row.key) }))
    : clubRow ? rowName(CLUB) : mine ? t('coachTraining:forObjectives') : t('coachTraining:libAllDrills')
  const notes = (d: LibraryDrill) => kindName(d.kind)
  const libAction = adding && ((d: LibraryDrill) =>
    <DrillAdd b={adding} drillKey={`trak:${d.id}`} name={shownDrill(d).name} choice={() => libraryChoice(d, adding.players)} />)
  const clubAction = adding && ((d: ClubDrill) => <DrillAdd b={adding} drillKey={`club:${d.id}`} name={d.name} choice={() => clubChoice(d)} />)
  const shelves = [
    ...(club.length ? [{ key: CLUB as RowKey | typeof CLUB, lib: [] as LibraryDrill[], club }] : []),
    ...ROWS.map(r => ({ key: r.key as RowKey | typeof CLUB, lib: LIBRARY.filter(r.keep), club: [] as ClubDrill[] })),
  ].filter(g => g.lib.length || g.club.length)
  const showRow = (key: string) => {
    setShow(key)
    document.getElementById('drills-heading')?.scrollIntoView({ block: 'start' })
  }
  const filter = [
    { label: t('coachTraining:libAllDrills'), hint: String(LIBRARY.length + club.length), current: !saved && !row && !clubRow && !mine, onSelect: () => setShow('') },
    { label: t('coachTraining:forObjectives'), hint: String(forYours.length), current: mine, onSelect: () => showRow(OBJECTIVES) },
    ...shelves.map(g => ({ label: rowName(g.key), hint: String(g.lib.length + g.club.length), current: g.key === (clubRow ? CLUB : row?.key), onSelect: () => showRow(g.key) })),
  ]
  // The search: every drill (the part's kind while building), found by Trak's own search, grouped by row.
  const action = (key: string) => adding?.has(key) ? t('coachTraining:inSession') : adding?.current ? t('coachTraining:swapIn') : t('coachTraining:libAdd')
  const libItem = (d: LibraryDrill): ExpandingSearchItem => ({
    id: `trak:${d.id}`, title: shownDrill(d).name, group: kind ? kindName(kind) : rowName(ROWS.find(r => r.keep(d))!.key),
    meta: adding ? action(`trak:${d.id}`) : squad ? (({ numbers, area }) => `${numbers}, ${area}`)(fit(d, squad.players, squad.level, language).details) : undefined,
  })
  const clubItem = (d: ClubDrill): ExpandingSearchItem => ({
    id: `club:${d.id}`, title: d.name, group: rowName(CLUB), meta: adding ? action(`club:${d.id}`) : [d.players, d.timeLabel].filter(Boolean).join(', ') || undefined,
  })
  // Club drills first (TRAK-638), before the search keeps its first six.
  const find = (query: string) => [
    ...searchClubDrills(query, clubAll).map(clubItem),
    ...(squad ? searchDrills(query, squad, ofKind) : []).map(libItem),
  ]
  const pick = (item: ExpandingSearchItem) => {
    const [from, id] = item.id.split(/:(.*)/)
    const d = from === 'club' ? club.find(c => c.id === id) : libraryDrill(id)
    if (!d) return
    if (!adding) return navigate(from === 'club' ? clubDrillPath(id) : drillPath(id))
    if (adding.has(item.id)) return
    adding.add(from === 'club' ? clubChoice(d as ClubDrill) : libraryChoice(d as LibraryDrill, adding.players), item.title)
  }
  const count = lib.length + clubShown.length

  return <section aria-labelledby="drills-heading" className="grid gap-4">
    <div className="flex flex-wrap items-center gap-3">
      <h2 id="drills-heading" className="mr-auto flex basis-full items-baseline gap-2 text-card font-semibold text-ink tablet:basis-auto">
        {title}<span className="font-kit kit-row text-ink-3">{count}</span></h2>
      {/* The search's lane: an icon until it opens; open on a phone, it takes the line under the heading. */}
      <div className={`arc tablet:w-auto tablet:max-w-[360px] tablet:flex-1 tablet:basis-auto ${searching ? 'basis-full' : 'w-11 flex-none'}`}>
        <ExpandingSearch label={t('coachTraining:searchDrills')} placeholder={t('coachTraining:searchDrillsEx')} items={[...clubAll.map(clubItem), ...libraryAll.map(libItem)]}
          find={find} onSelect={pick} onExpandedChange={setSearching} emptyHint={t('coachTraining:searchHint')}
          words={{ noResults: query => t('coachTraining:searchNone', { query }), resultsFor: query => t('coachTraining:searchFor', { query }),
            count: n => t('coachTraining:searchCount', { count: n }), clear: t('coachTraining:searchClear') }} />
      </div>
      {!kind && <div className="arc"><DropdownMenu label={row ? rowName(row.key) : clubRow ? rowName(CLUB) : mine ? t('coachTraining:forObjectives') : t('coachTraining:libAllDrills')} items={filter} /></div>}
      <Chip on={saved} onClick={() => setShow(saved ? '' : SAVED)} className="inline-flex items-center gap-2">
        <Bookmark aria-hidden size={16} strokeWidth={2} fill={saved ? 'currentColor' : 'none'} />{t('coachTraining:savedDrills')}
        <span className={`font-kit kit-row ${saved ? 'text-brand' : 'text-ink-3'}`}>{savedCount}</span>
      </Chip>
    </div>
    {/* TRAK-884: the cards as an outline until the squad's drills are known. */}
    {!squad || (mine && objectives.isLoading) ? (saved || row || clubRow || mine || kind ? <DrillCardsOutline label={t('coachTraining:libLoadingDrills')} /> : <DrillShelvesOutline label={t('coachTraining:libLoadingDrills')} />)
      : mine && objectives.isError ? <LoadError onRetry={() => void objectives.refetch()} retrying={objectives.isFetching} />
      : !count ? <EmptyState className="arc" icon={saved ? <Bookmark size={24} strokeWidth={1.5} /> : <ClipboardList size={24} strokeWidth={1.5} />} title={saved ? t('coachTraining:noSaved') : mine ? t('coachTraining:noForObjectives') : t('coachTraining:libNoneYet')} />
      : saved || row || clubRow || mine || kind ? <div className="grid gap-3">
        {clubShown.length > 0 && <ClubDrillCards drills={clubShown} action={clubAction} label={rowName(CLUB)} />}
        {lib.length > 0 && <DrillCards drills={lib} players={squad.players} level={squad.level} notes={notes} action={libAction} label={title} />}
      </div>
      : <div className="grid gap-7">
        {shelves.map(g => {
          const name = rowName(g.key), all = g.lib.length + g.club.length, colour = PRACTICE_KIND_COLOURS[g.key as Kind] as string | undefined
          const more = all > SHELF ? <ShowAll count={all} name={name} onShow={() => showRow(g.key)} /> : undefined
          return <section key={g.key} aria-labelledby={`drills-${g.key}`} className="grid gap-3">
            <h3 id={`drills-${g.key}`} className="flex items-center gap-2 text-heading font-semibold text-ink">
              <span aria-hidden className={`h-2.5 w-2.5 flex-none rounded-full ${colour ? '' : 'bg-ink-3'}`} style={colour ? { background: colour } : undefined} />{name}
              <span className="font-kit kit-row text-ink-3">{all}</span></h3>
            {g.club.length > 0 ? <ClubDrillCards drills={g.club.slice(0, SHELF)} className={SHELF_GRID} more={more} />
              : <DrillCards drills={g.lib.slice(0, SHELF)} players={squad.players} level={squad.level} notes={notes} className={SHELF_GRID} more={more} />}
          </section>
        })}
      </div>}
  </section>
}

/* ── Club drills ────────────────────────────────────────────────────────── */

/** TRAK-639 (Club drills 3/7, parent TRAK-636): the academy's own drills, in All drills' look, grouped the way the
 *  staff group them (Kostas, 28 Nov: Attacking, Defending, Attacking and defending, Set pieces), with those groups as
 *  the filters. The search looks only through club drills. */
export function ClubDrills() {
  const { t } = useTranslation()
  const club = useClubDrills()
  const academy = useAcademyName()
  const [rawShow, setShow] = useQueryParam('show')
  const show = (CLUB_GROUPS as readonly string[]).includes(rawShow) ? rawShow as ClubGroup : ''
  const [query, setQuery] = useQueryParam('q')
  const all = club.data ?? []
  const searching = !!query.trim()
  const kept = (searching ? searchClubDrills(query, all) : all).filter(d => !show || d.group === show)
  const intro = academy.data ? t('coachTraining:clubIntro', { club: academy.data }) : t('coachTraining:clubIntroNoName')

  return (
    <SubPage title={t('coachTraining:clubDrills')} intro={intro}>
      <div className="arc mb-4">
        <ChipGroup label={t('coachTraining:libShow')} multiple={false} value={[show]}
          options={[{ value: '', label: t('coachTraining:filterAll') }, ...CLUB_GROUPS.map(g => ({ value: g, label: t(CLUB_GROUP_WORD[g]) }))]}
          onValueChange={next => setShow(next[0] ?? '')} />
      </div>
      <div className="mb-6"><FindBox value={query} onChange={setQuery} /></div>
      <Arriving outline={<ClubDrillsOutline label={t('coachTraining:libLoadingDrills')} />}>{club.error ? <LoadError what={t('coachTraining:clubDrills')} onRetry={() => void club.refetch()} retrying={club.isFetching} />
        : club.isPending ? <ClubDrillsOutline label={t('coachTraining:libLoadingDrills')} />
        : !all.length ? <EmptyState className="arc" icon={<ClipboardList size={24} strokeWidth={1.5} />} title={t('coachTraining:clubNoneYet')} />
        : !kept.length ? <NoMatch />
        : searching ? <ClubDrillCards drills={kept} label={t('coachTraining:clubDrillsFound')} />
        : <div className="grid gap-7">
          {CLUB_GROUPS.map(group => {
            const drills = kept.filter(d => d.group === group)
            return drills.length ? <section key={group} aria-labelledby={`club-${group}`}>
              <GroupLabel id={`club-${group}`}>{t(CLUB_GROUP_WORD[group])}</GroupLabel>
              <ClubDrillCards drills={drills} />
            </section> : null
          })}
        </div>}</Arriving>
    </SubPage>
  )
}

/** TRAK-640 (Club drills 4/7, parent TRAK-636): a club drill's own page, in a Library drill's layout, with the staff's
 *  picture in place of Trak's pitch (Kostas, 28 Nov). No Players today, Easier or Harder: the picture shows one set-up.
 *  The facts are the staff's (time, players, pitches, area), with their own name for the drill, and Used in lists the
 *  coach's trainings that used it. */
export function ClubDrillPage() {
  const { t } = useTranslation()
  // TRAK-990: with the trainings it was used in, which would push its buttons down.
  const uses = useClubDrillUses()
  const { clubId } = useParams()
  const club = useClubDrills()
  const drill = club.data?.find(d => d.id === clubId)
  if (club.isSuccess && !drill) return <Navigate to={CLUB_DRILLS_PATH} replace />
  if (club.error) return <SubPage title={t('coachTraining:clubDrills')}>
    <LoadError what={t('coachTraining:clubDrills')} onRetry={() => void club.refetch()} retrying={club.isFetching} /></SubPage>
  if (!drill || uses.isPending) return <SubPage title={drill?.name ?? t('coachTraining:clubDrills')} intro={<Bone className="h-[22px] w-44 rounded-full laptop:h-6" />}><DrillPageOutline label={t('coachTraining:libLoadingDrill')} club /></SubPage>
  return <SubPage title={drill.name} intro={<span className="flex flex-wrap gap-1.5">
      <StatusPill tone="fact" size="sm">{t(CLUB_KIND_WORD[drill.kind])}</StatusPill>
      <StatusPill tone="fact" size="sm">{t(CLUB_GROUP_WORD[drill.group])}</StatusPill>
      <StatusPill tone="fact" size="sm">{t('coachTraining:clubChip')}</StatusPill>
    </span>}>
    <ClubDrillBody key={drill.id} drill={drill} />
  </SubPage>
}

function ClubDrillBody({ drill }: { drill: ClubDrill }) {
  const { t } = useTranslation()
  const pictures = useClubPictures(drill.pictures)
  const [shown, setShown] = useState(drill.pictures[0] ?? '')
  const uses = useClubDrillUses()
  const usedIn = uses.data?.[drill.id] ?? []
  const facts = [
    { key: 'time', name: t('coachTraining:clubFactTime'), value: drill.timeLabel },
    { key: 'players', name: t('coachTraining:clubFactPlayers'), value: drill.players },
    { key: 'pitches', name: t('coachTraining:clubFactPitches'), value: drill.pitches },
    { key: 'area', name: t('coachTraining:clubFactArea'), value: drill.area },
  ]
  // The Library's About drill, in the staff's words: the same three sections.
  const about = { why: drill.why, how: drill.how, watch: drill.watch } as unknown as LibraryDrill

  return <div className="grid items-start gap-4 laptop:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
    <div className="grid gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <ClubPicture src={pictures.data?.[shown]} alt={t('coachTraining:clubPictureAlt', { name: drill.name })} className="rounded-xl border border-line" />
      {drill.pictures.length > 1 && <div className="arc">
        <SegmentedControl label={t('coachTraining:clubPictures')} value={shown} onValueChange={setShown}
          options={drill.pictures.map((p, i) => ({ value: p, label: t('coachTraining:clubPicture', { n: i + 1 }) }))} />
      </div>}
      <dl className="grid overflow-hidden rounded-xl border border-line tablet:grid-cols-4">
        {facts.map(f => <div key={f.key}
          className="flex justify-between gap-3 border-b border-line px-3 py-2.5 last:border-b-0 tablet:grid tablet:content-start tablet:gap-1 tablet:border-b-0 tablet:border-r tablet:last:border-r-0">
          <dt className="flex-none text-note text-ink-3">{f.name}</dt>
          <dd className="text-right text-caption font-medium text-ink [overflow-wrap:anywhere] tablet:text-left">{f.value || '—'}</dd>
        </div>)}
      </dl>
      {drill.theirName && <p className="text-meta text-ink-3">{t('coachTraining:clubTheirName', { name: drill.theirName })}</p>}
    </div>
    <div className="grid gap-5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <AboutDrill drill={about} />
      <section aria-labelledby="club-used-in" className="grid gap-1.5">
        <h2 id="club-used-in" className={HEADING}>{t('coachTraining:clubUsedInHeading')}</h2>
        {!uses.isSuccess ? null : usedIn.length
          ? <ul className="grid gap-1 text-body">{usedIn.map(u => <li key={u.id}>
            <Link to={viewPath(u.id)} className="font-medium text-brand underline-offset-4 hover:underline">{gameWhen(u).day}</Link>
            <span className="text-ink-3">, {u.title}</span>
          </li>)}</ul>
          : <p className="text-body text-ink-3">{t('coachTraining:clubNotUsed')}</p>}
      </section>
      <div className="grid gap-2.5">
        <AddClubToTraining drill={drill} />
        <PageBookmark drill={{ id: clubBookmarkId(drill.id), name: drill.name }} />
      </div>
    </div>
  </div>
}

/** TRAK-990: these drills' cards for their outline while the squad is read: which say who they're for, and the names,
 *  that take one line or two. */
const shapesOf = (drills: LibraryDrill[]) => drills.map(d => ({ note: d.focus !== 'team', name: shownDrill(d).name }))

/* ── A practice page ────────────────────────────────────────────────────── */

/** Technical, Skill or Game related: its drill types as buttons (and All), then its drills by type, simple to complex. */
export function PracticePage() {
  const { t } = useTranslation()
  const { kind } = useParams()
  const info = KINDS.find(k => k.key === kind)
  const { squad } = useLibrarySquad()
  const [type, setType] = useQueryParam('type')
  if (!info) return <Navigate to="/coach/training/drills" replace />
  const types = typesOf(info.key)
  const shown: readonly DrillTypeName[] = types.includes(type as never) ? [type as DrillTypeName] : types
  const empty = (type: string) => type === '11 v 11' ? t('coachTraining:libNeeds22') : t('coachTraining:libNoneYet')

  return (
    <SubPage title={kindLong(info.key)}>
      <div className="arc mb-5">
        <ChipGroup label={t('coachTraining:libShowDrills')} multiple={false} value={[shown.length === 1 ? shown[0] : '']}
          options={[{ value: '', label: t('coachTraining:filterAll') }, ...types.map(type => ({ value: type, label: typeName(type) }))]}
          onValueChange={next => setType(next[0] ?? '')} />
      </div>
      {!squad ? <DrillCardsOutline label={t('coachTraining:libLoadingDrills')} groups={shown.map(type => shapesOf(LIBRARY.filter(d => d.kind === info.key && d.type === type)))} />
        : <div className="grid gap-7">
          {shown.map(type => {
            const drills = LIBRARY.filter(d => d.kind === info.key && d.type === type)
            const id = `type-${type.replace(/\W+/g, '-').toLowerCase()}`
            return <section key={type} aria-labelledby={id}>
              <GroupLabel id={id}>{typeName(type)}</GroupLabel>
              {drills.length ? <DrillCards drills={drills} players={squad.players} level={squad.level} /> : <Empty>{empty(type)}</Empty>}
            </section>
          })}
        </div>}
    </SubPage>
  )
}

/* ── All drills ─────────────────────────────────────────────────────────── */

const SHOW = ['Technical', 'Skill', 'Game related', 'Individual', 'Goalkeeping'] as const
/** The filters' words; the address keeps the English value. */
const SHOW_WORD = { Technical: 'coachTraining:libShowTechnical', Skill: 'coachTraining:libShowSkill', 'Game related': 'coachTraining:libShowGame',
  Individual: 'coachTraining:libShowIndividual', Goalkeeping: 'coachTraining:libShowGoalkeeping' } as const satisfies Record<(typeof SHOW)[number], string>

const keepFor = (show: string) => (d: LibraryDrill) =>
  !show ? true : show === 'Individual' ? d.focus === 'individual' : show === 'Goalkeeping' ? d.focus === 'goalkeeping' : kindInfo(d.kind).name === show

/** Every drill as cards, grouped by kind; searching shows the best match first. Filters: the three kinds, Individual,
 *  Goalkeeping. */
export function AllDrills() {
  const { t } = useTranslation()
  const { squad } = useLibrarySquad()
  const [rawShow, setShow] = useQueryParam('show')
  const show = (SHOW as readonly string[]).includes(rawShow) ? rawShow : ''
  const [query, setQuery] = useQueryParam('q')
  const searching = !!query.trim()
  const found = squad ? searchDrills(query, squad, keepFor(show)) : []
  const title = show ? t(SHOW_WORD[show as (typeof SHOW)[number]]) : t('coachTraining:libAllDrills')

  return (
    <SubPage title={title}>
      <div className="arc mb-4">
        <ChipGroup label={t('coachTraining:libShow')} multiple={false} value={[show]}
          options={[{ value: '', label: t('coachTraining:filterAll') }, ...SHOW.map(s => ({ value: s, label: t(SHOW_WORD[s]) }))]}
          onValueChange={next => setShow(next[0] ?? '')} />
      </div>
      <div className="mb-6"><FindBox value={query} onChange={setQuery} /></div>
      {!squad ? <DrillCardsOutline label={t('coachTraining:libLoadingDrills')} groups={KIND_ORDER.map(kind => shapesOf(LIBRARY.filter(d => d.kind === kind && keepFor(show)(d)))).filter(group => group.length)} />
        : !found.length ? <NoMatch />
        : searching ? <DrillCards drills={found} players={squad.players} level={squad.level} notes={d => foundAs(d, query, squad)} label={t('coachTraining:drillsFound')} />
        : <div className="grid gap-7">
          {KIND_ORDER.map(kind => {
            const drills = found.filter(d => d.kind === kind)
            return drills.length ? <section key={kind} aria-labelledby={`all-${kind}`}>
              <GroupLabel id={`all-${kind}`}>{t(GROUP_NAME[kind])}</GroupLabel>
              <DrillCards drills={drills} players={squad.players} level={squad.level} />
            </section> : null
          })}
        </div>}
    </SubPage>
  )
}

/* ── A drill ──────────────────────────────────────────────────────────── */


/** The drill page as the coach left it, kept in its history entry: a page laid out again (phone ↔ laptop) or opened
 *  again with Back comes back the same. */
type Kept = { drill: string; players: number; level: number; changed: Changed | null }

/** A drill's page (TRAK-389, from the 8 Nov mockup), fitted to the squad at the standard level: Players today, the
 *  picture and its key, Easier and Harder (each says what it changed and why), the five details with the changed ones
 *  marked, why, how and what to watch for, and Another drill. A new drill starts fresh. Add to training (TRAK-391), at
 *  the players and level set here, and Add to My drills (TRAK-390) sit under them. */
export function DrillPage() {
  const { t } = useTranslation()
  const { drillId } = useParams()
  const found = libraryDrill(drillId)
  const { squad, name } = useLibrarySquad()
  if (!found) return <Navigate to="/coach/training/drills" replace />
  // TRAK-409: the page shows the drill in the language showing. It saves nothing: Add to training passes only the
  // drill's id, and Plan session takes the English drill from the Library.
  const drill = shownDrill(found)
  return <SubPage title={drill.name} intro={<DrillHead drill={drill} />}>
    {!squad ? <DrillPageOutline label={t('coachTraining:libLoadingDrill')} />
      : <DrillBody key={drill.id} drill={drill} start={squad} squadName={name} />}
  </SubPage>
}

/** TRAK-457: the drill's other names ("Also called") aren't shown; search still finds the drill by them. */
function DrillHead({ drill }: { drill: LibraryDrill }) {
  const { t } = useTranslation()
  return <span className="grid gap-2">
    <span className="flex flex-wrap gap-1.5">
      <StatusPill tone="fact" size="sm">{kindName(drill.kind)}</StatusPill>
      {drill.kind !== 'warmup' && <StatusPill tone="fact" size="sm">{typeName(drill.type)}</StatusPill>}
      {drill.focus !== 'team' && <StatusPill tone="fact" size="sm">{drill.focus === 'individual' ? t('coachTraining:libFocusIndividual') : t('coachTraining:libFocusGoalkeeping')}</StatusPill>}
    </span>
  </span>
}

function DrillBody({ drill, start, squadName }: { drill: LibraryDrill; start: Squad; squadName: string | null }) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const kept = (location.state as { drillPage?: Kept } | null)?.drillPage
  const was = kept?.drill === drill.id ? kept : null
  const [players, setPlayers] = useState(was?.players ?? start.players)
  const [level, setLevel] = useState(was?.level ?? start.level)
  const [changed, setChanged] = useState<Changed | null>(was?.changed ?? null)
  const keep = (next: Omit<Kept, 'drill'>) => {
    setPlayers(next.players); setLevel(next.level); setChanged(next.changed)
    navigate(location.pathname + location.search, { replace: true, state: { ...(location.state as object | null), drillPage: { drill: drill.id, ...next } } })
  }
  const fitted = fit(drill, players, level, language)
  const another = anotherDrill(drill)

  const press = (by: -1 | 1) => {
    const next = step(drill, players, level, by, language)
    if (!next) return
    keep({ players, level: next.level, changed: changedBy(by, next.changes, language) })
  }
  const count = (by: -1 | 1) => {
    const to = Math.min(PLAYERS_TODAY.max, Math.max(PLAYERS_TODAY.min, players + by))
    if (to === players) return
    keep({ players: to, level, changed: { title: t('coachTraining:libRefitted', { players: to }), items: refit(drill, players, to, level, language) } })
  }

  return <div className="grid items-start gap-4 laptop:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
    <div className="grid gap-3.5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <div className="flex flex-wrap items-center justify-end gap-2.5" role="group" aria-label={t('coachTraining:libPlayersToday')}>
        <span className="text-caption text-ink-2">{t('coachTraining:libPlayersToday')}</span>
        <IconButton label={t('coachTraining:libOneFewer')} disabled={players <= PLAYERS_TODAY.min} onClick={() => count(-1)} kind="outlined" className="size-10 text-ink"><Minus aria-hidden size={18} /></IconButton>
        <span className="min-w-[30px] text-center text-card font-medium tabular-nums text-ink" aria-live="polite">{players}</span>
        <IconButton label={t('coachTraining:libOneMore')} disabled={players >= PLAYERS_TODAY.max} onClick={() => count(1)} kind="outlined" className="size-10 text-ink"><Plus aria-hidden size={18} /></IconButton>
      </div>
      <DrillPitch drill={drill} players={players} level={level} />
      <PitchKey legend={fitted.legend} />
      <div className="arc grid grid-cols-2 gap-2 tablet:grid-cols-3">
        <Button variant="secondary" disabled={nextLevel(drill, players, level, -1) === null} onClick={() => press(-1)}><ArrowDown aria-hidden size={16} />{t('coachTraining:easier')}</Button>
        <Button variant="secondary" disabled={nextLevel(drill, players, level, 1) === null} onClick={() => press(1)}><ArrowUp aria-hidden size={16} />{t('coachTraining:harder')}</Button>
        {another && <span className="col-span-2 grid tablet:col-span-1"><Button variant="secondary" onClick={() => navigate(drillPath(another.id))}><Repeat aria-hidden size={16} />{t('coachTraining:libAnotherDrill')}</Button></span>}
      </div>
      <ChangeNote changed={changed} />
      <DetailList details={fitted.details} changed={changed} />
    </div>
    <div className="grid gap-5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <AboutDrill drill={drill} />
      <div className="grid gap-2.5">
        <AddToTraining drill={drill} players={players} level={level} />
        <PageBookmark drill={drill} />
      </div>
    </div>
  </div>
}
