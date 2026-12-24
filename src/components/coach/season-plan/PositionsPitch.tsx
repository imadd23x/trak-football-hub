import { useRef, useState, type CSSProperties } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { AvatarGroup } from '@/components/arc/avatar-group/avatar-group'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { PresenceStack, type PresenceWords } from '@/components/arc/presence-stack/presence-stack'
import { FaceDrawing, PlayerFace } from '@/components/trak/PlayerFace'
import { Markings } from '@/components/coach/squad/formations/FormationBoard'
import { usePlayerPictures } from '@/components/coach/squad/usePlayerPictures'
import { followLine, isPosition, POSITIONS, type Position } from '@/lib/positions'
import { useSavePositionAndRoles, type PlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { lineGroupWord } from '@/lib/position-words'
import { ROLE_WORD, shown } from '@/lib/squad/trait-words'
import { useTranslation } from '@/lib/i18n'
import type { Tables } from '@/integrations/supabase/types'

/* TRAK-831 (IDP 21/27, index TRAK-810, v7 "a new squad, set up once"): the four lines on a pitch, for the set-up's step 2
   and View plan (TRAK-845). Each change saves at once through save_player_position_and_roles; on a move, roles follow
   the line (followLine). The full panel (Can also play, the coach's own roles, Watch first) is one pencil away.
   TRAK-881 (Coach mockup 10/13, Imad 17 Dec: "the same pitch as the line-up one … the avatar group … the presence
   stack"): the line-up's dark pitch, each line an Arc Avatar group sized with the pitch ("bigger so they are
   proportional to the pitch size"). A line opens a pop-up: who is in it, as Arc's Presence stack, each with their roles
   and the pencil, then the rest of the squad, each with Add. A player leaves a line by joining another: the database
   never takes a position away. Players with no position yet stay under the pitch, each opening the full panel. */

type Player = Tables<'squad_players'>
type Line = { value: Position; short: string; players: Player[] }

// Each line's middle, from the top of the pitch: attack at the top, the goalkeeper in the bottom box.
const TOP: Record<Position, number> = { Attacker: 16, Midfielder: 41, Defender: 66, Goalkeeper: 88 }
// 13% of the pitch's width, from a phone's 36 px to 72 px on a laptop (the pitch stops at 520 px).
const PITCH_FACES = { '--face-size': 'clamp(36px, 13cqw, 72px)', '--face-ring': 'rgb(var(--t-pitch))', containerType: 'inline-size' } as CSSProperties
const SHORT = Object.fromEntries(POSITIONS.map(p => [p.value, p.short])) as Record<Position, string>

export function PositionsPitch({ coachId, unplaced, lines, rolesOf, onMore }: {
  coachId: string
  unplaced: Player[]
  lines: Line[]
  rolesOf: (id: string) => PlayerRoles
  /** The full panel for one player: Can also play, the coach's own roles, Watch first. */
  onMore: (id: string) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<Position | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const everyone = [...unplaced, ...lines.flatMap(line => line.players)]
  const pictures = usePlayerPictures(everyone.map(p => p.id))
  const line = lines.find(l => l.value === open)

  return <div className="grid gap-4">
    <div className="rounded-2xl border border-line bg-surface p-3 tablet:p-5 laptop:p-6">
      <div role="group" aria-label={t('seasonPlan:positions')} style={PITCH_FACES}
        className="relative mx-auto aspect-[4/5] w-full max-w-[520px] overflow-hidden rounded-2xl bg-pitch">
        <Markings />
        {[...lines].reverse().map(l => {
          const word = lineGroupWord(l.short)
          return <button key={l.value} type="button" data-line={l.value} aria-haspopup="dialog" aria-label={`${word} (${l.players.length})`}
            onClick={event => { opener.current = event.currentTarget; setOpen(l.value) }} style={{ top: `${TOP[l.value]}%` }}
            className="absolute inset-x-3 grid -translate-y-1/2 justify-items-center gap-2 rounded-xl py-2 transition-colors hover:bg-surface/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-surface">
            <span aria-hidden="true" className="text-caption font-semibold text-surface/90">{word} ({l.players.length})</span>
            {l.players.length
              ? <AvatarGroup size="fit" max={5} label={word} members={l.players.map(p => ({ name: p.player_name, src: pictures.get(p.id), fallback: <FaceDrawing name={p.player_name} playerId={p.id} /> }))} />
              : <span aria-hidden="true" className="grid size-[var(--face-size)] place-items-center rounded-full border-2 border-dashed border-surface/60 text-surface"><Plus size={18} /></span>}
          </button>
        })}
      </div>
    </div>

    <UnplacedPlayers unplaced={unplaced} onMore={onMore} />

    {line && <LineSheet coachId={coachId} line={line} lines={lines} unplaced={unplaced} rolesOf={rolesOf} pictures={pictures} returnFocusTo={opener}
      onClose={() => setOpen(null)} onMore={id => { setOpen(null); onMore(id) }} />}
  </div>
}

/** Players with no position yet, under the pitch, each opening the full panel. TRAK-925 shows them too. */
export function UnplacedPlayers({ unplaced, onMore }: { unplaced: Player[]; onMore: (id: string) => void }) {
  const { t } = useTranslation()
  if (!unplaced.length) return null
  return <section aria-labelledby="pitch-unplaced" className="grid gap-2">
    <h3 id="pitch-unplaced" className="text-caption font-medium text-ink-2">{t('seasonPlan:noPositionYet')} <span className="font-normal text-ink-3">({unplaced.length})</span></h3>
    <span className="flex flex-wrap gap-2">{unplaced.map(p => <button key={p.id} type="button" aria-haspopup="dialog" aria-label={p.player_name} onClick={() => onMore(p.id)}
      className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-caption text-ink transition-colors hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {p.shirt_number != null && <b className="font-semibold">{p.shirt_number}</b>}<span className="truncate">{p.player_name}</span>
    </button>)}</span>
  </section>
}

/** One line's pop-up: who is in it, then the rest of the squad, each with Add. TRAK-925's pencil opens it too. */
export function LineSheet({ coachId, line, lines, unplaced, rolesOf, pictures, returnFocusTo, onClose, onMore }: {
  coachId: string
  line: Line
  lines: Line[]
  unplaced: Player[]
  rolesOf: (id: string) => PlayerRoles
  pictures: ReadonlyMap<string, string>
  returnFocusTo: React.RefObject<HTMLButtonElement | null>
  onClose: () => void
  onMore: (id: string) => void
}) {
  const { t } = useTranslation()
  const save = useSavePositionAndRoles(coachId)
  const [failed, setFailed] = useState<string | null>(null)
  const word = lineGroupWord(line.short)
  const rolesText = (p: Player) => rolesOf(p.id).roles.map(role => shown(ROLE_WORD, role)).join(', ')
  const others = [...unplaced, ...lines.filter(l => l.value !== line.value).flatMap(l => l.players)]
  const add = (who: Player) => {
    const held = rolesOf(who.id)
    const also = held.also.filter(p => p !== line.value)
    setFailed(null)
    save.mutate({ id: who.id, position: line.value, also, roles: followLine(held.roles, line.value, also) }, { onError: () => setFailed(who.player_name) })
  }
  const words: PresenceWords = {
    count: n => t('seasonPlan:linePlayers', { count: n }),
    more: n => t('seasonPlan:lineMore', { count: n }),
    showEveryone: t('seasonPlan:lineShowAll'),
    joined: name => t('seasonPlan:lineJoined', { name }),
    left: name => t('seasonPlan:lineLeft', { name }),
    empty: t('seasonPlan:lineEmpty'),
    you: '',
    status: { active: '', idle: '', typing: '' },
  }
  const ROW = 'flex min-h-14 items-center gap-3 border-t border-line/60 py-2 first:border-t-0'

  return <BottomSheet className="arc" narrow open onOpenChange={next => { if (!next) onClose() }} title={word} detents={[0.92]} returnFocusTo={returnFocusTo}>
    <div className="grid gap-5 pb-4">
      {line.players.length > 0 && <div className="grid gap-3">
        <PresenceStack people={line.players.map(p => ({ id: p.id, name: p.player_name, src: pictures.get(p.id), fallback: <FaceDrawing name={p.player_name} playerId={p.id} />, detail: rolesText(p) || undefined }))}
          max={6} size="lg" label={word} heading={word} words={words} style={{ '--presence-ring': 'var(--surface-raised)' } as CSSProperties} />
        <ul aria-label={word}>{line.players.map(p => {
          const roles = rolesText(p)
          return <li key={p.id} className={ROW}>
            <PlayerFace name={p.player_name} playerId={p.id} size="sm" />
            <span className="grid min-w-0 flex-1">
              <span className="truncate font-medium text-ink">{p.player_name}</span>
              {roles && <span className="truncate text-caption text-ink-3">{roles}</span>}
            </span>
            <button type="button" onClick={() => onMore(p.id)} aria-haspopup="dialog" aria-label={t('coachSquad:editPositionRoles', { name: p.player_name })}
              className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Pencil size={16} aria-hidden="true" />
            </button>
          </li>
        })}</ul>
      </div>}

      {failed && <Alert tone="danger" title={t('seasonPlan:placeFailed', { name: failed })} />}

      {others.length > 0 && <section aria-labelledby="line-rest" className="grid gap-1">
        <h3 id="line-rest" className="text-caption font-medium text-ink-2">{t('seasonPlan:restOfSquad')}</h3>
        <ul>{others.map(p => <li key={p.id} className={ROW}>
          <PlayerFace name={p.player_name} playerId={p.id} size="sm" />
          <span className="grid min-w-0 flex-1">
            <span className="truncate font-medium text-ink">{p.player_name}</span>
            <span className="truncate text-caption text-ink-3">{isPosition(p.position) ? lineGroupWord(SHORT[p.position]) : t('seasonPlan:noPositionYet')}</span>
          </span>
          <Button size="sm" variant="secondary" className="shrink-0" loading={save.isPending && save.variables?.id === p.id} disabled={save.isPending}
            aria-label={t('seasonPlan:moveTo', { name: p.player_name, line: word })} onClick={() => add(p)}>
            <Plus size={16} aria-hidden="true" />{t('seasonPlan:add')}
          </Button>
        </li>)}</ul>
      </section>}

      <div className="flex justify-end"><Button onClick={onClose}>{t('common:done')}</Button></div>
    </div>
  </BottomSheet>
}
