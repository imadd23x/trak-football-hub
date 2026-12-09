import { skipToken, useQuery } from '@tanstack/react-query'
import { useLanguage, type Language } from '@/lib/i18n'
import type { Moment, Part } from './play-it-right'

/* TRAK-787 (Play It Right in Greek 1/4, index TRAK-786): Play It Right's content in the reader's language. The Greek is
   a file of its own, play-it-right.el.json, loaded only for someone reading Greek (it is large, and English readers
   never need it); scripts/play-it-right-data.mjs copies it to public/trainings for the old page. It fills in part by
   part: a part or moment with no Greek yet shows in English. Written once by us and shipped with Trak: nothing is
   translated while someone reads. */

/** What a moment says: everything but its id, part, week and kind. */
export type MomentWords = Pick<Moment, 'title' | 'panels' | 'q' | 'opts' | 'fb' | 'coach' | 'why' | 'tip' | 'next'>

export interface PlayItRightWords {
  /** Each part's name and line, by the part's id. */
  code: Record<string, { name: string; line: string }>
  /** Each moment's words, by the moment's id. */
  moments: Record<string, MomentWords>
}

const LOADERS: Partial<Record<Language, () => Promise<PlayItRightWords>>> = {
  el: () => import('./play-it-right.el.json').then(file => file.default as PlayItRightWords),
}

/** A part in these words, where they have it. */
export function shownPart(part: Part, words?: PlayItRightWords): Part {
  const own = words?.code[part.id]
  return own ? { ...part, name: own.name, line: own.line } : part
}

/** A moment in these words, where they have it. */
export function shownMoment(moment: Moment, words?: PlayItRightWords): Moment {
  const own = words?.moments[moment.id]
  return own ? { ...moment, ...own } : moment
}

/** The words for the language showing. Ready once they are in (English needs none); if they can't load, English. */
export function usePlayItRightWords() {
  const { language } = useLanguage()
  const load = LOADERS[language]
  const query = useQuery({ queryKey: ['play-it-right-words', language], queryFn: load ?? skipToken, staleTime: Infinity, gcTime: Infinity, retry: 1 })
  const words = load ? query.data : undefined
  return {
    ready: !load || !query.isPending,
    part: (part: Part) => shownPart(part, words),
    moment: (moment: Moment) => shownMoment(moment, words),
  }
}
