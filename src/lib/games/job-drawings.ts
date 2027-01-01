import { MOMENT_PITCHES, type MomentPitch } from '@/lib/match-moments'
import { jobKey, type JobKey } from './job-words'

/* TRAK-1104 (decided in TRAK-1086, Tarek 1 Jan 2027): each ready-made job as one drawing, on the player's own match
   ticket, labelled as an illustration and never as his match. Drawn as the joining moments are (TRAK-1048): where a
   moment already shows the job's idea it is that drawing; two jobs have their own. The steps are in jobSteps.json. */

export const JOB_PITCHES: Record<JobKey, MomentPitch> = {
  gk1: MOMENT_PITCHES.libGoalkeeper0, // come out early and clear it
  gk2: MOMENT_PITCHES.libGoalkeeper1, // the free defender
  gk3: MOMENT_PITCHES.libGoalkeeper3, // claim it, calling early
  def1: MOMENT_PITCHES.libDefender5, // steer the winger to the touchline
  def2: MOMENT_PITCHES.libDefender3, // call the deep teammate up
  def3: MOMENT_PITCHES.libDefender0, // step in while it's loose
  def4: MOMENT_PITCHES.libDefender2, // outside them, up the wing
  // Our goal at the top: in front of the back four, across the pass into their striker.
  mid1: { you: [128, 94], mates: [[92, 60], [144, 56], [200, 56], [252, 60]], opponents: [[120, 160], [214, 82], [292, 124]], ball: [128, 150], pass: 'M60 168 112 158', move: 'M146 100 Q160 106 170 114' },
  mid2: MOMENT_PITCHES.libMidfielder1, // open up towards the space
  mid3: MOMENT_PITCHES.libMidfielder0, // close down the ball
  // Their goal at the top: the ball goes wide, then a late run into the space the defenders leave.
  mid4: { you: [190, 124], mates: [[300, 78], [146, 34], [92, 124]], opponents: [[176, 30], [220, 36], [118, 44], [262, 90]], ball: [292, 84], pass: 'M236 150 286 92', move: 'M188 110 Q182 84 176 56' },
  att1: MOMENT_PITCHES.libAttacker0, // press as the ball gets away
  att2: MOMENT_PITCHES.libAttacker3, // across them to the near post
  att3: MOMENT_PITCHES.libAttacker2, // while it's one on one
  att4: MOMENT_PITCHES.libAttacker1, // drop into the gap
}

/** Reports sent before the drawings came show none: a sent report never changes (TRAK-528). Set at or after the moment
 *  TRAK-1104 went live, never before it. */
export const JOB_DRAWINGS_FROM = '2027-01-02T00:00:00Z'

/** The ready-made job a match ticket draws, from its saved words in any language and when the report was sent; null for
 *  a coach's own words, no job, or a report sent before the drawings. */
export const drawnJob = (job: string | null | undefined, sentAt: string | null | undefined): JobKey | null =>
  sentAt && Date.parse(sentAt) >= Date.parse(JOB_DRAWINGS_FROM) ? jobKey(job) : null
