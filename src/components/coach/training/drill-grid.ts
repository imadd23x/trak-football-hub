/** Drills' row (TRAK-935): five cards and Show all, two across on a phone; one line from a tablet up, sideways when it
 *  doesn't fit. */
export const SHELF_GRID = 'grid grid-cols-2 gap-2.5 tablet:-m-1 tablet:gap-4 tablet:overflow-x-auto tablet:p-1 tablet:[grid-template-columns:repeat(5,minmax(160px,1fr))_minmax(118px,.7fr)]'

/** Drill cards in a grid: two across on a phone, as many as fit on a laptop. */
export const CARD_GRID = 'grid grid-cols-2 gap-2.5 tablet:gap-3 tablet:[grid-template-columns:repeat(auto-fill,minmax(260px,1fr))]'

/** The pine panel a session is built in, and one of its two ways in (TRAK-929). */
export const PANEL = 'grid gap-5 rounded-[20px] bg-brand p-5 text-on-brand laptop:gap-[22px] laptop:px-7 laptop:py-[26px]'
export const START = 'flex items-center gap-3.5 rounded-2xl border border-on-brand/15 bg-on-brand/[.07] px-4 py-4 text-left laptop:px-[18px]'
