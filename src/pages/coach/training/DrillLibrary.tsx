import { useState, type ReactNode } from 'react'
import { SearchField } from '@/components/arc/search-field/search-field'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Bookmark, Minus, Plus, Repeat } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import { PRACTICE_KIND_COLOURS } from '@/lib/fixed-colours'
import { SLOTS, clubChoice, libraryChoice } from '@/lib/training/build'
import {
  CHANGE_PRACTICE_PATH, CHARACTERISTICS, KINDS, KIND_ORDER, LIBRARY, MY_DRILLS_PATH, PLAYERS_TODAY, START_LEVEL, allDrillsPath, anotherDrill,
  changedBy, characteristic, drillPath, kindLong, kindName, shownCharacteristic, typeName, fit, foundAs, shownDrill, squadPlayers, type Changed, kindInfo, libraryDrill, type DrillTypeName, nextLevel, practiceKey, practiceLayout, refit, searchDrills, step, typesOf, type Change,
  type Kind, type LibraryDrill, type Squad,
} from '@/lib/training/library'
import { useAcademyName, useBookmarks, useClubDrills, useClubDrillUses, useClubPictures, useSquadSize } from '@/components/coach/training/useTraining'
import { ClubDrillCards, ClubPicture } from '@/components/coach/training/club/ClubDrillCard'
import { AddClubToTraining } from '@/components/coach/training/library/AddToTraining'
import { viewPath } from '@/lib/training/plans'
import { gameWhen } from '@/components/coach/games/useGames'
import { CLUB_DRILLS_PATH, CLUB_GROUPS, CLUB_GROUP_WORD, CLUB_KIND_WORD, clubBookmarkId, searchClubDrills, type ClubDrill, type ClubGroup } from '@/lib/training/club'
import { DrillCards } from '@/components/coach/training/library/DrillCard'
import { BuildStart, BuilderPanel, DrillAdd, useBuilder, useNextPlan, type Builder, type NextPlan } from '@/components/coach/training/SessionBuilder'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { DrillPitch, PitchKey, PitchPicture } from '@/components/coach/training/library/DrillPitch'
import { PageBookmark } from '@/components/coach/training/library/BookmarkButton'
import { AddToTraining } from '@/components/coach/training/library/AddToTraining'
import { AboutDrill, CHIP, ChangeNote, DetailList } from '@/components/coach/training/library/DrillInfo'
import { HEADING } from '@/components/coach/pitch-ready'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { LoadError, WIDE_COLUMN } from '@/components/trak'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Button } from '@/components/arc/button/button'
import { PageTop } from '@/components/coach/PageTop'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { useLanguage, useTranslation } from '@/lib/i18n'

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
          below={intro ? <p className="max-w-[60ch] text-[15px] text-ink-2">{intro}</p> : undefined} />
        {children}
      </div>
    </div>
  )
}

/** The search box: Arc's search field with its magnifier, the same box as Past trainings and Squad (TRAK-431, Kostas
 *  16 Nov, in place of 6 Nov's plain box). The page's heading says what it searches, so its label is for screen readers. */
