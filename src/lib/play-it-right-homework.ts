import { PARTS, type Part } from '@/lib/library/play-it-right'
import { maySee, topicById, weekOf, type Curriculum, type Topic } from '@/lib/library/curriculum'
import { planWeek } from '@/lib/play-it-right-player'

/* Play It Right homework, sent from Tasks › New task (TRAK-893). Since TRAK-1003 one homework is one topic, every
   round of it; the homework sent before that was five "make the call" moments of one of the six parts. */

/** What the database puts before a homework's name in its title. */
export const PREFIX = 'Play It Right: '

/** The database names the task "Play It Right: Match day" in English; here the part reads in the language showing. A
 *  new topic's name ("Play It Right: First touch", TRAK-1003) is topicTitle's; no topic has a part's name. */
export function homeworkTitle(title: string, shown: (part: Part) => Part): string {
  const part = title.startsWith(PREFIX) ? PARTS.find(p => p.name === title.slice(PREFIX.length)) : undefined
  return part ? PREFIX + shown(part).name : title
}

/** TRAK-1006: a topic's title is stored in English too, whatever the coach reads, so everyone sees it in their own
 *  language: here it is in the language of `c`. As stored when it isn't a topic's, or until the topics are in. */
export function topicTitle(title: string, c: Curriculum | undefined): string {
  const topic = title.startsWith(PREFIX) ? c?.topics.find(t => t.english === title.slice(PREFIX.length)) : undefined
  return topic ? PREFIX + topic.name : title
}

/* TRAK-1003 (Play It Right, new look 11/15): a coach sends one of the new topics. What New task offers, and what it
   never sends; the database checks the send itself (send_play_it_right_topic). */

/** Who a topic would go to: one player, or a squad read as its youngest player (squadAs). */
export type Reader = { age: number | null; position: string | null }
/** A topic New task suggests, with the line on why it helps. */
export type SuggestedTopic = { topic: Topic; why: string }
/** A homework whose day hasn't passed: its topic, and the one player it went to (none: the whole squad). */
export type OpenHomework = { part: string; squad_player_id: string | null }

/** The squad's plan week (1–18): the weeks since its season plan's first day, round again after 18. A coach can't see
 *  each player's own week, so a squad goes by its season; week 1 with no plan, and before it starts. */
export const squadWeek = (startsOn: string | null | undefined, today: string) =>
  planWeek(startsOn && startsOn <= today ? new Date(`${startsOn}T00:00:00`) : null, new Date(`${today}T00:00:00`))

/** A squad as one reader: its youngest player (an age not on file is the youngest there is), in no position, so a
 *  squad is never sent Goalkeeping. */
export const squadAs = (ages: (number | null)[]): Reader =>
  ({ age: ages.length && ages.every(age => age != null) ? Math.min(...(ages as number[])) : null, position: null })

/** Whether All topics lists a topic for them: not one that is never homework, not above their age, Goalkeeping to a
 *  goalkeeper only. */
export const listed = (topic: Topic, reader: Reader) => topic.homework !== 'none' && maySee(topic, reader)

/** Why a topic listed can't go to them, as its word in coachTasks: a whole-squad topic to one player, or one still open. */
export const whyNot = (topic: Topic, onePlayer: boolean, sent: boolean) =>
  onePlayer && topic.homework === 'squad' ? 'wholeSquadOnly' as const : sent ? 'alreadySent' as const : null

/** Whether a topic can go to them: listed, and a whole-squad topic never to one player. */
export const sendable = (topic: Topic, reader: Reader, onePlayer: boolean) =>
  listed(topic, reader) && !(onePlayer && topic.homework === 'squad')

/** What New task suggests. With `fits` (an objective's three, TRAK-1015): those they can be sent, made up to three
 *  from the week's. Without: the week's own (a goalkeeper's Goalkeeping first), each with the topic's line. */
export function topicIdeas(c: Curriculum, week: number, reader: Reader, onePlayer: boolean, fits: { topic: string; why: string }[] = []): SuggestedTopic[] {
  const plan = weekOf(c, week)
  const ofWeek = [plan?.keepers, ...(plan?.topics ?? [])].filter((t): t is Topic => !!t).map(topic => ({ topic, why: topic.idea }))
  const ofObjective = fits.flatMap(fit => { const topic = topicById(c, fit.topic); return topic ? [{ topic, why: fit.why }] : [] })
  const ideas = [...ofObjective, ...ofWeek].filter((idea, i, all) =>
    sendable(idea.topic, reader, onePlayer) && all.findIndex(other => other.topic.id === idea.topic.id) === i)
  return fits.length ? ideas.slice(0, 3) : ideas
}

/** The same topic can't go out again while the first is open: to a player, one sent to them or to their squad; to the
 *  squad (`player` null), one sent to the squad. */
export const stillOpen = (open: OpenHomework[], topic: string, player: string | null) =>
  open.some(h => h.part === topic && (h.squad_player_id === null || h.squad_player_id === player))
