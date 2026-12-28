import type { AreaId } from './curriculum'

/* TRAK-1002 (Play It Right, new look 7/15, index TRAK-1011): each area's six stations, from the mockup signed off on
   25 Dec. Every topic sits under one. The name is playItRight:station.<id>. TRAK-1018: `art` is its prop (pitch-art/)
   and `at` its place on the pitch, across and down, in %. */

export const STATIONS = {
  tec: [
    { id: 'touch', art: 'balls', at: [50, 43], topics: ['tec01', 'tec05', 'tec06'] },
    { id: 'onTheBall', art: 'cones', at: [24, 17], topics: ['tec02', 'tec03', 'tec09'] },
    { id: 'passing', art: 'board', at: [24, 64], topics: ['tec04', 'tec07'] },
    { id: 'shooting', art: 'goal', at: [75, 17], topics: ['tec08', 'tec10'] },
    { id: 'duels', art: 'duel', at: [76, 63], topics: ['tec11', 'tec12'] },
    { id: 'goalkeeper', art: 'gloves', at: [50, 82], topics: ['tec13'] },
  ],
  tac: [
    { id: 'findSpace', art: 'tac0', at: [26, 17], topics: ['tac01', 'tac02', 'tac04'] },
    { id: 'keepTheBall', art: 'tac2', at: [74, 17], topics: ['tac03', 'tac05', 'tac13'] },
    { id: 'defendTogether', art: 'tac5', at: [50, 43], topics: ['tac08', 'tac09', 'tac10', 'tac11'] },
    { id: 'winItBack', art: 'tac3', at: [25, 63], topics: ['tac07', 'tac12', 'tac14'] },
    { id: 'buildFromTheBack', art: 'tac1', at: [75, 63], topics: ['tac06', 'tac15'] },
    { id: 'restarts', art: 'whistle', at: [50, 82], topics: ['tac16'] },
  ],
  phy: [
    { id: 'warmUp', art: 'roll', at: [25, 17], topics: ['phy01', 'phy07'] },
    { id: 'strength', art: 'mat', at: [75, 17], topics: ['phy02', 'phy03', 'phy04'] },
    { id: 'speedAndStamina', art: 'poles', at: [50, 43], topics: ['phy05', 'phy06'] },
    { id: 'sleepAndFood', art: 'bottle', at: [25, 63], topics: ['phy08', 'phy09', 'phy10'] },
    { id: 'restAndGrowing', art: 'ladder', at: [75, 63], topics: ['phy11', 'phy12'] },
    { id: 'stayingSafe', art: 'aid', at: [50, 82], topics: ['phy13', 'phy14', 'phy15'] },
  ],
  att: [
    { id: 'keepWorking', art: 'target', at: [25, 18], topics: ['att01', 'att02', 'att11'] },
    { id: 'coolHead', art: 'bench', at: [74, 23], topics: ['att04', 'att05', 'att06'] },
    { id: 'learning', art: 'clip', at: [27, 43], topics: ['att07', 'att08', 'att09'] },
    { id: 'team', art: 'band', at: [74, 52], topics: ['att03', 'att10', 'att14', 'att19'] },
    { id: 'fairPlay', art: 'whistle', at: [27, 73], topics: ['att13', 'att16', 'att18'] },
    { id: 'offThePitch', art: 'bagkit', at: [73, 82], topics: ['att12', 'att15', 'att17'] },
  ],
} as const satisfies Record<AreaId, readonly { id: string; art: string; at: readonly [number, number]; topics: readonly string[] }[]>

/** The station a topic sits under. */
export const stationOf = ({ id, area }: { id: string; area: AreaId }) =>
  STATIONS[area].find(station => (station.topics as readonly string[]).includes(id))?.id
