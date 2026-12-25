import { topicsOf, type AreaId, type Curriculum, type Topic } from '@/lib/library/curriculum'

/* TRAK-1021 (Play It Right, new look 12/15, index TRAK-1011): what the nine Play It Right badges count. Only the app
   knows which rounds make a topic, so it counts them, from the rounds played, the bests beaten and the plan's weeks.
   The safety topics count for nothing. Private to the player. */

/** What decides which topics a player sees, as maySee() in curriculum.ts has it. */
export interface TopicPlayer { born: string | null; keeper: boolean }

/** How far through an area, and the day it was all finished. */
export interface AreaProgress { n: number; of: number; on: string | null }

/** The days (yyyy-mm-dd, oldest first) a topic was finished, a best beaten and a week made full, and each area. */
export interface PlayItRightDays { topics: string[]; bests: string[]; weeks: string[]; areas: Record<AreaId, AreaProgress> }

/** A moment's day on this device, as a report's is (badges.ts). */
const dayOf = (at: string) => new Date(at).toLocaleDateString('en-CA')

/** The day a player is old enough for a topic: '' for the youngest age's, null where the birth date isn't known. */
function opensOn(topic: Topic, born: string | null): string | null {
  if (topic.minAge <= 8) return ''
  return born && `${Number(born.slice(0, 4)) + topic.minAge}${born.slice(4)}`
}

/** `playedAt`: each round played and when. `weeks`: the topics of each plan week as this player gets them. */
export function playItRightDays(c: Curriculum, playedAt: ReadonlyMap<string, string>, beaten: string[],
  { born, keeper }: TopicPlayer, weeks: string[][], today = dayOf(new Date().toISOString())): PlayItRightDays {
  const finished = new Map<string, string>()
  for (const topic of c.topics) {
    const days = topic.rounds.filter(r => r.type !== 'do').map(r => playedAt.get(r.id))
    if (!topic.alwaysOpen && days.every(day => day !== undefined)) finished.set(topic.id, days.map(day => dayOf(day!)).sort().pop()!)
  }

  /** Finished on the last topic there was to finish that day, so a later birthday takes nothing away. */
  const progress = (area: AreaId): AreaProgress => {
    const mine = topicsOf(c, area).filter(t => !t.alwaysOpen && (keeper || !t.keepersOnly))
    const open = (day: string) => mine.filter(t => { const from = opensOn(t, born); return from !== null && from <= day })
    const by = (day: string) => (t: Topic) => (finished.get(t.id) ?? '9') <= day
    const days = mine.flatMap(t => finished.get(t.id) ?? []).sort()
    return { n: open(today).filter(t => finished.has(t.id)).length, of: open(today).length, on: days.find(day => open(day).every(by(day))) ?? null }
  }

  return {
    topics: [...finished.values()].sort(),
    bests: [...beaten].sort(),
    weeks: weeks.filter(week => week.length && week.every(id => finished.has(id))).map(week => week.map(id => finished.get(id)!).sort().pop()!).sort(),
    areas: { tec: progress('tec'), tac: progress('tac'), phy: progress('phy'), att: progress('att') },
  }
}
