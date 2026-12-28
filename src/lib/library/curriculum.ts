/* TRAK-996 (Play It Right, new content 1/12, index TRAK-995): Trak's own topics for Play It Right, in four areas, each
   played as short rounds, and the 18-week plan. The content is curriculum.json, loaded only when asked for (it is
   large). An id is saved with what a player has played, so it never changes once shipped. Nothing shows this yet: the
   old moments (play-it-right.ts) stay beside it until step 12. */

export type AreaId = 'tec' | 'tac' | 'phy' | 'att'
/** The rating band each area is, for its word in the reader's language (AREA_WORD in rating-areas.ts). */
export const AREA_BAND = { tec: 'technical', tac: 'tactical', phy: 'physical', att: 'attitude' } as const

/** A line of a round's scene: a sentence, or someone saying something. */
export type SceneLine = string | { who: string; say: string }
export interface Option { text: string; why: string }
/** A place on the pitch, in % from its left and its top. */
export type Spot = [number, number]

interface Scene { id: string; title: string; scene: SceneLine[] }
/** The first option is the best: the screen shuffles them. */
interface Choice extends Scene { ask: string; options: Option[] }

export type Round =
  | (Choice & { type: 'call' | 'reply' })
  | (Choice & { type: 'clock'; seconds: number })
  /** Each option is the spot in the same place in `spots`. `moves`: the ball goes there, not the player. */
  | (Choice & { type: 'pitch'; pitch: { view: string; me: Spot; ball: Spot; mates: Spot[]; opponents: Spot[]; spots: Spot[]; moves?: 'ball' } })
  /** `labels` are the two answers to `ask`, left then right; `right` says which one is a card's (TRAK-1012). */
  | { id: string; type: 'swipe'; scene: SceneLine[]; ask: string; labels: [string, string]; cards: { text: string; right: boolean; why: string }[] }
  /** `steps` are in the right order. */
  | (Scene & { type: 'order'; steps: string[]; why: string })
  /** Any number from the first of `answer` to the second is right. */
  | (Scene & { type: 'guess'; ask: string; answer: [number, number]; min: number; max: number; unit: string; why: string })
  /** `line` has a ___ for the missing word; the first of `words` is the best. */
  | { id: string; type: 'fill'; line: string; words: string[]; why: string }
  /** Safety: what to do. There is no wrong answer. */
  | (Scene & { type: 'know'; ask: string; action: string; why: string })
  /** The practice. With `count`, a player can beat their own best number of those, in `seconds` where it has them. */
  | { id: string; type: 'do'; minutes: number; steps: string[]; harder?: string; count?: string; seconds?: number }

/** A round of one kind, e.g. RoundOf<'clock'>. */
export type RoundOf<T extends Round['type'], R extends Round = Round> = R extends Round ? T extends R['type'] ? R : never : never

export interface Topic {
  id: string
  code: string
  area: AreaId
  name: string
  idea: string
  why: string
  /** What good looks like. */
  good: string[]
  /** The youngest age that sees it. */
  minAge: number
  /** Who a coach can send it to: one player or a squad, only a whole squad, or nobody. */
  homework: 'anyone' | 'squad' | 'none'
  /** What to be careful of. */
  care?: string
  /** Only a goalkeeper sees it. */
  keepersOnly?: boolean
  /** Safety: never locked, scored, planned or sent. */
  alwaysOpen?: boolean
  rounds: Round[]
}

export interface Curriculum {
  version: number
  areas: { id: AreaId; name: string }[]
  /** Ends every tactical round. */
  tacticalNote: string
  topics: Topic[]
  /** Each week's topics (one from each area), a goalkeeper's topic in some weeks, and earlier rounds worth another go. */
  plan: { week: number; topics: string[]; keepers?: string; again?: string[] }[]
}

export const loadCurriculum = (): Promise<Curriculum> =>
  import('./curriculum.json').then(file => file.default as unknown as Curriculum)

export const topicById = (c: Curriculum, id: string | undefined) => c.topics.find(t => t.id === id)

/** A round, with the topic it belongs to. */
export function roundById(c: Curriculum, id: string | undefined): { topic: Topic; round: Round } | undefined {
  for (const topic of c.topics) {
    const round = topic.rounds.find(r => r.id === id)
    if (round) return { topic, round }
  }
}

export const topicsOf = (c: Curriculum, area: AreaId) => c.topics.filter(t => t.area === area)

/** A plan week (1–18, planWeek() in play-it-right-player.ts), as the plan has it for everyone: a topic can still be
 *  above a player's age (maySee). */
export function weekOf(c: Curriculum, week: number) {
  const plan = c.plan.find(w => w.week === week)
  if (!plan) return undefined
  return {
    topics: plan.topics.map(id => topicById(c, id)).filter((t): t is Topic => !!t),
    keepers: topicById(c, plan.keepers),
    again: (plan.again ?? []).map(id => roundById(c, id)?.round).filter((r): r is Round => !!r),
  }
}

/** The age the youngest topics are for: anyone younger, or with no date of birth on file, sees these. */
const YOUNGEST = 8

/** Whether a player sees a topic: from its age up, and Goalkeeping only as a goalkeeper (squad_players.position). */
export const maySee = (topic: Pick<Topic, 'minAge' | 'keepersOnly'>, player: { age: number | null; position: string | null }) =>
  topic.minAge <= Math.max(player.age ?? YOUNGEST, YOUNGEST) && (!topic.keepersOnly || player.position === 'Goalkeeper')

/** Played, the practice aside: that one is for the pitch. */
export const topicDone = (topic: Topic, played: ReadonlySet<string>) =>
  topic.rounds.every(r => r.type === 'do' || played.has(r.id))

/** TRAK-1019: the practice of a topic that has a number to beat, where there is one. */
export const bestRound = (topic: Topic) => topic.rounds.find((r): r is RoundOf<'do'> & { count: string } => r.type === 'do' && !!r.count)

/** Why it matters, without the idea said again: some topics start or end on the idea's own words. '' when nothing is left. */
export function whyBeyondIdea({ idea, why }: Topic) {
  const rest = why.replace(idea, '').trim()
  return rest.startsWith(idea.replace(/\.$/, '')) ? '' : rest
}
