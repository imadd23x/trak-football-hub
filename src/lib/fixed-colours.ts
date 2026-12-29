import type { CSSProperties } from 'react'

/**
 * TRAK-189: the few colours that don't follow Trak's theme, in one place.
 * Everything else uses the role tokens (--t-* in src/index.css).
 */
/** WhatsApp's own green, on its share icon. */
export const WHATSAPP_GREEN = '#25D366'
/** Text on a WhatsApp-green button (TRAK-168's Share to WhatsApp after Cancel): black, 11:1. */
export const ON_WHATSAPP_GREEN = '#000000'
/** TRAK-264: the Library's tiles, headers and pictures sit on a library's colour (an assessment
 *  band's readable shade, lib/types.ts, which stays the same in every theme): white on it, 4.5:1 or more. */
export const ON_LIBRARY = '#FFFFFF'
/** The thin rings drawn on a library's colour. */
export const ON_LIBRARY_RING = 'rgb(255 255 255 / 0.3)'
/** A round button on a library's colour, and on its pale tint. */
export const ON_LIBRARY_BUTTON = 'rgb(0 0 0 / 0.22)'
export const ON_TINT_BUTTON = 'rgb(255 255 255 / 0.7)'
/** TRAK-334: a page's trail (CoachTrail) on a library's colour: white, as the header's own text, with ring-white chevrons. */
export const ON_COLOUR_TRAIL = { '--text-secondary': ON_LIBRARY, '--text-muted': ON_LIBRARY, '--accent-strong': ON_LIBRARY, '--border-strong': ON_LIBRARY_RING } as CSSProperties
/** TRAK-349: the hair on a player's drawn face (lib/player-face.ts), from the mockup. Hair is hair in every theme. */
export const HAIR_COLOURS = ['#1F1A17', '#3B2A1F', '#6B4428', '#A8763E', '#2B2B2B'] as const
/** TRAK-386: the Drill Library's pitch picture, from the 8 Nov mockup, and the markings of an opened match's (TRAK-1094).
 *  Grass is green and bibs are bibs in every theme:
 *  white for our team or the attackers, orange for the other team or the defenders, yellow for keepers, spare players,
 *  targets and cones. */
export const PITCH = {
  grass: '#1F6B38',
  main: '#FFFFFF',
  other: '#E8894A',
  extra: '#F5D44F',
  /** The dark ring round each player, ball and cone. */
  edge: '#1A2421',
  line: 'rgb(255 255 255 / 0.85)',
  faint: 'rgb(255 255 255 / 0.45)',
  area: 'rgb(255 255 255 / 0.07)',
  zone: 'rgb(255 255 255 / 0.16)',
  middle: 'rgb(255 255 255 / 0.14)',
} as const
/** TRAK-1048: the pitch of a match moment, from the mockup: a pitch is green in every theme, and you are the shirt badge's
 *  orange in every look, as its words say ("You wear orange"). */
export const MOMENT_PITCH = {
  grass: '#174938',
  stripe: 'rgb(143 189 139 / 0.09)',
  line: 'rgb(216 228 205 / 0.45)',
  shadow: 'rgb(8 30 24 / 0.46)',
  /** Your team, the other team, and the ring round each. */
  mate: '#F5F3E7',
  opponent: '#568E75',
  edge: '#FFFFFF',
  you: '#FF6B35',
  youEdge: '#FFDFB5',
  youGlow: 'rgb(255 107 53 / 0.25)',
  youInk: '#0F2E24',
  ballInk: '#122920',
} as const
/** TRAK-1091: a ball for a goal and a boot for an assist, from the mockup: a ball is white in every look. */
export const MATCH_MARK = { fill: '#FFFFFF', ink: '#143D30' } as const
/** TRAK-1050: the phone drawn on the welcome to a squad, from the mockup: its case and the word on it are the same in every
 *  look. What is on its screen follows the player's look. */
export const PREVIEW_PHONE = { case: '#0C241C', word: '#DFE8E1' } as const
/** TRAK-1018: Play It Right's pitch of stations, from the mockup: its grass, the boot colour of a station's name and the
 *  chalk of its words and ring (pitch-art/ draws with the same two). A pitch is green in every theme. Set on the pitch
 *  as variables, so its classes say var(--pitch-boot) and the like. */
export const STATION_PITCH = {
  '--pitch-grass': '#226848',
  '--pitch-boot': '#0f2e24',
  '--pitch-chalk': '#f4f8f1',
  /** Under a prop, under a station's count, and behind the chosen station. */
  '--pitch-shadow': 'rgb(15 46 36 / 0.35)',
  '--pitch-dark': 'rgb(15 46 36 / 0.9)',
  '--pitch-chosen': 'rgb(15 46 36 / 0.28)',
} as CSSProperties
/** TRAK-929 (19 Dec mockup): each kind's dot on the Drills tab and in its builder: Get ready brown, Technical slate, Skill
 *  green, Game related clay. (Were TRAK-387's three tiles, which left Drills.) The same in every theme. */
export const PRACTICE_KIND_COLOURS = { warmup: '#8C7457', technical: '#566F82', skill: '#2F7A55', game: '#9A5B3F' } as const
/** TRAK-847: the badge pins' own metal, the gold centre spot on a pitch pin and the sheen as an earned pin turns.
 *  Metal is metal in every theme. */
export const BADGE_METAL = { centre: '#F8E2B5', sheen: 'rgb(255 246 219 / 0.33)' } as const
/** TRAK-887: each premium pin's edge and back metal, as on Badges.pen's Premium page: bronze to start, silver, gold,
 *  and a set's own. */
export const BADGE_EDGE: Readonly<Record<string, string>> = Object.fromEntries(Object.entries({
  '#C48C61': 'kickoff about task1 report1',
  '#C3CED8': 'debut starts5 starts10 apps25 goal1 assist1 hat above3 homeaway hw10 obj3 train25 look3 pirten',
  '#D9B479': 'apps50 hw25 obj1 obj5 all4 up train50 mjan mfeb mmar mapr mmay mjun mjul maug msep moct mnov pirfirst pirbest pirweek pirweek5 pirtec pirtac pirphy piratt',
  '#C89B8B': 'hw1 hwweek hwall',
  '#E1B875': 'bday opener moved pos3 pos4',
  '#CBA477': 'train10 fullmonth ever',
  '#F0C57F': 'train100',
  '#D9AD87': 'look1 early choice always',
  '#CADEE7': 'mdec',
}).flatMap(([metal, ids]) => ids.split(' ').map(id => [id, metal])))
/** Reports colours (Imad, 18 Dec): a match result's square, light fills with dark letters (5.8:1 or more), the same in
 *  every theme. Before: the theme's success, warning and danger, dark green, amber-brown and dark red under white. */
export const RESULT_COLOURS = {
  W: { background: '#22C55E', color: '#052E16' },
  D: { background: '#EAB308', color: '#2E2400' },
  L: { background: '#F87171', color: '#450A0A' },
} as const
/** TRAK-929: "Over by 10 min" in the Drills tab's builder: a yellow fill with ink words (no amber, TRAK-900), the D square's. */
export const OVER_FILL = RESULT_COLOURS.D
