import { useEffect, useRef, useState } from 'react'
import { AddChip } from '@/components/arc/chip-group/chip-group'
import { Input } from '@/components/arc/input/input'
import { useTranslation } from '@/lib/i18n'
import { answerWord } from '@/lib/self-reflection'
import { findSkills, searched } from '@/lib/skill-search'

/** TRAK-1056: Add a skill, on joining and before a report day. What is typed only searches the football skills; a tap on
 *  one found adds it, and so does the keyboard's Go when it's the only one. `taken`: what's picked already, never shown. */
export function SkillSearch({ young, taken, disabled, autoFocus, onAdd }: {
  young: boolean; taken: string[]; disabled?: boolean; autoFocus?: boolean; onAdd: (skill: string) => void
}) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const found = findSkills(typed, young, taken)
  const list = useRef<HTMLDivElement>(null)
  // On a small phone what is found opens under the button, or the floating bar: the margin keeps it clear of both.
  useEffect(() => { if (typed) list.current?.scrollIntoView?.({ block: 'nearest' }) }, [typed])

  const add = (skill: string) => { setTyped(''); onAdd(skill) }
  return <form className="grid gap-2" onSubmit={event => {
    event.preventDefault()
    if (found.length === 1) add(found[0])
    else list.current?.querySelector('button')?.focus()
  }}>
    <Input label={t('reflection:addSkill')} placeholder={t('reflection:addOwnHint')} maxLength={40} value={typed} disabled={disabled} autoFocus={autoFocus}
      autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" onChange={event => setTyped(event.target.value)} />
    <div ref={list} role="status" className="flex scroll-mb-28 flex-wrap gap-2 text-caption text-ink-2 empty:hidden laptop:scroll-mb-4">
      {found.length ? found.map(skill => <AddChip key={skill} onClick={() => add(skill)}>{answerWord(skill)}</AddChip>)
        : !searched(typed) ? null : t(findSkills(typed, young).length ? 'reflection:alreadyPicked' : 'reflection:noSkill')}
    </div>
  </form>
}
