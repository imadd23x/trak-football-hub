import { i18n } from '@/lib/i18n'
import { ANSWERS, YOUNG_ANSWERS, answerWord } from '@/lib/self-reflection'

/* TRAK-1056 (Imad, 29 Dec): Add my own finds a football skill; it never takes the player's words. What is typed searches
   this list in the language showing, so nonsense, swearing and names add nothing. Each skill also answers to other words
   (`find_` in reflection.json: "nutmeg" finds Skill moves). The search is the mockup's. */

/** The skills behind the search only, after those a question shows. Keys of reflection.json. */
export const MORE_SKILLS = ['m_throwIns', 'm_penalties', 'm_freeKicks', 'm_corners', 'm_firstTouch', 'm_shortPassing', 'm_throughBalls', 'm_oneTwos',
  'm_keepingBall', 'm_shielding', 'm_turning', 'm_skillMoves', 'm_cuttingInside', 'm_longShots', 'm_finishing', 'm_volleys', 'm_overlapping',
  'm_findingSpace', 'm_switchingPlay', 'm_counterAttacks', 'm_marking', 'm_interceptions', 'm_blockingShots', 'm_clearing', 'm_slideTackles',
  'm_covering', 'm_holdingLine', 'm_positioning', 'm_secondBalls', 'm_speed', 'm_stamina', 'm_strength', 'm_jumping', 'm_balance', 'm_agility',
  'm_stayingCalm', 'm_confidence', 'm_concentration', 'm_decisions', 'm_workingHard', 'm_bouncingBack', 'm_leading', 'm_encouraging', 'm_listening',
  'm_shotStopping', 'm_divingSaves', 'm_goalKicks', 'm_throwingOut'] as const

/** Every skill a player can add: their question's own list, then the 48 that aren't on it already. */
export const skillList = (young: boolean): string[] => {
  const own = young ? YOUNG_ANSWERS : ANSWERS, names = new Set(own.map(answerWord))
  return [...own, ...MORE_SKILLS.filter(skill => !names.has(answerWord(skill)))]
}

/** Words that say nothing about the skill, in English and Greek. */
const SMALL = new Set(('a an and at for from i in ins is it me my of on the to up with '
  + 'ο η το οι τα του της των τον την τη στο στη στην στον στις στους στα τις τους με μου σε και για απο να ειναι').split(' '))
/** Lower case, no accents, ς as σ; anything but letters and digits is a space. */
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/[^a-z0-9α-ω]+/g, ' ').trim()
const wordsOf = (text: string) => plain(text).split(' ').filter(word => word && !SMALL.has(word))

/** One slip of the finger after the first letter: a letter wrong, missing or extra, or two swapped. */
function slip(a: string, b: string) {
  if (a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false
  let start = 0, end = 0
  while (start < a.length && a[start] === b[start]) start++
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++
  const x = a.slice(start, a.length - end), y = b.slice(start, b.length - end)
  return Math.max(x.length, y.length) <= 1 || (x.length === 2 && x === [...y].reverse().join(''))
}

const fit = (typed: string, word: string) => typed === word ? 4 : typed.length > 1 && word.startsWith(typed) ? 3
  : (word.length > 3 && typed.startsWith(word)) || (typed.length > 4 && word.length > 4 && slip(typed, word)) ? 2 : 0

/** Up to four skills for what is typed, the best match first, without those `taken`. A skill's whole name is that skill
 *  only, so a taken one doesn't bring others in its place. */
export function findSkills(typed: string, young: boolean, taken: readonly string[] = []): string[] {
  const list = skillList(young), words = wordsOf(typed), whole = plain(typed)
  const named = list.filter(skill => plain(answerWord(skill)) === whole)
  const found = named.length ? named : list.map(skill => {
    const name = wordsOf(answerWord(skill)), more = wordsOf(i18n.t(`reflection:find_${skill}` as 'reflection:find_a_headers'))
    return { skill, score: words.reduce((sum, word) => sum + Math.max(0, ...more.map(w => fit(word, w)), ...name.map(w => fit(word, w) * 1.5)), 0) }
  }).filter(hit => hit.score).sort((a, b) => b.score - a.score).map(hit => hit.skill)
  return found.filter(skill => !taken.includes(skill)).slice(0, 4)
}

/** Long enough to say that nothing was found. */
export const searched = (typed: string) => plain(typed).length > 2
