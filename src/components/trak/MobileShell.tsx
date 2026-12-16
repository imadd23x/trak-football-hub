import { createContext, forwardRef, useContext, type ReactNode } from 'react'

/** TRAK-307 (Kostas, 29 Oct): ONE column for every page in a coach's menu (Home, Schedule, Squad, Games, Training,
 *  Settings, Library), Squad's and Games': on a tablet or a laptop the page takes the screen beside the menu, 32 px
 *  from each side, up to 1,280 px and centred (--wide-w in src/index.css, TRAK-840); a phone keeps the phone column. A menu page that
 *  isn't a MobileShell takes these classes itself. */
export const WIDE_COLUMN = 'mx-auto w-full trak-wide px-5 tablet:px-8'

/** TRAK-865 (Pen): a coach's one-column page (Home, Events, Matches, Training, Announcements, Tasks, Settings) is
 *  Pen's 720 px column on a laptop, centred beside the sidebar: the wide column, narrowed by .trak-one (--one-w in
 *  src/index.css). A phone and an upright tablet keep the wide column; two-pane pages (Squad's grid, the line-up, the
 *  season plan, Reports) keep it on a laptop too. */
export const ONE_COLUMN = `${WIDE_COLUMN} trak-one`

/** Every role's page. `width` (TRAK-199) matters only for a coach on a tablet or
 *  laptop: 'read' keeps a page of text or a form narrower, so lines stay readable;
 *  'wide' is every page in the coach's menu, and lists (TRAK-252, TRAK-307). */
const COLUMN = { page: 'mx-auto trak-page px-5', read: 'mx-auto trak-read px-5', wide: WIDE_COLUMN, one: ONE_COLUMN } as const

/** TRAK-782 (Dimos, 7 Dec): the player's frame on a laptop gives every tab My card's width, the wide page, instead of a
 *  phone-like column; PlayerFrame sets it beside its side menu. */
export const PagesWide = createContext(false)

export const MobileShell = forwardRef<HTMLDivElement, { children: ReactNode; width?: keyof typeof COLUMN }>(
  function MobileShell({ children, width = 'page' }, ref) {
    const column = useContext(PagesWide) && width === 'page' ? 'wide' : width
    return (
      <div ref={ref} className={`${COLUMN[column]} min-h-screen bg-ground pb-24`}>
        {children}
      </div>
    )
  },
)
