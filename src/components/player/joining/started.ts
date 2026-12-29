import { NEXT_POSITIONS } from '@/components/player/ReflectionParts'
import { keptJoining } from '@/lib/joining-kept'
import { shownObjective } from '@/lib/objective-words'
import { isPosition, type Position } from '@/lib/positions'
import { youngSquad } from '@/lib/rating-areas'
import { ANSWERS, REASONS, YOUNG_ANSWERS, nextChoices, type Joining } from '@/lib/self-reflection'
import { MORE_SKILLS } from '@/lib/skill-search'

export type Step = 'welcome' | 'best' | 'tricky' | 'position' | 'idea' | 'moment' | 'where' | 'send'
export type Answers = { best: string[]; tricky: string; why: string; plays: Position | null; title: string; where: Position | null }
/** The question a pencil opened, and the answers as they were. */
export type Edit = { step: Step; was: Answers }
/** Where a player is in the questions on joining. Never the match decision: that is only theirs, on that screen. */
export type Started = { step: Step; answers: Answers; edit: Edit | null }

export const NO_ANSWERS: Answers = { best: [], tricky: '', why: '', plays: null, title: '', where: null }

/** The answers the questions still offer; the rest are asked again (a coach may have set the position since, or an app
 *  update taken a skill off the list). An idea is read in the language showing now. */
function checked(was: Answers, joining: Joining): Answers {
  const skills: readonly string[] = [...(youngSquad(joining.squad) ? YOUNG_ANSWERS : ANSWERS), ...MORE_SKILLS]
  const best = was.best.filter(skill => skills.includes(skill)).slice(0, 3)
  const tricky = skills.includes(was.tricky) && !best.includes(was.tricky) ? was.tricky : ''
  const plays = isPosition(was.plays) ? was.plays : null
  const position = joining.position ?? plays, title = shownObjective(was.title)
  return {
    best, tricky, plays,
    why: tricky && (REASONS as readonly string[]).includes(was.why) ? was.why : '',
    title: position && nextChoices(tricky ? [tricky] : [], position, []).some(idea => idea.title === title) ? title : '',
    where: NEXT_POSITIONS.find(one => one === was.where) ?? null,
  }
}

/** Where this player left the questions on this device; null when they haven't started, or what's there can't be read. */
export function startedJoining(userId: string | undefined, joining: Joining): Started | null {
  const kept = userId ? keptJoining(userId, joining.squadPlayerId) as Started | null : null
  try {
    return kept && { step: kept.step, answers: checked(kept.answers, joining), edit: kept.edit && { step: kept.edit.step, was: checked(kept.edit.was, joining) } }
  } catch { return null }
}

/** How many of the three questions are answered. Where they play now isn't one of them. */
export const answeredCount = ({ best, tricky, title, where }: Answers, young: boolean) =>
  [best.length, tricky, young ? where : title].filter(Boolean).length
