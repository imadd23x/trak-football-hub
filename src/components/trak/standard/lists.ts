import { CARD_EDGE } from './SectionCard'

/* TRAK-986: a list in a card whose rows aren't event rows (EventRow), such as a coach's matches and trainings. */
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
/** A list's panel (the <ul>) and a row in it (the link). The row's kind, a match or a training, is ROW_BAR in its colour. */
export const LIST = `grid divide-y divide-line/60 overflow-hidden ${CARD_EDGE}`
export const LIST_ROW = 'relative flex items-center justify-between gap-3 p-4 pl-7 transition-colors hover:bg-raised/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary'
export const ROW_BAR = 'absolute inset-y-4 left-3.5 w-[3px] rounded-sm'
/** "Show all 7" at a list heading's right, and the row under a list that opens its past ("Past matches 12 ›"). */
export const MORE = `rounded text-caption font-medium text-ink hover:underline ${FOCUS}`
export const PAST_ROW = `flex min-h-14 w-full items-center gap-2 ${CARD_EDGE} px-4 text-left text-body font-medium text-ink transition-colors hover:bg-raised/60 ${FOCUS}`
