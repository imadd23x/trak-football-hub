import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Plus } from 'lucide-react'
import { AvatarGroup } from '@/components/arc/avatar-group/avatar-group'
import { Button } from '@/components/arc/button/button'
import { Avatar } from '@/components/arc/avatar/avatar'
import { FaceDrawing } from '@/components/trak/PlayerFace'
import { usePlayerPictures } from '@/components/coach/squad/usePlayerPictures'
import type { PlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { lastName } from '@/lib/games/evaluation'
import { latestProgress, progressLabel, type Progress } from '@/lib/objective-progress'
import { lineGroupWord, lineWord } from '@/lib/position-words'
import { ROLE_WORD, shown } from '@/lib/squad/trait-words'
import { shownObjective } from '@/lib/objective-words'
import type { Position } from '@/lib/positions'
import { useTranslation } from '@/lib/i18n'
import type { Tables } from '@/integrations/supabase/types'
import { useObjectiveProgress } from './useObjectiveProgress'
import { LineSheet, UnplacedPlayers } from './PositionsPitch'

/* TRAK-925 (Coach reimagined 4/6, mockup #season-plan-u18): "Player positions and objectives", in place of the plan's
   Positions and Player objectives. The dark pitch with one stack per line: its name, its count and its faces. A tap on
   a stack fans it out into player chips (face, name, role) and picks the first; the picked player's white card sits
   beside them: name and role, each objective with its progress, the pencil to the objectives editor, and Open player.
   A tap on the pitch outside them, or Escape, folds it back. From a laptop the pitch lies on its side, attacking right;
   on a phone it stands up, goalkeepers at the bottom, the picked line stays lit, its chips scroll sideways under the
   pitch and the card sits under them. The section's pencil opens the line editing (TRAK-881's pop-up). Players with
   no position yet wait under the pitch, as before. Faces are FaceDrawing (TRAK-349). */

type Player = Tables<'squad_players'>
type Line = { value: Position; short: string; players: Player[] }

/** Each line's place along the pitch, in % from the goalkeeper's end (the mockup's). */
const ALONG: Record<Position, number> = { Goalkeeper: 11, Defender: 33, Midfielder: 67, Attacker: 88 }
const FACES = { '--face-size': '36px', '--face-ring': 'rgb(var(--t-pitch))' } as CSSProperties
const DOT: Record<Progress | 'unrated', string> = {
  not_yet: 'bg-danger', some_progress: 'bg-attention', on_track: 'bg-success', met: 'bg-success', unrated: 'bg-ink-3',
}
const MARK = 'pointer-events-none absolute border-surface/20'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface'

export function PositionsObjectives({ coachId, lines, unplaced, rolesOf, objectivesOf, initialPlayer, onEditObjectives, onMore }: {
  coachId: string
  lines: Line[]
  unplaced: Player[]
  rolesOf: (id: string) => PlayerRoles
  objectivesOf: (id: string) => { id: string; title: string }[]
  /** A player to show picked (the address's ?player=, from Home's dropdown). */
  initialPlayer: string | null
  onEditObjectives: (id: string) => void
  /** The full panel for one player: position, Can also play, roles. */
  onMore: (id: string) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const lineOf = (id: string | null) => lines.find(l => l.players.some(p => p.id === id))?.value ?? null
  const [line, setLine] = useState<Position | null>(() => lineOf(initialPlayer))
  const [picked, setPicked] = useState<string | null>(() => (lineOf(initialPlayer) ? initialPlayer : null))
  const [editing, setEditing] = useState<Position | null>(null)
  const section = useRef<HTMLElement>(null)
  const pencil = useRef<HTMLButtonElement | null>(null)
  const progress = useObjectiveProgress(coachId)
  const latest = latestProgress(progress.data ?? [])
  const pictures = usePlayerPictures([...unplaced, ...lines.flatMap(l => l.players)].map(p => p.id))
  const open = lines.find(l => l.value === line)
  const player = open?.players.find(p => p.id === picked)
  const roleOf = (p: Player) => { const role = rolesOf(p.id).roles[0]; return role ? shown(ROLE_WORD, role) : lineWord(p.position ?? '') }

  const focusOn = (selector: string) => requestAnimationFrame(() => section.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }))
  // Home's dropdown lands here with a player: bring the section into view, focus on their chip.
  useEffect(() => {
    if (!picked) return
    section.current?.scrollIntoView({ block: 'center' })
    focusOn(`[data-chip="${picked}"]`)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pickLine = (value: Position) => {
    const first = lines.find(l => l.value === value)?.players[0]?.id ?? null
    setLine(value); setPicked(first)
    if (first) focusOn(`[data-chip="${first}"]`)
  }
  const fold = () => { if (!line) return; const was = line; setLine(null); setPicked(null); focusOn(`[data-stack="${was}"]`) }
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && line && !editing) { event.stopPropagation(); fold() } }
  const onPitch = (event: MouseEvent) => { if (!(event.target as HTMLElement).closest('button, [data-card]')) fold() }

  const right = (ALONG[line ?? 'Goalkeeper'] ?? 0) < 50
  const at = { '--x': `${ALONG[line ?? 'Goalkeeper']}%` } as CSSProperties

  return <section ref={section} aria-labelledby="plan-positions" className="grid gap-3" onKeyDown={onKey}>
    <div className="flex items-center justify-between gap-3">
      <h2 id="plan-positions" className="text-heading font-medium text-ink">{t('seasonPlan:positionsAndObjectives')}</h2>
      <button ref={pencil} type="button" aria-haspopup="dialog" aria-label={t('seasonPlan:editPositions')} onClick={() => setEditing(line ?? 'Goalkeeper')}
        className="grid size-[42px] place-items-center rounded-full border border-line bg-surface text-ink-2 transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Pencil size={18} aria-hidden="true" />
      </button>
    </div>

    <div className="relative grid gap-3 laptop:block">
      <div role="group" aria-label={t('seasonPlan:positions')} onClick={onPitch} style={FACES}
        className="relative aspect-[68/92] w-full overflow-hidden rounded-2xl bg-pitch laptop:aspect-[105/42] laptop:min-h-[400px]">
        {/* The pitch's lines, drawn so the centre circle stays round however wide the pitch is. */}
        <i className={`${MARK} inset-3 rounded-md border-[1.5px]`} />
        <i className={`${MARK} inset-x-3 top-1/2 border-t-[1.5px] laptop:inset-x-auto laptop:inset-y-3 laptop:left-1/2 laptop:border-l-[1.5px] laptop:border-t-0`} />
        <i className={`${MARK} left-1/2 top-1/2 aspect-square w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] laptop:h-[26%] laptop:w-auto`} />
        <i className={`${MARK} inset-x-[28%] bottom-3 h-[9%] border-[1.5px] border-b-0 laptop:inset-x-auto laptop:inset-y-[28%] laptop:left-3 laptop:h-auto laptop:w-[8%] laptop:border-b-[1.5px] laptop:border-l-0`} />
        <i className={`${MARK} inset-x-[28%] top-3 h-[9%] border-[1.5px] border-t-0 laptop:inset-x-auto laptop:inset-y-[28%] laptop:right-3 laptop:top-[28%] laptop:h-auto laptop:w-[8%] laptop:border-r-0 laptop:border-t-[1.5px]`} />

        {lines.map(l => {
          const word = lineGroupWord(l.short), lit = line === l.value
          return <button key={l.value} type="button" data-stack={l.value} aria-expanded={lit} aria-label={`${word} (${l.players.length})`}
            onClick={() => (lit ? fold() : pickLine(l.value))} style={{ '--x': `${ALONG[l.value]}%` } as CSSProperties}
            className={`absolute left-1/2 top-[calc(100%-var(--x))] grid -translate-x-1/2 -translate-y-1/2 justify-items-start gap-2 whitespace-nowrap rounded-[14px] border px-4 py-3 text-surface transition-colors laptop:left-[var(--x)] laptop:top-1/2 ${FOCUS} ${
              lit ? `border-surface bg-surface/20 ${l.players.length ? 'laptop:hidden' : ''}` : `border-surface/15 bg-surface/[.07] hover:bg-surface/[.13] ${line ? 'opacity-60 laptop:opacity-100' : ''}`}`}>
            <span aria-hidden="true" className="text-caption font-semibold">{word} <b className="ml-1 font-kit kit-row font-normal">{l.players.length}</b></span>
            {l.players.length
              ? <AvatarGroup size="fit" max={6} label={word} members={l.players.map(p => ({ name: p.player_name, src: pictures.get(p.id), fallback: <FaceDrawing name={p.player_name} playerId={p.id} /> }))} />
              : <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border-2 border-dashed border-surface/60"><Plus size={16} /></span>}
          </button>
        })}
      </div>

      {/* The open line's players: sideways under the pitch on a phone; fanned out where its stack was from a laptop. */}
      {open && open.players.length > 0 && <div role="group" data-chips aria-label={lineGroupWord(open.short)} style={at}
        className="-mx-1 flex gap-2 overflow-x-auto p-1 laptop:absolute laptop:left-[var(--x)] laptop:top-1/2 laptop:mx-0 laptop:grid laptop:max-h-[calc(100%-24px)] laptop:w-[190px] laptop:-translate-x-1/2 laptop:-translate-y-1/2 laptop:gap-2.5 laptop:overflow-y-auto laptop:overflow-x-visible">
        {open.players.map(p => {
          const on = p.id === picked
          return <button key={p.id} type="button" data-chip={p.id} aria-pressed={on} aria-label={p.player_name} onClick={() => setPicked(p.id)}
            className={`flex flex-none items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary laptop:focus-visible:ring-surface ${
              on ? 'bg-brand text-on-brand laptop:bg-surface laptop:text-ink' : 'border border-line bg-surface text-ink hover:bg-raised laptop:border-0 laptop:bg-surface/10 laptop:text-surface laptop:hover:bg-surface/20'}`}>
            <Avatar name={p.player_name} src={pictures.get(p.id)} fallback={<FaceDrawing name={p.player_name} playerId={p.id} />} size="sm" aria-hidden="true" />
            <span className="grid min-w-0 leading-tight">
              <b className="truncate text-caption font-semibold">{lastName(p.player_name)}</b>
              <span className="whitespace-nowrap text-note opacity-75">{roleOf(p)}</span>
            </span>
          </button>
        })}
      </div>}

      {player && <div data-card aria-label={player.player_name} role="region" style={at}
        className={`grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:absolute laptop:top-1/2 laptop:w-[300px] laptop:-translate-y-1/2 laptop:border-0 laptop:shadow-[0_12px_32px_rgb(0_0_0/.22)] ${
          right ? 'laptop:left-[calc(var(--x)+112px)]' : 'laptop:right-[calc(100%-var(--x)+112px)]'}`}>
        <div className="flex items-center gap-3 border-b border-line pb-3">
          <Avatar name={player.player_name} src={pictures.get(player.id)} fallback={<FaceDrawing name={player.player_name} playerId={player.id} />} size="md" aria-hidden="true" />
          <span className="grid min-w-0 flex-1">
            <b className="truncate text-body font-semibold text-ink">{player.player_name}</b>
            <span className="truncate text-caption text-ink-3">{roleOf(player)}</span>
          </span>
          <button type="button" aria-haspopup="dialog" aria-label={t('seasonPlan:editPlayersObjectives', { name: player.player_name })} onClick={() => onEditObjectives(player.id)}
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <Pencil size={17} aria-hidden="true" />
          </button>
        </div>
        {objectivesOf(player.id).length
          ? <ul className="grid gap-3">{objectivesOf(player.id).map(o => {
            const status = latest.get(o.id)?.now ?? 'unrated'
            return <li key={o.id} className="grid gap-1">
              <span className="font-medium text-ink">{shownObjective(o.title)}</span>
              {progress.data && <span className="flex items-center gap-2 text-caption text-ink-2"><i aria-hidden="true" className={`size-2 rounded-full ${DOT[status]}`} />{progressLabel(status)}</span>}
            </li>
          })}</ul>
          : <p className="text-caption text-ink-2">{t('seasonPlan:noObjectiveYet')}</p>}
        <Button variant="secondary" className="w-full" onClick={() => navigate(`/coach/squad/player/${player.id}`)}>{t('seasonPlan:openPlayer')}</Button>
      </div>}
    </div>

    <UnplacedPlayers unplaced={unplaced} onMore={onMore} />

    {editing && <LineSheet coachId={coachId} line={lines.find(l => l.value === editing)!} lines={lines} unplaced={unplaced} rolesOf={rolesOf} pictures={pictures}
      returnFocusTo={pencil} onClose={() => setEditing(null)} onMore={id => { setEditing(null); onMore(id) }} />}
  </section>
}
