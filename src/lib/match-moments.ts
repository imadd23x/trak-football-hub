import { objectiveKey } from '@/lib/objective-words'
import type moments from '@/locales/en/moments.json'

/* TRAK-1048 (Player onboarding 4/11): an idea a player chooses on joining, as one moment in a match: a question, a good
   choice and another, the reason, and the cue to take to training. The words are in moments.json by the ready-made
   objective's own key; here is the drawing of each. */

export type MomentKey = keyof typeof moments
export type Decision = 'good' | 'other'

type Place = [x: number, y: number]
/** On a pitch 344 wide and 190 high, the goal at the top. `pass` is the ball's way so far; `move` is the good choice, a run
 *  or a pass, as the path of a line. */
export type MomentPitch = { you: Place; opponents: Place[]; mates: Place[]; ball: Place; pass?: string; move: string }

export const MOMENT_PITCHES: Record<MomentKey, MomentPitch> = {
  libGoalkeeper0: { you: [172, 44], opponents: [[252, 118], [146, 160], [82, 146]], mates: [[98, 120], [202, 134], [284, 132]], ball: [198, 88], pass: 'M156 146 190 98', move: 'M182 61 192 76' },
  libGoalkeeper1: { you: [171, 26], opponents: [[115, 98], [62, 144], [187, 147]], mates: [[97, 94], [266, 93], [152, 129]], ball: [181, 38], move: 'M191 44 251 84' },
  libGoalkeeper2: { you: [158, 32], opponents: [[104, 32], [124, 50], [234, 34], [196, 86]], mates: [[84, 82], [238, 96], [302, 92]], ball: [173, 38], move: 'M182 42 Q262 66 304 124' },
  libGoalkeeper3: { you: [173, 25], opponents: [[261, 78], [132, 76], [229, 113]], mates: [[202, 73], [158, 63], [109, 96]], ball: [217, 52], pass: 'M245 69 223 55', move: 'M188 32 208 48' },
  libDefender0: { you: [163, 94], opponents: [[154, 152], [264, 129], [229, 68]], mates: [[87, 91], [172, 46], [42, 140]], ball: [155, 127], move: 'M160 110 156 120' },
  libDefender1: { you: [98, 60], opponents: [[59, 98], [166, 78], [262, 108]], mates: [[48, 31], [152, 140], [277, 56]], ball: [104, 74], move: 'M111 80 141 128' },
  libDefender2: { you: [302, 142], opponents: [[226, 82], [158, 58], [118, 96]], mates: [[244, 102], [190, 146], [148, 34]], ball: [234, 94], pass: 'M296 96 260 101', move: 'M309 124 Q318 84 306 44' },
  libDefender3: { you: [152, 104], opponents: [[123, 140], [282, 118], [214, 153]], mates: [[55, 104], [235, 105], [290, 60]], ball: [222, 166], move: 'M289 75 289 105' },
  libDefender4: { you: [140, 52], opponents: [[115, 73], [42, 96], [235, 52]], mates: [[175, 22], [201, 61], [83, 106]], ball: [54, 88], move: 'M126 44 Q99 38 112 59' },
  libDefender5: { you: [267, 65], opponents: [[246, 124], [303, 155], [93, 64]], mates: [[196, 45], [145, 94], [45, 109]], ball: [250, 111], move: 'M257 83 Q274 100 302 105' },
  libMidfielder0: { you: [154, 114], opponents: [[130, 69], [272, 99], [239, 44]], mates: [[142, 160], [246, 131], [43, 116]], ball: [131, 82], move: 'M148 102 137 88' },
  libMidfielder1: { you: [173, 107], opponents: [[121, 78], [55, 111], [274, 70]], mates: [[90, 148], [247, 42], [297, 139]], ball: [105, 143], pass: 'M116 137 154 117', move: 'M188 99 Q203 83 223 81' },
  libMidfielder2: { you: [111, 123], opponents: [[58, 93], [94, 60], [141, 85], [253, 145]], mates: [[287, 63], [60, 52], [211, 150]], ball: [126, 127], move: 'M130 118 Q203 64 271 65' },
  libMidfielder3: { you: [173, 107], opponents: [[159, 67], [55, 111], [266, 70]], mates: [[90, 148], [225, 42], [297, 139]], ball: [105, 143], pass: 'M116 137 154 117', move: 'M149 98 Q132 87 145 74' },
  libAttacker0: { you: [134, 105], opponents: [[148, 49], [245, 55], [50, 136]], mates: [[168, 162], [233, 116], [77, 95]], ball: [167, 76], move: 'M147 95 159 83' },
  libAttacker1: { you: [138, 61], opponents: [[113, 52], [213, 53], [90, 128], [234, 138]], mates: [[165, 155], [294, 107], [45, 89]], ball: [162, 142], move: 'M143 77 Q156 93 176 102' },
  libAttacker2: { you: [238, 97], opponents: [[248, 58], [169, 96], [81, 79]], mates: [[302, 137], [185, 43], [86, 141]], ball: [247, 86], move: 'M257 85 Q277 70 271 44' },
  libAttacker3: { you: [166, 82], opponents: [[176, 52], [242, 66], [112, 44]], mates: [[302, 52], [104, 92], [232, 122]], ball: [291, 46], move: 'M182 76 Q212 62 202 30' },
  libAttacker5: { you: [234, 81], opponents: [[195, 70], [269, 72], [65, 79]], mates: [[121, 134], [277, 157], [66, 42]], ball: [134, 126], move: 'M230 64 Q226 53 215 35' },
}

/** The moment of an idea, from its title in any language; none for an idea without one. */
export const momentOf = (title: string): MomentKey | undefined => {
  const key = objectiveKey(title)
  return key && key in MOMENT_PITCHES ? key as MomentKey : undefined
}
