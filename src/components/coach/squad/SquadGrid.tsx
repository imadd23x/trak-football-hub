import { useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { FaceDrawing } from '@/components/trak/PlayerFace'
import type { PositionGroup, SquadPlayer } from '@/components/arc/blocks/team-directory/squad-directory'
import { FOCUS, PILL, SectionHeading } from '@/components/coach/pitch-ready'
import { ORDER, type ClusterKey } from '@/lib/squad/by-position'
import { useTranslation } from '@/lib/i18n'
import { CLUSTER } from './SquadByPosition'
import { Bone, BONE_CARD, Outline } from '@/components/coach/Outline'

const GROUPS = [['GK', 'coachSquad:groupGK'], ['DEF', 'coachSquad:groupDEF'], ['MID', 'coachSquad:groupMID'], ['ATT', 'coachSquad:groupATT']] as const
type Sort = 'number' | 'name'
const SORT_WORD = { number: 'coachSquad:sortNumber', name: 'coachSquad:sortName' } as const

const byName = (a: SquadPlayer, b: SquadPlayer) => a.name.localeCompare(b.name)
// Players with no number follow, by name (Infinity - Infinity is NaN, which falls through to the name).
const byShirt = (a: SquadPlayer, b: SquadPlayer) => (a.shirt ?? Infinity) - (b.shirt ?? Infinity) || byName(a, b)
const SORTS: Record<Sort, (a: SquadPlayer, b: SquadPlayer) => number> = { number: byShirt, name: byName }
const clusterOf = (p: SquadPlayer): ClusterKey => (p.waiting ? 'WAITING' : p.group ?? 'NONE')

/**
 * TRAK-716 (Imad, 3 Dec), behind the academy's squad_grid switch: Squad's players as picture tiles, from the round 2
 * mockup's "Facebook grid". A tile is the player's picture (or, without one, their drawn face on a plain ground), name
 * and shirt number. Nothing else: no band, no state tag, no button. Tapping it opens the player's page.
 * TRAK-722 (Imad, 4 Dec: "a bunch of squares mashed together"): the tiles sit in position sections, GK to ATT, then no
 * position yet, then waiting for consent, each under the season plan's barred heading with its count. The heading says
 * the position, so the tile doesn't; the sort orders players inside each section.
 */
export function SquadGrid({ players, title, pictures, onOpen }: {
  players: SquadPlayer[]
  title: string
  /** The coach's pictures, by squad player id (player_pictures). */
  pictures: ReadonlyMap<string, string>
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation()
  const [group, setGroup] = useState<'ALL' | PositionGroup>('ALL')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('number')
  const q = query.trim().toLowerCase()
  const shown = players
    .filter(p => (group === 'ALL' || p.group === group) && (!q || `${p.name} ${p.shirt ?? ''}`.toLowerCase().includes(q)))
    .sort(SORTS[sort])
  const sections = ORDER.map(key => ({ key, line: shown.filter(p => clusterOf(p) === key) })).filter(section => section.line.length > 0)

  return <section aria-label={title} className="grid grid-cols-1 gap-4 pt-2">
    {/* On a phone the page's squad badge already says the squad and its count: nothing said twice. */}
    <h2 className="hidden items-center gap-2.5 text-2xl font-black tracking-tight text-ink laptop:flex">
      {title} <span className="rounded-full bg-raised px-2.5 py-0.5 text-sm font-semibold tabular-nums text-ink-2">{players.length}</span>
    </h2>

    <div className="flex items-center gap-3">
      <label className={`flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border-2 border-line bg-surface px-4 text-ink-2 focus-within:border-ink`}>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t('coachSquad:searchPlayers')}
          placeholder={t('coachSquad:searchPlaceholder')} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3" />
      </label>
      {/* TRAK-846: Safari drew its own small menu (27 px, up/down arrows) and ignored min-h-11; with appearance-none and
          our own arrow it is the same 44 px pill with one arrow as in Chrome, like FamilySelect (TRAK-181). */}
      <span className="relative shrink-0">
        <select aria-label={t('coachSquad:sortPlayers')} value={sort} onChange={event => setSort(event.target.value as Sort)}
          className={`min-h-11 appearance-none rounded-full border-2 border-line bg-surface pl-3.5 pr-9 text-sm font-semibold text-ink ${FOCUS}`}>
          {(Object.keys(SORT_WORD) as Sort[]).map(key => <option key={key} value={key}>{t(SORT_WORD[key])}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink" />
      </span>
    </div>

    <div role="group" aria-label={t('coachSquad:filterByPosition')} className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={group === 'ALL'} className={PILL(group === 'ALL')} onClick={() => setGroup('ALL')}>{t('coachSquad:filterAll')}</button>
      {GROUPS.map(([key, word]) => <button key={key} type="button" aria-pressed={group === key} className={PILL(group === key)} onClick={() => setGroup(key)}>
        {t(word)}
      </button>)}
    </div>

    {sections.length === 0 ? <p className="py-6 text-base font-semibold text-ink-2">{q ? t('coachSquad:noOneMatchesQuery', { query: query.trim() }) : t('coachSquad:noOneMatches')}</p>
      : <div className="grid gap-7 pt-2 sm:gap-8">{sections.map(({ key, line }) => {
        const id = `squad-grid-${key}`
        return <section key={key} aria-labelledby={id} className="grid gap-3.5">
          <SectionHeading id={id} bar={CLUSTER[key].bar}>{t(CLUSTER[key].word)} <span className="text-ink-3">· {line.length}</span></SectionHeading>
          <ul className="m-0 grid list-none grid-cols-3 gap-2.5 p-0 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] sm:gap-4">
            {line.map(p => {
              const picture = pictures.get(p.id)
              return <li key={p.id} className="min-w-0">
                <button type="button" onClick={() => onOpen(p.id)}
                  aria-label={p.shirt != null ? t('coachSquad:playerTile', { name: p.name, shirt: p.shirt }) : t('coachSquad:playerTileNoShirt', { name: p.name })}
                  className={`flex size-full flex-col overflow-hidden rounded-2xl border-2 border-line bg-surface text-left shadow-sm transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-ink motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${FOCUS} ${key === 'WAITING' ? 'opacity-60' : ''}`}>
                  {/* w-full: Safari 18 doesn't stretch it across the tile, and its contents don't give it a width (TRAK-809). */}
                  <span className="relative block aspect-[1/0.86] w-full overflow-hidden bg-raised">
                    {picture ? <img src={picture} alt="" loading="lazy" decoding="async" data-picture="" className="absolute inset-0 size-full object-cover" />
                      : <span className="absolute left-1/2 top-1/2 block aspect-square h-[68%] -translate-x-1/2 -translate-y-1/2"><FaceDrawing name={p.name} playerId={p.id} /></span>}
                    {p.shirt != null && <span aria-hidden="true" className="absolute left-1.5 top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-surface/90 px-1.5 text-xs sm:left-2.5 sm:top-2.5 sm:h-7 sm:min-w-7 sm:px-2 sm:text-sm font-bold tabular-nums text-ink">
                      {p.shirt}
                    </span>}
                  </span>
                  <span className="block break-words px-2.5 py-2 text-sm font-semibold leading-tight text-ink sm:px-3.5 sm:py-3 sm:text-base">{p.name}</span>
                </button>
              </li>
            })}
          </ul>
        </section>
      })}</div>}
  </section>
}

/** TRAK-884: the squad's outline while it loads: the squad average, the search, the position chips, then four groups of
 *  picture cards (a squad of 15) on SquadGrid's own grid. */
export function SquadOutline({ label }: { label: string }) {
  return <Outline label={label} className="grid gap-4 pt-4">
    <div className={`${BONE_CARD} grid gap-4`}>
      <div className="flex items-center justify-between gap-3"><Bone className="h-7 w-36" /><Bone className="h-5 w-40" /></div>
      <div className="grid gap-4 laptop:grid-cols-2 laptop:gap-x-10">
        {[0, 1, 2, 3].map(i => <div key={i} className="grid gap-2">
          <div className="flex justify-between"><Bone className="h-5 w-24" /><Bone className="h-5 w-14" /></div>
          <Bone className="h-1.5 w-full rounded-full" />
        </div>)}
      </div>
      <Bone className="h-11 w-52 rounded-full" />
    </div>
    <Bone className="hidden h-8 w-48 laptop:block" />
    <div className="flex items-center gap-3"><Bone className="h-11 min-w-0 flex-1 rounded-full" /><Bone className="h-11 w-28 rounded-full" /></div>
    <div className="flex flex-wrap gap-2">{['w-12', 'w-28', 'w-24', 'w-28', 'w-24'].map((w, i) => <Bone key={i} className={`h-9 rounded-full ${w}`} />)}</div>
    <div className="grid gap-7 pt-2 sm:gap-8">
      {[2, 5, 5, 3].map((count, g) => <div key={g} className="grid gap-3.5">
        <Bone className="h-6 w-36" />
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] sm:gap-4">
          {Array.from({ length: count }, (_, i) => <div key={i} className="overflow-hidden rounded-2xl border-2 border-line bg-surface">
            <Bone className="aspect-[1/0.86] w-full rounded-none" />
            <div className="px-2.5 py-2 sm:px-3.5 sm:py-3"><Bone className="h-[18px] w-3/4 sm:h-5" /></div>
          </div>)}
        </div>
      </div>)}
    </div>
  </Outline>
}
