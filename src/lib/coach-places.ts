import { i18n } from '@/lib/i18n'

/* TRAK-259: where each coach page sits in the coach's frame (CoachFrame). */

export type CoachScreen = 'home' | 'calendar' | 'squad' | 'games' | 'training' | 'announcements' | 'sentTasks' | 'settings'

/** TRAK-418: the coach's own How Trak works (players and parents keep /how-it-works). */
export const COACH_HOW_PATH = '/coach/how-trak-works'

export const COACH_SCREEN_PATH: Record<CoachScreen, string> = {
  home: '/coach/home', calendar: '/coach/schedule', squad: '/coach/squad', games: '/coach/matches', training: '/coach/training',
  announcements: '/coach/announcements', sentTasks: '/coach/tasks', settings: '/settings',
}

/** Design rules A7b (Imad, 23 Dec): a page opened from a nav row's page (a match, a player, Drills) is an opened page.
 *  Its own next step is the one orange button there, so Create is white on it; on the nav rows' pages Create is orange.
 *  TRAK-992: Settings is an opened page too (its Save is the orange button). */
export const openedPage = (path: string) => {
  const page = path.replace(/\/+$/, '') || '/'
  return page === COACH_SCREEN_PATH.settings || !Object.values(COACH_SCREEN_PATH).includes(page)
}

/** Training › Past trainings: where the old log's Sessions history and session pages send old links (TRAK-426, TRAK-783). */
export const PAST_TRAININGS_PATH = `${COACH_SCREEN_PATH.training}/past`

type PlaceName = 'home' | 'events' | 'player' | 'squad' | 'matches' | 'drills' | 'training' | 'settings'
  | 'howTrakWorks' | 'feedback' | 'assess' | 'announcements' | 'sentTasks' | 'evaluation' | 'seasonPlan'

/** Which nav row a path belongs to, and the name in the laptop's top bar (its word in nav.json, TRAK-406). */
const PLACES: [prefix: string, screen: CoachScreen | null, title: PlaceName][] = [
  ['/coach/home', 'home', 'home'],
  ['/coach/schedule', 'calendar', 'events'], // TRAK-255; TRAK-449: the page is called Events, its address stays
  ['/coach/events', 'calendar', 'events'], // TRAK-689: an event's own page, in Events
  ['/coach/squad/player', 'squad', 'player'], // TRAK-351: a player's own page, in Squad
  ['/coach/squad', 'squad', 'squad'],
  ['/coach/matches', 'games', 'matches'], // TRAK-283: Games home and each game's page
  ['/coach/training/drills', 'training', 'drills'], // TRAK-367: so a page opened from Drills doesn't read Training / Training
  ['/coach/training', 'training', 'training'], // TRAK-294: Training home, its drills and plans
  ['/settings', 'settings', 'settings'],
  // TRAK-418: the coach's How Trak works, opened from Settings.
  ['/coach/how-trak-works', 'settings', 'howTrakWorks'],
  ['/coach/feedback', null, 'feedback'],
  ['/coach/assess', null, 'assess'],
  // TRAK-602: opened from "+", like Assess player. TRAK-670 (Kostas, 2 Dec): and from its own row in the menu.
  ['/coach/announcements', 'announcements', 'announcements'],
  // TRAK-670 (Kostas, 2 Dec): every task the coach sent, and who answered, from its own row in the menu.
  // TRAK-793 (Kostas, 10 Dec): called Tasks, with the New task form on top; was /coach/sent-tasks.
  ['/coach/tasks', 'sentTasks', 'sentTasks'],
  // TRAK-364: the squad's evaluation opens from Home's Needs you.
  ['/coach/evaluation', 'home', 'evaluation'],
  // TRAK-433: the season plan opens from the same place on Home, so Home stays marked on it too.
  ['/coach/season-plan', 'home', 'seasonPlan'],
]

/** TRAK-797 (Kostas, 12 Dec): pages whose steps have their own address (the season plan's four, TRAK-352, and its edit
 *  pages). A step is the same page, as a ?tab= or ?step= is (TRAK-334), so moving through them adds nothing to the
 *  trail: Share read "Home / Season plan / Season plan / Season plan / Season plan". */
const STEPPED_PAGES = ['/coach/season-plan']
const within = (path: string, page: string) => path === page || path.startsWith(`${page}/`)

/** Whether two paths are the same coach page: the same address, or two steps of one stepped page. */
export const samePage = (a: string, b: string) => a === b || STEPPED_PAGES.some(page => within(a, page) && within(b, page))

export function placeOf(path: string): { screen: CoachScreen | null; title: string } {
  const hit = PLACES.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`))
  // In the language showing; a screen that shows it re-renders when the language changes (useTranslation).
  return hit ? { screen: hit[1], title: i18n.t(`nav:${hit[2]}`) } : { screen: null, title: i18n.t('nav:trak') }
}

/** TRAK-334: the nav row a page sits under, as the first crumb of its trail when nothing came before it (a link from
 *  outside, a refresh). Assess and Feedback sit under none, so they go Home. */
export function tabOf(path: string): { label: string; href: string } {
  const href = COACH_SCREEN_PATH[placeOf(path).screen ?? 'home']
  return { label: placeOf(href).title, href }
}

/** Pages with no bottom bar on a phone before (TRAK-254's `sideMenuOnly`) keep none: their own actions sit at the bottom,
 *  and Back leaves them. The manual and a player's page. (The old log's Add and Edit session went in TRAK-783.)
 *  TRAK-907: a player's report, whose Preview and Done sit at the bottom. TRAK-992: Settings has the bar, as in its
 *  mockup: its save bar sits under the field now, not at the bottom. */
export const BARLESS = /^\/coach\/(how-trak-works|assess|squad\/player\/.+|evaluation\/.+)$/
