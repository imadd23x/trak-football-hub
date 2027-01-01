import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { ArrowLeft, ArrowRight, RotateCcw, Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { RowButton } from '@/components/trak/standard'
import { useFit } from '@/components/player/use-fit'
import type { FamilyReport } from '@/lib/player-report'
import type { ReportChapter } from '@/lib/report-chapters'
import { useTranslation } from '@/lib/i18n'
import { CHAPTERS, type ChapterProps } from './chapters'
import { Finish, FullReportButton } from './Finish'
import { Overview } from './Overview'
import { Progress } from './Progress'
import { useChapters } from './use-chapters'

/* TRAK-1077 (Player reports 4/12, index TRAK-1073): the story on a tablet and a laptop, in place of TRAK-823's long
   page. The same chapters, order and buttons as the phone (useChapters), told wide: across the top the report period
   and Focus mode, then the chapter rail (every chapter by number and name, this one marked, each a button). Then the
   chapter: its name in kit lettering and its next step (Back, the next chapter's name, Full report and See my card on
   the last) beside what it shows; Overview is the one card, its words and next step beside the jersey. In a tablet's
   pop-up, one under the other. Focus mode fills the screen with it; Exit focus mode and Escape step back out. The arrow
   keys turn it, as on a phone; there are no taps or swipes on the page. */

/** The chapters, by number and name, this one marked: a button each. */
function Rail({ chapters, i, onSelect }: { chapters: ReportChapter[]; i: number; onSelect: (n: number) => void }) {
  const { t } = useTranslation()
  return <nav aria-label={t('common:chapters')}>
    <ol aria-label={t('common:storyStep', { n: i + 1, total: chapters.length })} className="m-0 grid list-none gap-2 p-0"
      style={{ gridTemplateColumns: `repeat(${chapters.length}, minmax(0, 1fr))` }}>
      {chapters.map((c, n) => <li key={c.key} className="grid min-w-0">
        <RowButton aria-current={n === i ? 'step' : undefined} onClick={() => onSelect(n)}
          className="grid min-w-0 content-start gap-2 rounded-xl pb-1 text-left">
          <span aria-hidden="true" className={`h-1 rounded-full ${n === i ? 'bg-you' : n < i ? 'bg-ink' : 'bg-line'}`} />
          <span className="grid min-w-0">
            <span aria-hidden="true" className="text-caption text-ink-3">{String(n + 1).padStart(2, '0')}</span>
            <span className={`text-caption ${n === i ? 'font-medium text-ink' : 'text-ink-2'}`}>{c.label}</span>
          </span>
        </RowButton>
      </li>)}
    </ol>
  </nav>
}

/** The chapter's name, as big as its column allows (TRAK-1089's fit, for a long Greek word). */
function Lead({ label }: { label: string }) {
  const ref = useFit<HTMLHeadingElement>(undefined, label)
  return <h2 ref={ref} id="story-lead" className="m-0 min-w-0 font-kit kit-hero leading-[0.9] text-ink [&:lang(el)]:leading-[1.1]">{label}</h2>
}

export function WideStory({ one, at, setAt, columns, focus, onFocus, periods }: {
  one: FamilyReport; at: number; setAt: Dispatch<SetStateAction<number>>
  /** The chapter's name and next step beside it (a laptop, or focus mode on a tablet); else one under the other. */
  columns: boolean
  focus: boolean; onFocus: () => void
  /** The report period menu (ReportPeriods). */
  periods?: ReactNode
}) {
  const { t } = useTranslation()
  const { idp, chapters, i, chapter, go, replay, last } = useChapters(one, at, setAt)
  const Chapter = chapter && (CHAPTERS[chapter.key] as (props: ChapterProps) => ReactNode)
  const actions = chapter && <div className="grid gap-3">
    {last && <Finish one={one} from={chapter.key} side />}
    <div className="flex gap-3">
      {i > 0 && <Button variant="secondary" aria-label={t('common:storyBack')} onClick={() => go(-1)}><ArrowLeft size={18} aria-hidden="true" /></Button>}
      {/* TRAK-1081: on the last chapter, Replay story in the next step's place: back to Overview, nothing sent or saved again. */}
      {last ? <Button variant="ghost" className="flex-1" onClick={replay}><RotateCcw size={16} aria-hidden="true" />{t('common:replayStory')}</Button>
        : <Button className="flex-1" onClick={() => go(1)}>
          {i === 0 ? t('common:storyStart') : chapters[i + 1]!.label}<ArrowRight size={16} aria-hidden="true" />
        </Button>}
    </div>
  </div>
  // TRAK-1078: Progress leads with the area showing, not the chapter's name, so it lays out its own headline.
  const body = chapter && Chapter && (chapter.key === 'overview'
    ? columns ? <Overview one={one} actions={actions} /> : <div className="grid gap-6"><Overview one={one} />{actions}</div>
    : chapter.key === 'progress' ? <Progress one={one} chapter={chapter} idp={idp.on} actions={actions} columns={columns} />
    : columns ? <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-8">
      <div className="grid min-w-0 content-start gap-6"><Lead label={chapter.label} />{actions}</div>
      <Chapter one={one} chapter={chapter} idp={idp.on} headed />
    </div>
      : <div className="grid gap-6"><Lead label={chapter.label} /><Chapter one={one} chapter={chapter} idp={idp.on} headed />{actions}</div>)
  return <div className="grid content-start gap-6">
    <div className="flex flex-wrap items-center gap-3">
      {periods}
      {chapter && !last && <FullReportButton id={one.evaluation_id} from={chapter.key} />}
      <Button variant="secondary" className="ml-auto" data-focus-toggle="" onClick={onFocus}>
        {focus ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
        {focus ? t('common:exitFocusMode') : t('common:focusMode')}
      </Button>
    </div>
    {chapters.length > 0 && <Rail chapters={chapters} i={i} onSelect={setAt} />}
    <div key={chapter?.key} data-testid="story-body" data-chapter={chapter?.key} data-story-focus="" tabIndex={-1} aria-busy={!body}
      className="outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
      {body}
    </div>
  </div>
}