function FindBox({ value, onChange, big = false }: { value: string; onChange: (q: string) => void; big?: boolean }) {
  const { t } = useTranslation()
  return <div className={`arc [&_label]:sr-only ${big ? '[&_input]:text-[17px] [&>div>div]:min-h-14' : ''}`}>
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
  <p className="rounded-2xl border border-line bg-surface p-5 laptop:p-6 text-[15px] text-ink-2">{children}</p>

const GroupLabel = ({ id, children }: { id: string; children: ReactNode }) =>
  <h2 id={id} className={`mb-2.5 ${HEADING}`}>{children}</h2>

/* ── Drills (the tab) ───────────────────────────────────────────────────── */

/** TRAK-929 (Coach reimagined Drills 1/3, 19 Dec mockup): Drills opens closed, "Build a session" with the next training
 *  over every drill. Opened, it builds that training's session in four parts (SessionBuilder), and the list below shows
 *  the drills of the part being filled, each with Add. The address keeps it open (?build=<training>), so Back from a
 *  drill's page returns to it. Replaces the landing's tiles, "What kind of practice?" and the links under it: My drills,
 *  Club drills, Individual work, Goalkeeping and Change any practice are one menu away. */
export function LibraryHome() {
  const plan = useNextPlan()
  const [params, setParams] = useSearchParams()
  const next = plan.next
  const open = (id: string | null) => setParams(current => {
    const p = new URLSearchParams(current)
    if (id) p.set('build', id); else p.delete('build')
    p.delete('q')
    return p
  }, { replace: true })
  if (next && params.get('build') === next.training.id) return <OpenBuilder key={next.training.id} next={next} everySquad={plan.everySquad} onClose={() => open(null)} />
  return <div className="grid gap-9 pt-2">
    <BuildStart plan={plan} onOpen={() => next && open(next.training.id)} />
    <DrillList />
  </div>
}

/** The builder waits for the training's squad, whose size every drill is fitted to (as Plan session's are). */
function OpenBuilder({ next, everySquad, onClose }: { next: NextPlan; everySquad: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const size = useSquadSize(next.training.squad)
  if (size.isPending) return <LoadingSkeleton label={t('coachTraining:libLoadingDrills')} rows={3} className="pt-2" />
  return <BuilderBody next={next} players={squadPlayers(size.data)} everySquad={everySquad} onClose={onClose} />
}

function BuilderBody({ next, players, everySquad, onClose }: { next: NextPlan; players: number; everySquad: boolean; onClose: () => void }) {
  const b = useBuilder(next, players)
  const [, setQuery] = useQueryParam('q')
  return <div className="grid gap-9 pt-2">
    <BuilderPanel next={next} b={b} everySquad={everySquad} onClose={onClose} onPick={i => { b.pick(i); setQuery('') }} />
    <DrillList adding={next.fits ? b : undefined} />
  </div>
}

const BOOKMARKED = 'bookmarked'

/** Every drill, grouped Get ready → Technical → Skill → Game related (the club's own in their kind's group, and its set
 *  pieces last), with All / Bookmarked and the search across them all. While the builder fills a part: that part's
 *  kind only, each card with Add, Swap in or In session. A card opens the drill's page, as before. */
function DrillList({ adding }: { adding?: Builder }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { squad } = useLibrarySquad()
  const bookmarks = useBookmarks()
  const club = useClubDrills().data ?? []
  const [query, setQuery] = useQueryParam('q')
  const [show, setShow] = useQueryParam('show')
  const marked = show === BOOKMARKED
  const kind = adding ? SLOTS[adding.at].kind : null
  const bm = bookmarks.data ?? []
  const ofKind = (d: { kind: string }) => !kind || d.kind === kind
  const libMarked = (d: LibraryDrill) => bm.includes(d.id)
  const clubMarked = (d: ClubDrill) => bm.includes(clubBookmarkId(d.id))
  const libraryAll = LIBRARY.filter(ofKind), clubAll = club.filter(ofKind)
  const count = { all: libraryAll.length + clubAll.length, marked: libraryAll.filter(libMarked).length + clubAll.filter(clubMarked).length }
  const searching = !!query.trim()
  const lib = squad ? searchDrills(query, squad, d => ofKind(d) && (!marked || libMarked(d))) : []
  const clubShown = (searching ? searchClubDrills(query, club) : club).filter(d => ofKind(d) && (!marked || clubMarked(d)))
  const notes = (d: LibraryDrill) => [kindName(d.kind), searching && squad ? foundAs(d, query, squad) : ''].filter(Boolean).join(' · ')
  const libAction = adding && ((d: LibraryDrill) =>
    <DrillAdd b={adding} drillKey={`trak:${d.id}`} name={shownDrill(d).name} choice={() => libraryChoice(d, adding.players)} />)
  const clubAction = adding && ((d: ClubDrill) => <DrillAdd b={adding} drillKey={`club:${d.id}`} name={d.name} choice={() => clubChoice(d)} />)
  const groups = kind ? [] : [
    ...KIND_ORDER.map(k => ({ key: k, name: kindName(k), colour: PRACTICE_KIND_COLOURS[k] as string | undefined, lib: lib.filter(d => d.kind === k), club: clubShown.filter(d => d.kind === k) })),
    { key: 'setpieces', name: t(CLUB_KIND_WORD.setpieces), colour: undefined, lib: [], club: clubShown.filter(d => d.kind === 'setpieces') },
  ].filter(g => g.lib.length || g.club.length)
  const mine = bm.filter(id => libraryDrill(id)).length + club.filter(clubMarked).length
  // TRAK-929: one menu in place of the landing's tiles and links; each opens its page as before.
  const more = [
    { label: t('coachTraining:myDrillsCount', { count: mine }), onSelect: () => navigate(MY_DRILLS_PATH) },
    ...(club.length ? [{ label: t('coachTraining:clubDrills'), onSelect: () => navigate(CLUB_DRILLS_PATH) }] : []),
    { label: t('coachTraining:libIndividualWork'), onSelect: () => navigate(allDrillsPath('Individual')) },
    { label: t('coachTraining:libGoalkeeping'), onSelect: () => navigate(allDrillsPath('Goalkeeping')) },
    { label: t('coachTraining:libChangeAny'), onSelect: () => navigate(CHANGE_PRACTICE_PATH) },
  ]
  const empty = !lib.length && !clubShown.length

  return <section aria-labelledby="drills-heading" className="grid gap-4">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <h2 id="drills-heading" className="mr-auto flex items-baseline gap-2 text-[21px] font-semibold text-ink">
        {kind ? t('coachTraining:kindDrills', { kind: kindName(kind) }) : t('coachTraining:libAllDrills')}
        <span className="font-kit text-[23px] text-ink-3">{count.all}</span></h2>
      <div className="arc"><DropdownMenu label={t('coachTraining:myDrillsAndMore')} items={more} /></div>
      <div className="arc"><SegmentedControl label={t('coachTraining:libShow')} value={marked ? BOOKMARKED : 'all'} onValueChange={v => setShow(v === BOOKMARKED ? BOOKMARKED : '')}
        options={[{ value: 'all', label: `${t('coachTraining:filterAll')} ${count.all}` }, { value: BOOKMARKED, label: `${t('coachTraining:bookmarked')} ${count.marked}` }]} /></div>
      <div className="w-full tablet:w-[260px]"><FindBox value={query} onChange={setQuery} /></div>
    </div>
    {/* TRAK-884: the cards as an outline until the squad's drills are known. */}
    {!squad ? <LoadingSkeleton label={t('coachTraining:libLoadingDrills')} rows={3} />
      : empty ? <p className="rounded-2xl border border-line bg-surface p-5 text-[15px] text-ink-2 laptop:p-6">{searching ? t('coachTraining:noDrillsMatch') : t('coachTraining:noBookmarked')}</p>
      : kind ? <div className="grid gap-3">
        {clubShown.length > 0 && <ClubDrillCards drills={clubShown} action={clubAction} label={t('coachTraining:clubDrills')} />}
        {lib.length > 0 && <DrillCards drills={lib} players={squad.players} level={squad.level} notes={notes} action={libAction} label={t('coachTraining:kindDrills', { kind: kindName(kind) })} />}
      </div>
      : <div className="grid gap-7">
        {groups.map(g => <section key={g.key} aria-labelledby={`drills-${g.key}`} className="grid gap-3">
          <h3 id={`drills-${g.key}`} className="flex items-center gap-2 text-lg font-semibold text-ink">
            {g.colour && <span aria-hidden className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: g.colour }} />}{g.name}
            <span className="font-kit text-xl text-ink-3">{g.lib.length + g.club.length}</span></h3>
          {g.club.length > 0 && <ClubDrillCards drills={g.club} />}
          {g.lib.length > 0 && <DrillCards drills={g.lib} players={squad.players} level={squad.level} notes={notes} />}
        </section>)}
      </div>}
  </section>
}

