import { useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { FaceDrawing } from '@/components/trak/PlayerFace'
import type { PositionGroup, SquadPlayer } from '@/components/arc/blocks/team-directory/squad-directory'
import { teamSheet } from '@/lib/squad/by-position'
import { Avatar } from '@/components/arc/avatar/avatar'
import { useTranslation } from '@/lib/i18n'
import { CLUSTER } from './SquadByPosition'
import { Bone, BoneText, BONE_CARD, Outline } from '@/components/trak/Outline'
import { FOCUS } from '@/components/coach/pitch-ready'
import { Chip, RowButton } from '@/components/trak/standard'

const GROUPS = [['GK', 'coachSquad:groupGK'], ['DEF', 'coachSquad:groupDEF'], ['MID', 'coachSquad:groupMID'], ['ATT', 'coachSquad:groupATT']] as const
type Sort = 'number' | 'name'
const SORT_WORD = { number: 'coachSquad:sortNumber', name: 'coachSquad:sortName' } as const

/**
 * TRAK-716 (Imad, 3 Dec), behind the academy's squad_grid switch: Squad's players, with search, the position filter and
 * the sort. TRAK-927 (Imad, 19 Dec: "exactly how real football team sheets show up on paper"): a team sheet. Four white
 * cards side by side from a laptop up, Goalkeepers to Attackers, each headed with its line and count; then no position
 * yet and waiting for consent. A row is the face, the full name (with every squad in view, its squad after it), the
 * player's role or position, and the kit number. Nothing else: no band, no badge. A tap on the row opens the player.
 * On a phone the cards stack, in the same order.
 */
export function SquadGrid({ players, title, pictures, detail, squadOf, onOpen }: {
  players: SquadPlayer[]
  title: string
  /** The coach's pictures, by squad player id (player_pictures). */
  pictures: ReadonlyMap<string, string>
  /** Under the name: the player's first role, or their position (the default). */
  detail?: (id: string) => string
  /** With every squad in view: each player's squad, for the tag after the name and to order by squad first. */
  squadOf?: (id: string) => string | null
  onOpen: (id: string) => void
}) {
  const { t } = useTranslation()
  const [group, setGroup] = useState<'ALL' | PositionGroup>('ALL')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('number')
  const q = query.trim().toLowerCase()
  const shown = players.filter(p => (group === 'ALL' || p.group === group) && (!q || `${p.name} ${p.shirt ?? ''}`.toLowerCase().includes(q)))
  const lanes = teamSheet(shown, sort, squadOf && (p => squadOf(p.id) ?? ''))

  return <section aria-label={title} className="grid grid-cols-1 gap-4 pt-2">
    {/* From a laptop up: search, the position filter and the sort on one row. */}
    <div className="flex flex-wrap items-center gap-3 laptop:flex-nowrap">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border-2 border-line bg-surface px-4 text-ink-2 focus-within:border-ink laptop:max-w-[300px]">
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t('coachSquad:searchPlayers')}
          placeholder={t('coachSquad:searchPlaceholder')} className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3" />
      </label>
      <div role="group" aria-label={t('coachSquad:filterByPosition')} className="order-last flex w-full flex-wrap gap-2 laptop:order-none laptop:w-auto laptop:flex-1">
        <Chip on={group === 'ALL'} onClick={() => setGroup('ALL')}>{t('coachSquad:filterAll')}</Chip>
        {GROUPS.map(([key, word]) => <Chip key={key} on={group === key} onClick={() => setGroup(key)}>
          {t(word)}
        </Chip>)}
      </div>
      {/* TRAK-846: Safari drew its own small menu (27 px, up/down arrows) and ignored min-h-11; with appearance-none and
          our own arrow it is the same 44 px pill with one arrow as in Chrome, like FamilySelect (TRAK-181). */}
      <span className="relative shrink-0">
        <select aria-label={t('coachSquad:sortPlayers')} value={sort} onChange={event => setSort(event.target.value as Sort)}
          className={`min-h-11 appearance-none rounded-full border-2 border-line bg-surface pl-3.5 pr-9 text-caption font-semibold text-ink ${FOCUS}`}>
          {(Object.keys(SORT_WORD) as Sort[]).map(key => <option key={key} value={key}>{t(SORT_WORD[key])}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink" />
      </span>
    </div>

    {lanes.length === 0 ? <p className="py-6 text-body font-semibold text-ink-2">{q ? t('coachSquad:noOneMatchesQuery', { query: query.trim() }) : t('coachSquad:noOneMatches')}</p>
      : <div className="grid grid-cols-1 items-start gap-3.5 laptop:grid-cols-4">{lanes.map(({ key, players: line }) => {
        const id = `squad-grid-${key}`
        return <section key={key} aria-labelledby={id} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
          <h2 id={id} className="flex items-baseline gap-1.5 border-b border-line-soft px-4 py-3.5 text-body font-semibold text-ink">
            {t(CLUSTER[key].word)} <span className="font-kit kit-row text-ink-3">{line.length}</span>
          </h2>
          <ul className="m-0 grid list-none divide-y divide-line-soft p-0">
            {line.map(p => {
              const squad = squadOf?.(p.id), under = detail ? detail(p.id) : p.position
              return <li key={p.id} className="min-w-0">
                <RowButton onClick={() => onOpen(p.id)}
                  label={p.shirt != null ? t('coachSquad:playerTile', { name: p.name, shirt: p.shirt }) : t('coachSquad:playerTileNoShirt', { name: p.name })}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-raised motion-reduce:transition-none ${key === 'WAITING' ? 'opacity-60' : ''}`}>
                  <Avatar name={p.name} src={pictures.get(p.id)} size="md" aria-hidden="true" fallback={<FaceDrawing name={p.name} playerId={p.id} />} />
                  <span className="grid min-w-0 flex-1 justify-items-start leading-tight">
                    <b className="max-w-full truncate text-caption font-semibold text-ink">{p.name}</b>
                    {squad && <span className="mt-0.5 rounded bg-raised px-1.5 text-note font-semibold text-ink-2">{squad}</span>}
                    {under && <span className="mt-0.5 max-w-full truncate text-note text-ink-3">{under}</span>}
                  </span>
                  {p.shirt != null && <b aria-hidden="true" className="font-kit shrink-0 kit-row text-ink">{p.shirt}</b>}
                </RowButton>
              </li>
            })}
          </ul>
        </section>
      })}</div>}
  </section>
}

/** TRAK-884: the squad's outline while it loads: the squad average, the search, the position chips and the sort, then
 *  the team sheet's four cards of rows (a squad of 15), on SquadGrid's own grid (TRAK-927). */
export function SquadOutline({ label }: { label: string }) {
  return <Outline label={label} className="grid gap-4 pt-4">
    <div className={`${BONE_CARD} grid gap-4`}>
      <div className="flex items-center justify-between gap-3"><BoneText className="w-32 text-heading" /><BoneText className="w-36 text-caption" /></div>
      <div className="grid gap-4 laptop:grid-cols-2 laptop:gap-x-10">
        {[0, 1, 2, 3].map(i => <div key={i} className="grid gap-1">
          <div className="flex justify-between"><BoneText className="w-16 text-caption" /><BoneText className="w-10 text-caption" /></div>
          <Bone className="h-1.5 w-full rounded-full" />
        </div>)}
      </div>
      <Bone className="h-11 w-52 rounded-full" />
    </div>
    <div className="flex flex-wrap items-center gap-3 laptop:flex-nowrap">
      <Bone className="h-11 min-w-0 flex-1 rounded-full laptop:max-w-[300px]" />
      <div className="order-last flex w-full flex-wrap gap-2 laptop:order-none laptop:w-auto laptop:flex-1">{['w-12', 'w-28', 'w-24', 'w-[104px]', 'w-[92px]'].map(wide => <Bone key={wide} className={`h-10 rounded-full ${wide}`} />)}</div>
      <Bone className="h-11 w-28 rounded-full" />
    </div>
    <div className="grid grid-cols-1 items-start gap-3.5 laptop:grid-cols-4">
      {[2, 5, 5, 3].map((count, lane) => <div key={lane} className="overflow-hidden rounded-2xl border border-line bg-surface">
        {/* As tall as the count in it, in kit lettering. */}
        <div className="flex h-[62px] items-center border-b border-line-soft px-4 laptop:h-[68px]"><BoneText className="w-28 text-body" /></div>
        <div className="divide-y divide-line-soft">{Array.from({ length: count }, (_, i) => <div key={i} className="flex items-center gap-3 px-4 py-2.5">
          <Bone className="size-9 flex-none rounded-full" />
          <span className="grid min-w-0 flex-1"><BoneText className={i % 2 ? 'w-20 text-caption' : 'w-28 text-caption'} /><BoneText className="mt-0.5 w-16 text-note leading-tight" /></span>
          <Bone className="h-6 w-4 flex-none" />
        </div>)}</div>
      </div>)}
    </div>
  </Outline>
}
