import type { Language } from '@/lib/i18n'
import type { ObjectiveKey } from '@/lib/objective-words'

/* TRAK-1015 (Play It Right, new look 4/15, index TRAK-1011): for each of the 24 ready-made objectives (objectives.json),
   three topics (curriculum.json) that fit it, the best first, each with a line to the player on why it helps, in every
   language. Loaded only when asked for, like the topics. Nothing shows this yet: a coach's New task does in step 11,
   which also leaves out a topic above the player's age. */

export type TopicIdea = { topic: string } & Record<Language, string>
export type ObjectiveTopics = Partial<Record<ObjectiveKey, TopicIdea[]>>

export const loadObjectiveTopics = (): Promise<ObjectiveTopics> =>
  import('./objective-topics.json').then(file => file.default)
