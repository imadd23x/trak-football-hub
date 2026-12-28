import { addWeeks, startOfWeek } from 'date-fns'
import { topicsOf, type AreaId, type Curriculum, type Topic } from '@/lib/library/curriculum'
import { planWeek, weekTopics, type TopicPlayer } from '@/lib/play-it-right-player'

/* TRAK-1021 (Play It Right, new look 12/15, index TRAK-1011): what the nine Play It Right badges count. Only the app
   knows which rounds make a topic, so it counts them, from the rounds played, the bests beaten and the plan's weeks.
   The safety topics count for nothing. Private to the player. */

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

/** The plan's weeks from the one their account started to this one, each with its topics as this player got them: once,
 *  and once more each time the plan came round again. */
export function weeksSoFar(c: Curriculum, started: Date | null, player: TopicPlayer, playedAt: ReadonlyMap<string, string>, today = new Date()): string[][][] {
  const weeks: string[][][] = []
  for (let monday = startOfWeek(started ?? today, { weekStartsOn: 1 }); monday <= today; monday = addWeeks(monday, 1))
    (weeks[planWeek(started, monday) - 1] ??= []).push(weekTopics(c, started, player, playedAt, monday).map(t => t.id))
  return weeks
}

/** `playedAt`: each round played and when. `weeks`: weeksSoFar(). A plan week counts once, however often it comes round. */
export function playItRightDays(c: Curriculum, playedAt: ReadonlyMap<string, string>, beaten: string[],
  { born, position }: TopicPlayer, weeks: string[][][], today = dayOf(new Date().toISOString())): PlayItRightDays {
  const finished = new Map<string, string>()
  for (const topic of c.topics) {
    const days = topic.rounds.filter(r => r.type !== 'do').map(r => playedAt.get(r.id))
    if (!topic.alwaysOpen && days.every(day => day !== undefined)) finished.set(topic.id, days.map(day => dayOf(day!)).sort().pop()!)
  }

  /** Finished on the last topic there was to finish that day, so a later birthday takes nothing away. */
  const progress = (area: AreaId): AreaProgress => {
    const mine = topicsOf(c, area).filter(t => !t.alwaysOpen && (position === 'Goalkeeper' || !t.keepersOnly))
    const open = (day: string) => mine.filter(t => { const from = opensOn(t, born); return from !== null && from <= day })
    const by = (day: string) => (t: Topic) => (finished.get(t.id) ?? '9') <= day
    const days = mine.flatMap(t => finished.get(t.id) ?? []).sort()
    return { n: open(today).filter(t => finished.has(t.id)).length, of: open(today).length, on: days.find(day => open(day).every(by(day))) ?? null }
  }

  return {
    topics: [...finished.values()].sort(),
    bests: [...beaten].sort(),
    weeks: weeks.flatMap(rounds => rounds.filter(week => week.every(id => finished.has(id)))
      .map(week => week.map(id => finished.get(id)!).sort().pop()!).sort().slice(0, 1)).sort(),
    areas: { tec: progress('tec'), tac: progress('tac'), phy: progress('phy'), att: progress('att') },
  }
}
