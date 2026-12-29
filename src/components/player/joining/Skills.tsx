import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowUpRight, ChevronDown, Footprints, Goal, Hand, MessageCircle, Plus, RotateCcw, Route, ScanEye, Shield, ShieldHalf, Target,
  type LucideIcon } from 'lucide-react'
import { SkillSearch } from '@/components/player/SkillSearch'
import { TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { ANSWERS, YOUNG_ANSWERS, answerWord, type AnswerKey } from '@/lib/self-reflection'
import { Choice } from './Choice'

/* The skills a player chooses from: six as tiles, the rest behind More skills, and any other football skill through Add my
   own (TRAK-1056). Real tick boxes for up to three strengths, and real radio buttons for the one tricky thing. */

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

/** `taken`: the strengths, which can't be the tricky thing too. */
export function Skills({ kind, young, picked, taken = [], onPick }: {
  kind: 'best' | 'tricky'; young: boolean; picked: string[]; taken?: string[]; onPick: (picked: string[]) => void
}) {
  const { t } = useTranslation()
  const max = kind === 'best' ? 3 : 1
  const [more, setMore] = useState(false)
  const [searching, setSearching] = useState(false)
  // The field closes on what was added, so that has the focus next.
  const [added, setAdded] = useState({ skill: '' })
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { if (added.skill) [...list.current!.querySelectorAll('input')].find(input => input.value === added.skill)?.focus() }, [added])

  const base: readonly string[] = young ? YOUNG_ANSWERS : [...new Set([...FIRST[kind], ...ANSWERS])]
  const [found, setFound] = useState(() => picked.filter(value => !base.includes(value)))
  const all = [...base, ...found].filter(value => !taken.includes(value))
  const rest = all.slice(TILES).filter(value => more || picked.includes(value))
  const full = max > 1 && picked.length >= max

  const add = (skill: string) => {
    if (!all.includes(skill)) setFound([...found, skill])
    onPick(max > 1 ? [...picked, skill] : [skill])
    setSearching(false)
    setAdded({ skill })
  }
  const choice = (value: string, tile: boolean) => {
    const on = picked.includes(value)
    return <Choice key={value} icon={tile ? ICON[value] ?? Target : undefined} type={max > 1 ? 'checkbox' : 'radio'} name={`joining-${kind}`} value={value}
      checked={on} disabled={full && !on} onChange={() => onPick(max > 1 ? (on ? picked.filter(one => one !== value) : [...picked, value]) : [value])}>
      {answerWord(value)}</Choice>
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
      <TextButton aria-expanded={searching && !full} disabled={full} onClick={() => setSearching(!searching)}
        className="inline-flex min-h-11 items-center gap-1.5 text-caption"><Plus size={16} aria-hidden="true" />{t('reflection:addMyOwn')}</TextButton>
    </div>
    {searching && !full && <SkillSearch young={young} taken={[...taken, ...picked]} autoFocus onAdd={add} />}
  </div>
}
