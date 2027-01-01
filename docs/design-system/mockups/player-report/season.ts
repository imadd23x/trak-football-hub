// Fictional, player-visible snapshots. The match commentary, drills and replays are
// illustrative content for this concept. They are never inferred from live ratings.
export const playerLastName = 'Costa'
export const playerName = `Alex ${playerLastName}`
export const shirtNumber = 8
export type Band = 'Developing' | 'Steady' | 'Good' | 'Exceptional'
export const chapters = ['Overview', 'Progress', 'Matchdays', 'Training', 'Coach’s note', 'Up next']

type Area = {
  name: string
  line: string
  cue: string
  marks: Band[]
}
export type Game = {
  date: string
  team: 'Vale City' | 'Eastbank' | 'Hill Park'
  at: 'Home' | 'Away'
  score: [number, number]
  task?: string
  outcome?: string
  performance?: string
  moment: string
  move?: 'switch' | 'press' | 'turn' | 'pass'
}
export type Report = {
  month: string
  period: string
  lead: string
  overall: Band
  previous: Band
  days: string[]
  areas: Area[]
  games: Game[]
  sessions: [number, number]
  practices: [number, number]
  drill: string
  training: string
  objectives: { title: string, coach: string, you: string, tip: string }[]
  quote: string
  next: string
  focuses: { title: string, tip: string }[]
  homework: string
}
export const reports: Report[] = [{
  month: 'December', period: '26 Oct – 6 Dec 2026',
  lead: 'Six weeks of sharper turns, braver passes and seeing space before the ball even arrives.',
  overall: 'Good', previous: 'Steady', days: ['13 Sep', '25 Oct', '6 Dec'],
  areas: [
    { name: 'Tactical', line: 'You see it sooner.', cue: 'You’re looking over your shoulder before the pass arrives. Now you know when you can turn and when to play it back.', marks: ['Steady', 'Steady', 'Good'] },
    { name: 'Technical', line: 'A softer first touch.', cue: 'Your first touch is taking you away from pressure. Keep working on receiving with your left foot, too.', marks: ['Developing', 'Steady', 'Good'] },
    { name: 'Physical', line: 'Find your rhythm.', cue: 'Getting back into position got harder late in games. Start with short bursts and give yourself time to recover.', marks: ['Steady', 'Steady', 'Developing'] },
    { name: 'Attitude', line: 'You kept asking.', cue: 'Even after a pass went astray, you showed for the next one. That gave your teammates a way out of trouble.', marks: ['Steady', 'Good', 'Exceptional'] },
  ],
  games: [
    { team: 'Vale City', at: 'Home', date: '8 Nov', score: [2, 1], task: 'Find space between the lines', outcome: 'You did it', performance: 'Above expectations', move: 'switch', moment: 'You checked your shoulder, turned into space and switched play to the free winger. Three touches opened up the whole pitch.' },
    { team: 'Eastbank', at: 'Away', date: '22 Nov', score: [0, 0], task: 'Close down their holding midfielder', outcome: 'Partly done', performance: 'Met expectations', move: 'press', moment: 'Your pressure forced a pass back. Next time, start your run as the ball travels so you arrive a little earlier.' },
    { team: 'Hill Park', at: 'Home', date: '29 Nov', score: [1, 1], moment: 'You didn’t play in this match. The draw counts towards the team’s results. It doesn’t affect your rating.' },
  ],
  sessions: [5, 6], practices: [9, 12], drill: 'Wall passes with your left foot',
  training: 'Those extra touches gave you a way out of tight spaces.',
  objectives: [
    { title: 'Scan before you receive', coach: 'On track', you: 'Some progress', tip: 'Your coach spotted it against Vale City. What did you see before you turned?' },
    { title: 'Play forward on the half-turn', coach: 'Not yet', you: 'Some progress', tip: 'You’re opening your body in training. Try that same shape the next time a defender is close.' },
  ],
  quote: 'Alex, I loved how you kept asking for the ball against Vale City. You looked over your shoulder, saw the winger and trusted your pass. Keep being that brave.',
  next: '7 Dec 2026 – 17 Jan 2027',
  focuses: [
    { title: 'Scan before you receive', tip: 'Look over both shoulders as the ball travels. See if you can name the free player before your first touch.' },
    { title: 'Win the first header', tip: 'Watch the flight of the ball and get into position early. Call for it so your teammates know it’s yours.' },
  ],
  homework: 'Skipping for 3 rounds of 1 minute, 3 times a week.',
}, {
  month: 'October', period: '14 Sep – 25 Oct 2026',
  lead: 'You found your feet in midfield and started asking for the ball in tight spaces.',
  previous: 'Developing', overall: 'Steady', days: ['13 Sep', '25 Oct'],
  areas: [
    { name: 'Tactical', line: 'Make an angle.', cue: 'A few steps sideways gave your teammates a better passing option. Look over your shoulder before the ball arrives.', marks: ['Steady', 'Steady'] },
    { name: 'Technical', line: 'Both feet in play.', cue: 'You can take a short pass on either foot now. Keep practising longer passes with your left.', marks: ['Developing', 'Steady'] },
    { name: 'Physical', line: 'Ready to go again.', cue: 'You kept getting back to support the defence. Give yourself a short breather between runs.', marks: ['Steady', 'Steady'] },
    { name: 'Attitude', line: 'You spoke up.', cue: 'You called for the ball even with a defender on your back. Keep giving your team a clear option.', marks: ['Steady', 'Good'] },
  ],
  games: [
    { team: 'Hill Park', at: 'Away', date: '27 Sep', score: [1, 2], task: 'Offer a short pass', outcome: 'You did it', performance: 'Met expectations', move: 'pass', moment: 'Even after they scored, you kept moving into space to help the defenders play out. That took courage.' },
    { team: 'Eastbank', at: 'Home', date: '18 Oct', score: [3, 1], task: 'Turn into space', outcome: 'You did it', performance: 'Above expectations', move: 'turn', moment: 'You let the pass roll across you. One turn took their midfielder out of the game and put your striker through.' },
  ],
  sessions: [6, 7], practices: [7, 10], drill: 'First touch against a wall', training: 'Every session gave you another chance to open your body and take your first touch into space.',
  objectives: [
    { title: 'Scan before you receive', coach: 'Some progress', you: 'Some progress', tip: 'You’re doing it in the warm-up. Can you do it when a defender is tight to you?' },
    { title: 'Show for the short pass', coach: 'Met', you: 'On track', tip: 'Your coach saw you offer a way out under pressure against Hill Park.' },
  ],
  quote: 'Alex, that turn against Eastbank made me smile. You gave yourself room with one touch. Now try to spot the next pass before the ball even gets to you.',
  next: '26 Oct – 6 Dec 2026',
  focuses: [
    { title: 'Scan before you receive', tip: 'Check for a defender behind you before calling for the ball.' },
    { title: 'Play forward on the half-turn', tip: 'Stand side-on so you can see your teammate and the goal at the same time.' },
  ],
  homework: 'Left-foot wall passes for 5 minutes, twice a week.',
}]
