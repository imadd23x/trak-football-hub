import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, Check, ChevronDown, Footprints, Goal, Hand, MessageCircle, Plus, RotateCcw, Route, ScanEye, Shield, ShieldHalf, Target,
  type LucideIcon } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { CARD_EDGE, TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { ANSWERS, OWN, YOUNG_ANSWERS, answerWord, type AnswerKey } from '@/lib/self-reflection'

/* The skills a player chooses from: six as tiles, the rest behind More skills, and their own words. Real tick boxes for up
   to three strengths, and real radio buttons for the one tricky thing. */

const TILES = 6
/** U13 and older: which six come first. U12 and under see their own list in its order. */
const FIRST: Record<'best' | 'tricky', AnswerKey[]> = {
  best: ['a_playingForward', 'a_longPassing', 'a_reading', 'a_underPressure', 'a_tackling', 'a_dribbling'],
  tricky: ['a_underPressure', 'a_oneVOne', 'a_weakerFoot', 'a_longPassing', 'a_reading', 'a_talking'],
}
const ICON: Partial<Record<string, LucideIcon>> = {
  a_playingForward: ArrowUpRight, a_longPassing: Route, a_reading: ScanEye, a_tackling: Shield, a_oneVOne: ShieldHalf, a_dribbling: Footprints,
  a_weakerFoot: Footprints, a_talking: MessageCircle, a_headers: ArrowUp, a_backToGoal: RotateCcw, a_shooting: Goal,
  y_dribbling: Footprints, y_scoring: Goal, y_passing: Route, y_saving: Hand, y_tackling: Shield, y_heading: ArrowUp, y_weakerFoot: Footprints,
  y_talking: MessageCircle,
}
const CHOICE = 'relative cursor-pointer border border-line bg-surface font-semibold text-ink hover:border-line-strong motion-safe:transition '
  + 'has-[:checked]:border-brand has-[:checked]:ring-1 has-[:checked]:ring-inset has-[:checked]:ring-brand '
  + 'has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:disabled]:hover:border-line '
  + 'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary'

/** The same skill, however it was typed. */
export const sameSkill = (a: string, b: string) => answerWord(a).toLocaleLowerCase() === answerWord(b).toLocaleLowerCase()

/** `taken`: the strengths, which can't be the tricky thing too. */
export function Skills({ kind, young, picked, taken = [], onPick }: {
  kind: 'best' | 'tricky'; young: boolean; picked: string[]; taken?: string[]; onPick: (picked: string[]) => void
}) {
  const { t } = useTranslation()
  const max = kind === 'best' ? 3 : 1
  const [more, setMore] = useState(false)
  const [own, setOwn] = useState(() => picked.filter(value => value.startsWith(OWN)))
  const [writing, setWriting] = useState(false)
  const [typed, setTyped] = useState('')
  const [refused, setRefused] = useState(false)
  // The field closes on what was added, so that has the focus next.
  const [added, setAdded] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { if (added) [...list.current!.querySelectorAll('input')].find(input => input.value === added)?.focus() }, [added])

  const all = [...new Set([...(young ? YOUNG_ANSWERS : [...FIRST[kind], ...ANSWERS]), ...own])].filter(value => !taken.some(one => sameSkill(one, value)))
  const rest = all.slice(TILES).filter(value => more || picked.includes(value))
  const full = max > 1 && picked.length >= max

  const add = () => {
    const text = typed.trim().replace(/\s+/g, ' ').slice(0, 40)
    if (!text) return
    const mine = OWN + text
    if (taken.some(one => sameSkill(one, mine))) return setRefused(true)
    const known = all.find(value => sameSkill(value, mine))
    const value = known ?? mine
    if (!known) setOwn([...own, mine])
    if (!picked.includes(value)) onPick(max > 1 ? [...picked, value] : [value])
    setTyped('')
    setWriting(false)
    setAdded(value)
  }

  const choice = (value: string, tile: boolean) => {
    const on = picked.includes(value)
    const Icon = ICON[value] ?? Target
    return <label key={value} className={tile ? `${CHOICE} grid min-h-[84px] content-between gap-3 rounded-2xl p-3 text-body leading-tight`
      : `${CHOICE} inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-caption`}>
      <input type={max > 1 ? 'checkbox' : 'radio'} name={`joining-${kind}`} value={value} checked={on} disabled={full && !on} className="sr-only"
        onChange={() => onPick(max > 1 ? (on ? picked.filter(one => one !== value) : [...picked, value]) : [value])} />
      {tile && <Icon size={22} strokeWidth={1.8} aria-hidden="true" />}
      <span className="text-balance">{answerWord(value)}</span>
      {on && <Check size={16} strokeWidth={3} aria-hidden="true" className={tile ? 'absolute right-3 top-3' : undefined} />}
    </label>
  }

  return <div className="grid gap-3">
    <p className="m-0 flex justify-between gap-3 text-caption text-ink-2">
      <span>{t(max > 1 ? 'reflection:upTo3' : 'reflection:selectOne')}</span>
      {max > 1 && <span aria-live="polite" className="font-semibold tabular-nums text-ink">{t('reflection:stepOf', { n: picked.length, total: max })}</span>}
    </p>
    <div ref={list} role={max > 1 ? 'group' : 'radiogroup'} aria-labelledby="round-title" className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">{all.slice(0, TILES).map(value => choice(value, true))}</div>
      {rest.length > 0 && <div className="flex flex-wrap gap-2">{rest.map(value => choice(value, false))}</div>}
    </div>
    <div className="flex items-center justify-between gap-3">
      <TextButton aria-expanded={more} onClick={() => setMore(!more)} className="inline-flex min-h-11 items-center gap-1.5 text-caption">
        {t(more ? 'reflection:showFewer' : 'reflection:moreSkills')}
        <ChevronDown size={16} aria-hidden="true" className={`motion-safe:transition-transform ${more ? 'rotate-180' : ''}`} /></TextButton>
      <TextButton aria-expanded={writing && !full} disabled={full} onClick={() => { setWriting(!writing); setRefused(false) }}
        className="inline-flex min-h-11 items-center gap-1.5 text-caption"><Plus size={16} aria-hidden="true" />{t('reflection:addMyOwn')}</TextButton>
    </div>
    {writing && !full && <form className="grid gap-2" onSubmit={event => { event.preventDefault(); add() }}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Input label={t('reflection:addSkill')} placeholder={t('reflection:addOwnHint')} maxLength={40} value={typed} autoFocus
          aria-invalid={refused} aria-describedby={refused ? 'joining-refused' : undefined} onChange={event => { setTyped(event.target.value); setRefused(false) }} /></div>
        <Button type="submit" variant="secondary" disabled={!typed.trim()}>{t('reflection:add')}</Button>
      </div>
      {refused && <p id="joining-refused" role="alert" className="m-0 text-caption text-danger">{t('reflection:alreadyStrength')}</p>}
    </form>}
  </div>
}
