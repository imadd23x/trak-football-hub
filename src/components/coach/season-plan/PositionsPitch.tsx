import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { ROLES, followLine, isPosition, type Position } from '@/lib/positions'
import { useSavePositionAndRoles, type PlayerRoles } from '@/components/coach/squad/usePlayerRoles'
import { lineGroupWord } from '@/lib/position-words'
import { ROLE_WORD, shown } from '@/lib/squad/trait-words'
import { useTranslation } from '@/lib/i18n'
import type { Tables } from '@/integrations/supabase/types'

/* TRAK-831 (IDP 21/27, index TRAK-810, v7 "a new squad, set up once"): with idp on, step 2 of the set-up is a pitch.
   Select a player, select a line, then their roles. Attack at the top, the goalkeeper at the bottom. Each change saves
   at once through save_player_position_and_roles; on a move, roles follow the line (followLine). The full panel
   (Can also play, the coach's own roles, Watch first) is one pencil away. TRAK-845: each line by its name and count
   ("Defenders · 4"), and the same pitch on View plan. */

type Player = Tables<'squad_players'>
type Line = { value: Position; short: string; players: Player[] }

const surname = (name: string) => name.trim().split(/\s+/).at(-1) ?? name
const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name

export function PositionsPitch({ coachId, unplaced, lines, rolesOf, onMore, onFailed }: {
  coachId: string
  unplaced: Player[]
  lines: Line[]
  rolesOf: (id: string) => PlayerRoles
  onMore: (id: string) => void
  onFailed: (name: string) => void
}) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState<string | null>(null)
  const save = useSavePositionAndRoles(coachId)
  const everyone = [...unplaced, ...lines.flatMap(line => line.players)]
  const player = everyone.find(p => p.id === picked) ?? null
  const main = player && isPosition(player.position) ? player.position : null
  const held = player ? rolesOf(player.id) : null

  const write = (who: Player, position: Position, also: Position[], roles: string[]) =>
    save.mutate({ id: who.id, position, also, roles }, { onError: () => onFailed(who.player_name) })
  const place = (line: Position) => {
    if (!player || !held || line === main) return
    const also = held.also.filter(p => p !== line)
    write(player, line, also, followLine(held.roles, line, also))
  }
  const toggleRole = (role: string) => {
    if (!player || !held || !main) return
    write(player, main, held.also, held.roles.includes(role) ? held.roles.filter(r => r !== role) : [...held.roles, role])
  }

  const chip = (p: Player) => {
    const on = p.id === picked
    const role = isPosition(p.position) ? rolesOf(p.id).roles[0] : undefined
    return <button key={p.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? null : p.id)}
      aria-label={p.player_name}
      className={`relative z-[1] inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:bg-raised'}`}>
      {p.shirt_number != null && <b className="font-bold">{p.shirt_number}</b>}
      <span className="truncate">{surname(p.player_name)}</span>
      {role && <small className={`truncate text-xs ${on ? 'text-on-brand/80' : 'text-ink-3'}`}>{shown(ROLE_WORD, role)}</small>}
    </button>
  }

  return <div className="grid gap-4">
    <div className="grid overflow-hidden rounded-2xl border-2 border-pitch/40 bg-pitch/10">
      {[...lines].reverse().map(line => {
        const here = player && line.value !== main
        return <section key={line.value} aria-label={`${lineGroupWord(line.short)} · ${line.players.length}`} data-line={line.value}
          className={`relative grid min-h-[84px] content-start gap-2 px-3 py-2.5 [&+&]:border-t-2 [&+&]:border-pitch/30 ${here ? 'bg-pitch/5' : ''}`}>
          {/* Behind the chips, an empty spot on the line takes a selected player too: for a pointer only, the + is the button. */}
          {here && <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => place(line.value)}
            className="absolute inset-0 z-0 outline-dashed outline-2 -outline-offset-4 outline-pitch/50 hover:bg-pitch/10" />}
          <span aria-hidden="true" className="pointer-events-none relative text-xs font-semibold text-ink-2">{lineGroupWord(line.short)} · {line.players.length}</span>
          <span className="flex min-w-0 flex-wrap gap-2">
            {line.players.map(chip)}
            {here && <button type="button" onClick={() => place(line.value)}
              aria-label={t('seasonPlan:moveTo', { name: firstName(player.player_name), line: lineGroupWord(line.short) })}
              className="relative z-[1] grid min-h-10 min-w-12 place-items-center rounded-full border-2 border-dashed border-pitch/60 bg-surface/60 text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Plus size={16} aria-hidden="true" />
            </button>}
          </span>
        </section>
      })}
    </div>

    {unplaced.length > 0 && <section aria-labelledby="pitch-unplaced" className="grid gap-2">
      <h3 id="pitch-unplaced" className="text-sm font-medium text-ink-2">{t('seasonPlan:noPositionYet')} <span className="font-normal text-ink-3">· {unplaced.length}</span></h3>
      <span className="flex flex-wrap gap-2">{unplaced.map(chip)}</span>
    </section>}

    {/* TRAK-845: one with no position yet gets the pencil too, to the full panel and its Watch first. */}
    {player && held && <section aria-labelledby="pitch-roles" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 laptop:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 id="pitch-roles" className="text-base font-medium text-ink">{t(main ? 'seasonPlan:rolesOf' : 'seasonPlan:pickALine', { name: player.player_name })}</h3>
        <button type="button" onClick={() => onMore(player.id)} aria-haspopup="dialog"
          aria-label={t('coachSquad:editPositionRoles', { name: firstName(player.player_name) })}
          className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Pencil size={16} aria-hidden="true" />
        </button>
      </div>
      {main && <span role="group" aria-labelledby="pitch-roles" className="flex flex-wrap gap-2">
        {[...ROLES[main], ...held.roles.filter(role => !ROLES[main].includes(role))].map(role => {
          const on = held.roles.includes(role)
          return <button key={role} type="button" aria-pressed={on} onClick={() => toggleRole(role)}
            className={`min-h-10 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink'}`}>
            {shown(ROLE_WORD, role)}
          </button>
        })}
      </span>}
    </section>}
  </div>
}
