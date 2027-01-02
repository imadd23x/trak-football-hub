import { useId, type ReactElement } from 'react'
import { FileText } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { Jersey } from '@/components/player/Jersey'
import { useFit } from '@/components/player/use-fit'
import { bandOfScore, inStages, progressChange, ratingsOn, reportPeriod, type FamilyReport } from '@/lib/player-report'
import { useReportFocus } from '@/lib/report-focus'
import { useMySeason } from '@/lib/my-season'
import { usePlayerShirt } from '@/lib/player-shirt'
import { shownObjective } from '@/lib/objective-words'
import { lineWord } from '@/lib/position-words'
import { areasOf, stageColours } from '@/lib/rating-areas'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { PINE_BANDS } from '@/lib/types'
import { useTranslation } from '@/lib/i18n'
import { ChapterSticker, ReportCrest } from './ReportArt'

/* TRAK-1083 (Player reports 10/12, index TRAK-1073): See my card, on the story's last chapter, and the shirt badge in a
   wide masthead open this report's card over the story. Close (×, Escape) goes back to the same chapter, focus on what
   opened it. Reads nothing new until opened.
   TRAK-1117 (Report look 10/11, Tarek 1 Jan): the report mockup's "My player card": the jersey on a lime-and-mint panel
   with the academy's crest, the full name in capitals, the position and squad, the band this report gave each skill
   with its dot, the focus selected in Up next, if any, then the Full report. My card in the menu (ShirtCard) keeps the
   kit-lettered surname and number (TRAK-1106). No season counts: they are today's, not the period's. */

/** Each skill this report rated, in the radar's order: its name, its band (or U12 stage) and that band's dot colour. */
function skillsOf(one: FamilyReport) {
  const r = one.report
  const now = ratingsOn(r, r.report_day)
  if (!now) return []
  const stages = inStages(now)
  return areasOf(now).flatMap(key => {
    const change = progressChange(r, key), v = now[key]
    if (!change || typeof v !== 'number') return []
    const band = (stages ? stageColours(v) : bandOfScore(v)).word as keyof typeof PINE_BANDS
    return [{ key, word: change.now, colour: PINE_BANDS[band].color }]
  })
}

function CardBody({ one, onFullReport }: { one: FamilyReport; onFullReport: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const { user } = useAuth()
  const { focus } = useReportFocus(user?.id, one)
  const academy = useFamilyAcademy('player')
  const position = useMySeason().data?.position
  const shirt = usePlayerShirt(user?.id).data?.shirt
  const skills = skillsOf(one)
  const nameRef = useFit<HTMLHeadingElement>(undefined, one.report.player_name)
  const club = academy?.name ?? one.report.squad
  return <div className="grid gap-3 pb-2">
    <section aria-labelledby={`${id}-name`} className="isolate overflow-hidden rounded-2xl bg-report-pine text-report-paper">
      <div className="relative h-[clamp(148px,29dvh,268px)] overflow-hidden bg-[linear-gradient(123deg,rgb(var(--t-report-lime))_55%,color-mix(in_srgb,rgb(var(--t-report-lime))_85%,rgb(var(--t-report-pine)))_55%_67%,rgb(var(--t-report-mint))_67%)]">
        {club && <ReportCrest home name={club} logo={academy?.logo_url} className="absolute left-[5%] top-[8%] z-10 w-[10%] max-w-[42px]" />}
        <Jersey name={one.report.player_name} shirt={shirt} className="absolute left-[6%] top-[6%] h-[88%] w-[88%] drop-shadow-[0_4px_0_rgb(var(--t-report-deep)/0.27)]" />
      </div>
      <div className="p-5 text-center">
        {/* The whole name, wrapping at its spaces; a word too long for the line shrinks the name (TRAK-1089's fit), never splits. */}
        <h3 ref={nameRef} id={`${id}-name`} className="m-0 min-w-0 font-kit kit-card uppercase leading-[.99] tracking-[-.025em] [text-wrap:balance]">{one.report.player_name}</h3>
        <p className="m-0 mt-1 text-caption">{[position && lineWord(position), one.report.squad].filter(Boolean).join(' · ')}</p>
        {skills.length > 0 && <dl className="m-0 mt-3.5 grid grid-cols-2 gap-3 border-t border-report-paper/30 pt-3.5">
          {skills.map(s => <div key={s.key} className="flex min-w-0 flex-col">
            <dt className="mb-[3px] break-words text-meta">{t(ATTRIBUTE_WORD[s.key])}</dt>
            <dd className="m-0 flex min-w-0 items-center justify-center gap-2 text-body font-semibold tracking-[-.025em]">
              <i aria-hidden="true" className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1.4px_rgb(var(--t-report-paper))]" style={{ background: s.colour }} />
              <span className="min-w-0 break-words">{s.word}</span>
            </dd>
          </div>)}
        </dl>}
        {focus && <div className="mt-3.5 flex items-center gap-3 rounded-xl bg-report-paper/10 p-2.5 text-left">
          <ChapterSticker chapter="next" className="w-[34px] shrink-0" />
          <p className="m-0 grid min-w-0">
            <span className="mb-[3px] text-meta">{t('common:myNextFocus')}</span>
            <span className="break-words text-body font-semibold">{shownObjective(focus.title)}</span>
          </p>
        </div>}
      </div>
    </section>
    <Button className="w-full" onClick={onFullReport}>{t('common:fullReport')}<FileText size={18} aria-hidden="true" /></Button>
  </div>
}

/** `trigger`: See my card or the masthead's shirt badge. Radix gives focus back to it on close. `onFullReport`: the
 *  story's way to the Full report. */
export function ReportCard({ one, trigger, onFullReport }: { one: FamilyReport; trigger: ReactElement; onFullReport: () => void }) {
  const { t } = useTranslation()
  return <BottomSheet className="arc report-palette" trigger={trigger} overScreen narrow detents={[0.92]} title={t('common:myPlayerCard')}
    description={reportPeriod(one.report.period_from, one.report.report_day)} closeLabel={t('coachSchedule:close')}>
    <CardBody one={one} onFullReport={onFullReport} />
  </BottomSheet>
}
