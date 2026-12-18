import { momentsOf, partById, PARTS, type Part } from '@/lib/library/play-it-right'

/* TRAK-893 (B1, mockup 18 Dec): Play It Right homework, sent from Tasks › New task. One homework is five "make the
   call" moments of one part (MVP Requirements); the database stores the five on the homework (TRAK-892). */

/** 4b: the five make-the-call moments after `latest` (the five sent last on that part), in plan order, going round to
 *  the part's first again after its last. Nothing sent yet: the part's first five. */
export function nextFive(part: string, latest?: string[] | null): string[] {
  const calls = momentsOf(partById(part)!).filter(moment => moment.type === 'mcq').map(moment => moment.id)
  const from = latest?.length ? calls.indexOf(latest[latest.length - 1]) + 1 : 0
  return Array.from({ length: 5 }, (_, i) => calls[(from + i) % calls.length]!)
}

const PREFIX = 'Play It Right: '

/** The database names the task "Play It Right: Match day" in English; here the part reads in the language showing. */
export function homeworkTitle(title: string, shown: (part: Part) => Part): string {
  const part = title.startsWith(PREFIX) ? PARTS.find(p => p.name === title.slice(PREFIX.length)) : undefined
  return part ? PREFIX + shown(part).name : title
}
