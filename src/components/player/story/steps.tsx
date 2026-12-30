import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { NextObjectives, ReportHomework, nextDates, readerOf } from '@/components/player/ReportIdp'
import type { FamilyReport } from '@/lib/player-report'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { CARD } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-733's steps, moved out of ReportStory.tsx by TRAK-1076 (Player reports 3/12) unchanged, so each chapter module
   in story/ can show them until its own chapter lands. See ReportStory.tsx for their history. */

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
const dayOf = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: dateLocale() })

export function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-title font-medium leading-tight text-ink">{children}</h2>
}

function Heading({ id, big, children }: { id: string; big: boolean; children: ReactNode }) {
  return big ? <StepHeading><span id={id}>{children}</span></StepHeading> : <h2 id={id} className={`m-0 ${SECTION_LABEL}`}>{children}</h2>
}

/** TRAK-823: the next period's objectives, with its dates. */
export function Next({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-next" data-story="next" className="grid content-start gap-4">
    <Heading id="story-next" big={heading}>{t('common:nextObjectives')}</Heading>
    <p className="m-0 text-caption text-ink-3">{nextDates(one.report)}</p>
    <div className={CARD}>
      <NextObjectives report={one.report} reader={readerOf('player', one.report.player_name, one.coachName)} />
    </div>
  </section>
}

/** TRAK-827: the homework given with the report. */
export function Homework({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-homework" data-story="homework" className="grid content-start gap-4">
    <Heading id="story-homework" big={heading}>{t('common:homework')}</Heading>
    <div className={CARD}><ReportHomework report={one.report} /></div>
  </section>
}

function CoachSaid({ one, big }: { one: FamilyReport; big: boolean }) {
  const { t } = useTranslation()
  const name = one.coachName?.trim()
  return <div className={big ? 'grid gap-4' : `grid gap-3 ${CARD}`}>
    {name && <p className="m-0 flex items-center gap-3 text-body font-medium text-ink">
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-line bg-raised text-note text-ink-2">{initials(name)}</span>
      {t('common:coachNamed', { name })}
    </p>}
    <p className={`m-0 whitespace-pre-line break-words text-ink ${big ? 'text-card leading-snug' : 'text-body'}`}>{one.note.trim()}</p>
  </div>
}

/** 4: the coach's message. */
export function Coach({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-coach" data-story="coach" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-coach">{t('common:fromYourCoach')}</span></StepHeading>
      : <h2 id="story-coach" className={`m-0 ${SECTION_LABEL}`}>{t('common:fromYourCoach')}</h2>}
    <CoachSaid one={one} big={heading} />
  </section>
}
