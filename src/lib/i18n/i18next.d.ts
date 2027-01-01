import 'i18next'
import type coachAssess from '@/locales/en/coachAssess.json'
import type coachHome from '@/locales/en/coachHome.json'
import type coachHowTrakWorks from '@/locales/en/coachHowTrakWorks.json'
import type coachMatches from '@/locales/en/coachMatches.json'
import type coachSchedule from '@/locales/en/coachSchedule.json'
import type coachSquad from '@/locales/en/coachSquad.json'
import type coachTasks from '@/locales/en/coachTasks.json'
import type coachTraining from '@/locales/en/coachTraining.json'
import type common from '@/locales/en/common.json'
import type consent from '@/locales/en/consent.json'
import type drillFit from '@/locales/en/drillFit.json'
import type drillKinds from '@/locales/en/drillKinds.json'
import type drills from '@/locales/en/drills.json'
import type events from '@/locales/en/events.json'
import type family from '@/locales/en/family.json'
import type badges from '@/locales/en/badges.json'
import type homework from '@/locales/en/homework.json'
import type howTrakWorks from '@/locales/en/howTrakWorks.json'
import type moments from '@/locales/en/moments.json'
import type nav from '@/locales/en/nav.json'
import type objectives from '@/locales/en/objectives.json'
import type parked from '@/locales/en/parked.json'
import type jobs from '@/locales/en/jobs.json'
import type jobSteps from '@/locales/en/jobSteps.json'
import type playItRight from '@/locales/en/playItRight.json'
import type reflection from '@/locales/en/reflection.json'
import type refusals from '@/locales/en/refusals.json'
import type seasonPlan from '@/locales/en/seasonPlan.json'
import type settings from '@/locales/en/settings.json'
import type signIn from '@/locales/en/signIn.json'

/* TRAK-406: t('area:key') is checked against the English files, so a typo or a
   removed word fails the type check rather than showing a key on screen. Each
   new area file in src/locales/en/ is added here too (a test checks). */
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    resources: {
      coachAssess: typeof coachAssess
      coachHome: typeof coachHome
      coachHowTrakWorks: typeof coachHowTrakWorks
      coachMatches: typeof coachMatches
      coachSchedule: typeof coachSchedule
      coachSquad: typeof coachSquad
      coachTasks: typeof coachTasks
      coachTraining: typeof coachTraining
      common: typeof common
      consent: typeof consent
      drillFit: typeof drillFit
      drillKinds: typeof drillKinds
      drills: typeof drills
      events: typeof events
      family: typeof family
      badges: typeof badges
      homework: typeof homework
      howTrakWorks: typeof howTrakWorks
      moments: typeof moments
      nav: typeof nav
      objectives: typeof objectives
      parked: typeof parked
      jobs: typeof jobs
      jobSteps: typeof jobSteps
      playItRight: typeof playItRight
      reflection: typeof reflection
      refusals: typeof refusals
      seasonPlan: typeof seasonPlan
      settings: typeof settings
      signIn: typeof signIn
    }
  }
}