/* ── My drills ──────────────────────────────────────────────────────────── */

/** The Library drills the coach bookmarked (TRAK-390), as picture cards grouped Get ready → Technical → Skill → Game
 *  related. A drill no longer in the Library is left out. */
export function MyDrills() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { squad } = useLibrarySquad()
  const bookmarks = useBookmarks()
  const mine = (bookmarks.data ?? []).flatMap(id => libraryDrill(id) ?? [])
  // TRAK-639: the club drills bookmarked, in the club's order, before the Library's.
  const clubMine = (useClubDrills().data ?? []).filter(d => bookmarks.data?.includes(clubBookmarkId(d.id)))
  return (
    <SubPage title={t('coachTraining:libMyDrills')}>
      {bookmarks.error ? <LoadError what={t('coachTraining:libYourDrillsWhat')} onRetry={() => void bookmarks.refetch()} retrying={bookmarks.isFetching} />
        : !squad || bookmarks.isPending ? <LoadingSkeleton label={t('coachTraining:libLoadingYour')} rows={2} />
        : !mine.length && !clubMine.length ? <div className="arc"><EmptyState icon={<Bookmark size={24} strokeWidth={1.5} />} title={t('coachTraining:libNothingMine')}
            description={t('coachTraining:libNothingMineHow')}
            action={<Button onClick={() => navigate(allDrillsPath())}>{t('coachTraining:libBrowseAll')}</Button>} /></div>
        : <div className="grid gap-7">
          {clubMine.length > 0 && <section aria-labelledby="mine-club">
            <GroupLabel id="mine-club">{t('coachTraining:clubDrills')}</GroupLabel>
            <ClubDrillCards drills={clubMine} />
          </section>}
          {KIND_ORDER.map(kind => {
            const drills = LIBRARY.filter(d => d.kind === kind && mine.includes(d))
            return drills.length ? <section key={kind} aria-labelledby={`mine-${kind}`}>
              <GroupLabel id={`mine-${kind}`}>{t(GROUP_NAME[kind])}</GroupLabel>
              <DrillCards drills={drills} players={squad.players} level={squad.level} />
            </section> : null
          })}
        </div>}
    </SubPage>
  )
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
      {club.error ? <LoadError what={t('coachTraining:clubDrills')} onRetry={() => void club.refetch()} retrying={club.isFetching} />
        : club.isPending ? <LoadingSkeleton label={t('coachTraining:libLoadingDrills')} rows={3} />
        : !all.length ? <Empty>{t('coachTraining:clubNoneYet')}</Empty>
        : !kept.length ? <Empty>{t('coachTraining:noDrillsMatch')}</Empty>
        : searching ? <ClubDrillCards drills={kept} label={t('coachTraining:clubDrillsFound')} />
        : <div className="grid gap-7">
          {CLUB_GROUPS.map(group => {
            const drills = kept.filter(d => d.group === group)
            return drills.length ? <section key={group} aria-labelledby={`club-${group}`}>
              <GroupLabel id={`club-${group}`}>{t(CLUB_GROUP_WORD[group])}</GroupLabel>
              <ClubDrillCards drills={drills} />
            </section> : null
          })}
        </div>}
    </SubPage>
  )
}

/** TRAK-640 (Club drills 4/7, parent TRAK-636): a club drill's own page, in a Library drill's layout, with the staff's
 *  picture in place of Trak's pitch (Kostas, 28 Nov). No Players today, Easier or Harder: the picture shows one set-up.
 *  The facts are the staff's (time, players, pitches, area), with their own name for the drill, and Used in lists the
 *  coach's trainings that used it. */
export function ClubDrillPage() {
  const { t } = useTranslation()
  const { clubId } = useParams()
  const club = useClubDrills()
  const drill = club.data?.find(d => d.id === clubId)
  if (club.isSuccess && !drill) return <Navigate to={CLUB_DRILLS_PATH} replace />
  if (club.error) return <SubPage title={t('coachTraining:clubDrills')}>
    <LoadError what={t('coachTraining:clubDrills')} onRetry={() => void club.refetch()} retrying={club.isFetching} /></SubPage>
  if (!drill) return <SubPage title={t('coachTraining:clubDrills')}><LoadingSkeleton label={t('coachTraining:libLoadingDrill')} rows={2} /></SubPage>
  return <SubPage title={drill.name} intro={<span className="flex flex-wrap gap-1.5">
      <span className={CHIP}>{t(CLUB_KIND_WORD[drill.kind])}</span>
      <span className={CHIP}>{t(CLUB_GROUP_WORD[drill.group])}</span>
      <span className={CHIP}>{t('coachTraining:clubChip')}</span>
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
        <ChipGroup label={t('coachTraining:clubPictures')} multiple={false} value={[shown]}
          options={drill.pictures.map((p, i) => ({ value: p, label: t('coachTraining:clubPicture', { n: i + 1 }) }))}
          onValueChange={next => next[0] && setShown(next[0])} />
      </div>}
      <dl className="grid overflow-hidden rounded-xl border border-line tablet:grid-cols-4">
        {facts.map(f => <div key={f.key}
          className="flex justify-between gap-3 border-b border-line px-3 py-2.5 last:border-b-0 tablet:grid tablet:content-start tablet:gap-1 tablet:border-b-0 tablet:border-r tablet:last:border-r-0">
          <dt className="flex-none text-xs text-ink-3">{f.name}</dt>
          <dd className="text-right text-sm font-medium text-ink [overflow-wrap:anywhere] tablet:text-left">{f.value || '—'}</dd>
        </div>)}
      </dl>
      {drill.theirName && <p className="text-[13px] text-ink-3">{t('coachTraining:clubTheirName', { name: drill.theirName })}</p>}
    </div>
    <div className="grid gap-5 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
      <AboutDrill drill={about} />
      <section aria-labelledby="club-used-in" className="grid gap-1.5">
        <h2 id="club-used-in" className={HEADING}>{t('coachTraining:clubUsedInHeading')}</h2>
        {!uses.isSuccess ? null : usedIn.length
          ? <ul className="grid gap-1 text-[15px]">{usedIn.map(u => <li key={u.id}>
            <Link to={viewPath(u.id)} className="font-medium text-brand underline-offset-4 hover:underline">{gameWhen(u).day}</Link>
            <span className="text-ink-3"> · {u.title}</span>
          </li>)}</ul>
          : <p className="text-[15px] text-ink-3">{t('coachTraining:clubNotUsed')}</p>}
      </section>
      <div className="grid gap-2.5">
        <AddClubToTraining drill={drill} />
        <PageBookmark drill={{ id: clubBookmarkId(drill.id), name: drill.name }} />
      </div>
    </div>
  </div>
}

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
      {!squad ? <LoadingSkeleton label={t('coachTraining:libLoadingDrills')} rows={3} />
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
      {!squad ? <LoadingSkeleton label={t('coachTraining:libLoadingDrills')} rows={3} />
        : !found.length ? <Empty>{t('coachTraining:noDrillsMatch')}</Empty>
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

const STEPPER_BUTTON = 'inline-flex h-10 w-10 items-center justify-center rounded-full border border-line-strong bg-surface text-ink hover:bg-raised disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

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
    {!squad ? <LoadingSkeleton label={t('coachTraining:libLoadingDrill')} rows={2} />
      : <DrillBody key={drill.id} drill={drill} start={squad} squadName={name} />}
  </SubPage>
}

/** TRAK-457: the drill's other names ("Also called") aren't shown; search still finds the drill by them. */
function DrillHead({ drill }: { drill: LibraryDrill }) {
  const { t } = useTranslation()
  return <span className="grid gap-2">
    <span className="flex flex-wrap gap-1.5">
      <span className={CHIP}>{kindName(drill.kind)}</span>
      {drill.kind !== 'warmup' && <span className={CHIP}>{typeName(drill.type)}</span>}
      {drill.focus !== 'team' && <span className={CHIP}>{drill.focus === 'individual' ? t('coachTraining:libFocusIndividual') : t('coachTraining:libFocusGoalkeeping')}</span>}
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
        <span className="text-sm text-ink-2">{t('coachTraining:libPlayersToday')}</span>
        <button type="button" className={STEPPER_BUTTON} aria-label={t('coachTraining:libOneFewer')} disabled={players <= PLAYERS_TODAY.min} onClick={() => count(-1)}><Minus aria-hidden size={18} /></button>
        <span className="min-w-[30px] text-center text-[22px] font-medium tabular-nums text-ink" aria-live="polite">{players}</span>
        <button type="button" className={STEPPER_BUTTON} aria-label={t('coachTraining:libOneMore')} disabled={players >= PLAYERS_TODAY.max} onClick={() => count(1)}><Plus aria-hidden size={18} /></button>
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

/* ── Change any practice ────────────────────────────────────────────────── */

/** TRAK-394 (from the 8 Nov mockup): Steve's five things, each with his example. Pick a set-up and the picture and
 *  what changes follow it; Conditions shows his three rules. The thing and the set-up live in the address, so Back
 *  returns to them. The answers are Trak's own; Steve checks them after the pilot (Kostas, 9 Nov). */
export function ChangePractice() {
  const { t, language } = useLanguage()
  const [params, setParams] = useSearchParams()
  const shown = shownCharacteristic(characteristic(params.get('part')) ?? CHARACTERISTICS[0], language)
  const examples = shown.examples ?? []
  const asked = Number(params.get('eg') ?? 0)
  const eg = Number.isInteger(asked) && examples[asked] ? asked : 0
  const go = (part: string, example: number) => setParams(() => {
    const p = new URLSearchParams()
    if (part !== CHARACTERISTICS[0].key) p.set('part', part)
    if (example) p.set('eg', String(example))
    return p
  }, { replace: true })

  return (
    <SubPage title={t('coachTraining:libChangeAny')}>
      <div className="arc mb-4">
        <ChipGroup label={t('coachTraining:libFiveThings')} multiple={false} value={[shown.key]}
          options={CHARACTERISTICS.map(c => ({ value: c.key, label: shownCharacteristic(c, language).name }))}
          onValueChange={next => { if (next[0]) go(next[0], 0) }} />
      </div>
      <section aria-labelledby="practice-question" className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <h2 id="practice-question" className="max-w-[60ch] text-xl font-medium leading-snug text-ink">{shown.question}</h2>
        {shown.rules
          ? <ul className="grid gap-3 tablet:grid-cols-3" aria-label={t('coachTraining:libThreeRules')}>
            {shown.rules.map(rule => <li key={rule.title} className="grid content-start gap-1 rounded-xl bg-raised px-3.5 py-3">
              <span className="text-[17px] font-medium leading-tight text-ink">{rule.title}</span>
              <span className="text-[15px] text-ink-2">{rule.text}</span>
            </li>)}
          </ul>
          : <div className="grid items-start gap-4 tablet:grid-cols-2">
            <PitchPicture shapes={practiceLayout(shown.key, eg, language)} label={t('coachTraining:libExample', { name: shown.name, label: examples[eg].label })} />
            <div className="grid content-start gap-3">
              <div className="arc">
                <ChipGroup label={t('coachTraining:libSelectExample')} multiple={false} value={[String(eg)]}
                  options={examples.map((x, i) => ({ value: String(i), label: x.label }))}
                  onValueChange={next => { if (next[0]) go(shown.key, Number(next[0])) }} />
              </div>
              <p className="text-[17px] leading-snug text-ink" aria-live="polite">{examples[eg].answer}</p>
              <PitchKey legend={practiceKey(shown.key, eg, language)} />
            </div>
          </div>}
      </section>
    </SubPage>
  )
}
