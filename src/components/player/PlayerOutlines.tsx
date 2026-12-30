import type { ReactNode } from 'react'
import { Bone, BoneEvents, BoneRows, BoneSection, BoneText, Outline } from '@/components/trak/Outline'
import { BoneWeek } from '@/components/trak/FamilyOutlines'
import { FamilyPageOutline } from '@/components/trak/FamilyPage'
import { useTranslation } from '@/lib/i18n'
import { bestRound, type Topic } from '@/lib/library/curriculum'
import { cn } from '@/lib/utils'
import { ART } from '@/components/player/play-it-right/round'
import { Foot, LessonBar, LessonBody } from '@/components/player/play-it-right/LessonScreen'
import { WelcomeShell } from '@/components/player/joining/WelcomeShell'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: each page of the player's frame as its own outline (Arriving, Outline.tsx), in the page's own grid: the
   cards, headings and rows where the real ones land. What a page always shows (Development's tabs, a way back) isn't
   here: it's there from the start. */

const PAGE = 'grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:gap-8'
const LINES = 'divide-y divide-line overflow-hidden'

function PageOutline({ className, children }: { className?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className={cn(PAGE, className)}>{children}</Outline>
}

/** An objective's path: its four steps, then its word. */
const Path = () => <span className="grid gap-1.5"><Bone className="h-1.5 w-full" /><BoneText className="w-28 text-caption" /></span>
/** A count in kit lettering over or under its word. */
const Count = ({ row = false }: { row?: boolean }) => <Bone className={row ? 'h-[25px] w-14 laptop:h-[29px]' : 'h-11 w-9'} />

/** TRAK-1020: Home's Play It Right card, the art over its words on a phone and beside them on a laptop. As tall with
 *  the week finished and while it loads. */
export const HOME_PLAY = `grid overflow-hidden laptop:grid-cols-2 ${CARD_EDGE}`
export const HOME_PLAY_ART = 'relative block h-[184px] laptop:h-full'
export const HOME_PLAY_WORDS = 'grid min-h-[220px] content-center gap-3 p-5 laptop:min-h-[244px] laptop:p-6'
export function HomePlayOutline({ picture = true }: { picture?: boolean }) {
  return <div aria-hidden="true" className={cn(HOME_PLAY, !picture && 'laptop:grid-cols-1')}>
    {picture && <Bone className={cn('rounded-none', HOME_PLAY_ART)} />}
    <div className={HOME_PLAY_WORDS}>
      <span className="grid gap-1"><BoneText className="w-32 text-caption" /><BoneText className="w-44 text-heading" /></span>
      <Bone className="h-14 rounded-xl" /><Bone className="h-11 w-20 rounded-full" />
    </div>
  </div>
}

/** Home: what's next on its photo, Play It Right, From Coach, Working on, the badges, the season's four counts. */
export function HomeOutline() {
  return <PageOutline className="laptop:gap-6 laptop:pt-6">
    <div className={cn(CARD_EDGE, 'flex min-h-[336px] flex-col justify-between gap-4 p-5 laptop:min-h-[288px] laptop:p-6')}>
      <Bone className="h-[22px] w-14 self-end rounded-full" />
      <div className="grid justify-items-start gap-1">
        <BoneText className="w-20 text-caption" />
        {/* The day and the start: a line each on a phone. */}
        <Bone className="my-1 h-[132px] w-44 rounded-xl laptop:h-[71px] laptop:w-80" />
        <BoneText className="w-48 text-card" />
        <span className="mt-3 flex gap-2"><Bone className="h-11 w-32 rounded-full" /><Bone className="h-11 w-36 rounded-full" /></span>
      </div>
    </div>
    <BoneSection link><HomePlayOutline /></BoneSection>
    <BoneSection><div className={cn(LINES, CARD_EDGE)}>
      {[0, 1].map(i => <div key={i} className="flex items-center gap-4 p-4 tablet:px-5"><Bone className="size-16 flex-none rounded-xl" />
        <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className="w-32 text-heading" /><BoneText className="w-24 text-caption" /></span><Bone className="h-11 w-20 flex-none rounded-full" /></div>)}
    </div></BoneSection>
    <BoneSection link><div className={cn(LINES, CARD_EDGE)}>
      {[0, 1].map(i => <div key={i} className="grid gap-3 px-5 py-4"><BoneText className={cn('text-body', i ? 'w-44' : 'w-52')} /><Path /></div>)}
    </div></BoneSection>
    <BoneSection link><div className={cn('flex items-center gap-1.5 px-5 py-3', CARD_EDGE)}>
      {[0, 1, 2, 3].map(i => <Bone key={i} className="size-10 rounded-full" />)}</div></BoneSection>
    <BoneSection link><div className={cn('grid grid-cols-2 gap-[5px] p-[5px] tablet:grid-cols-4', CARD_EDGE)}>
      {[0, 1, 2, 3].map(i => <span key={i} className="grid justify-items-center gap-1 rounded-[var(--radius-menu-item)] px-3 py-4"><Count /><BoneText className="w-16 text-caption" /></span>)}
    </div></BoneSection>
  </PageOutline>
}

/** Events: the week, Coming up, then the row to the calendar. */
export function EventsOutline() {
  return <PageOutline className="laptop:pt-6">
    <BoneWeek />
    <BoneSection><BoneEvents rows={5} end="button" /></BoneSection>
    <div className={cn('flex min-h-[52px] items-center gap-3 px-5 py-3', CARD_EDGE)}><Bone className="size-[18px]" /><BoneText className="w-36 text-body" /></div>
  </PageOutline>
}

/** Development, Objectives: yours, each a card with its path and answers, then the squad's. */
export function ObjectivesOutline() {
  return <PageOutline>
    <BoneSection>{[2, 1].map(answers => <div key={answers} className={cn(CARD, 'grid gap-4')}>
      <BoneText className="w-52 text-heading" /><Path />
      <span className="grid gap-2 border-t border-line pt-4">{Array.from({ length: answers }, (_, i) => <BoneText key={i} className="w-48 text-caption" />)}</span>
    </div>)}</BoneSection>
    <BoneSection><div className={cn(LINES, CARD_EDGE)}>
      {[0, 1].map(i => <span key={i} className="grid gap-1 px-5 py-4"><BoneText className={cn('text-body', i ? 'w-40' : 'w-56')} /><BoneText className="w-44 text-caption" /></span>)}
    </div></BoneSection>
  </PageOutline>
}

/** Development, Reports: the reports sent, newest first. */
export function ReportsOutline() {
  return <PageOutline><BoneSection><BoneRows rows={3} picture /></BoneSection></PageOutline>
}

/** TRAK-1018: an area's stations on their pitch, over a station's topics on a phone and beside them on a laptop. */
export const PITCH_CARD = 'grid overflow-hidden laptop:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]'
export const PITCH_SHAPE = 'aspect-[540/720] laptop:aspect-[540/640]'

/** Development, Play It Right: this week's card (the art, its name, the ball bar, four topics), then an area's pitch and
 *  a station's topics. */
export function PlayItRightOutline() {
  return <PageOutline>
    <div className={cn(CARD_EDGE, TOPIC_CARD)}>
      <Bone className={cn('rounded-none', TOPIC_ART)} />
      <div className="grid content-center gap-4 pb-2 pt-5 laptop:py-6">
        <div className="flex items-end justify-between gap-3 px-5 laptop:px-6"><Bone className="h-11 w-40" /><BoneText className="w-12 text-caption" /></div>
        <div className="px-5 laptop:px-6"><Bone className="h-14 w-full rounded-xl" /></div>
        <TopicRows rows={4} />
      </div>
    </div>
    <BoneSection>
      <Bone className="h-11 w-full rounded-full laptop:w-96" />
      <div className={cn(CARD_EDGE, PITCH_CARD)}>
        <Bone className={cn('rounded-none', PITCH_SHAPE)} />
        <div className="self-start pb-2 pt-5 laptop:pt-6"><BoneText className="mx-5 mb-1 w-32 text-heading laptop:mx-6" /><TopicRows rows={3} /></div>
      </div>
    </BoneSection>
  </PageOutline>
}

const TopicRows = ({ rows }: { rows: number }) => <div className="divide-y divide-line">{Array.from({ length: rows }, (_, i) =>
  <div key={i} className="flex items-center gap-3 px-5 py-2.5 laptop:px-6"><Bone className="size-6 flex-none rounded-full" />
    <span className="grid min-w-0 flex-1"><BoneText className={cn('text-body', i % 2 ? 'w-32' : 'w-40')} /><BoneText className="w-20 text-caption" /></span></div>)}</div>

/** TRAK-1017: a topic's card, the art over its words on a phone and beside them on a laptop. */
export const TOPIC_CARD = 'grid overflow-hidden laptop:grid-cols-2'
export const TOPIC_ART = 'h-[230px] laptop:h-auto laptop:min-h-[400px]'

/** TRAK-1019: a topic's Beat your best card. */
export const BestOutline = () => <Bone className="h-[86px] rounded-2xl laptop:h-[94px]" />

/** A topic's page: its card (the art, the area, the name, the idea, why, Play), then what good looks like. TRAK-1042:
 *  once it's known which topic, its own lines, what to be careful of and Beat your best, where it has them. */
export function TopicOutline({ topic }: { topic?: Topic }) {
  return <PageOutline className="pb-0 laptop:gap-6">
    <div className={cn(CARD_EDGE, TOPIC_CARD)}>
      <Bone className={cn('rounded-none', TOPIC_ART)} />
      <div className="grid content-center gap-4 p-5 laptop:p-6">
        <span className="grid gap-2"><BoneText className="min-h-[22px] w-20 text-caption" /><Bone className="h-11 w-52" /></span>
        <span className="grid"><BoneText className="w-full text-heading leading-snug" /><BoneText className="w-1/2 text-heading leading-snug laptop:hidden" /></span>
        <span className="grid"><BoneText className="w-full text-body leading-snug" /><BoneText className="w-2/3 text-body leading-snug" /></span>
        <Bone className="h-12 w-full rounded-full laptop:w-40" />
      </div>
    </div>
    <BoneSection><div className={cn(CARD, 'grid gap-3')}>
      {['w-56', 'w-40', 'w-64', 'w-48'].slice(0, topic?.good.length ?? 3).map(width => <span key={width} className="flex items-center gap-3"><Bone className="size-[18px] flex-none rounded-full" /><BoneText className={cn('text-body leading-snug', width)} /></span>)}
    </div></BoneSection>
    {topic?.care && <Bone className="h-[50px] rounded-2xl" />}
    {topic && bestRound(topic) && <BoneSection><BestOutline /></BoneSection>}
  </PageOutline>
}

/** A topic's lesson, under its × (TRAK-1016): the ball bar, then a round's name, what's happening, the question, the answers. */
export function LessonOutline() {
  const { t } = useTranslation()
  return <>
    <LessonBar><Bone className="h-14 w-full rounded-xl" /></LessonBar>
    <LessonBody><Outline label={t('common:loading')} className="grid gap-5">
      <Bone className="h-11 w-60" />
      <span className="grid"><BoneText className="w-full text-body leading-snug" /><BoneText className="w-2/3 text-body leading-snug" /></span>
      <BoneText className="w-52 text-heading" />
      <span className="grid gap-2">{[0, 1, 2].map(i => <Bone key={i} className="h-12 w-full rounded-2xl" />)}</span>
    </Outline></LessonBody>
  </>
}

/** Matches: the squad's season, the next one, then those played. */
export function MatchesOutline() {
  return <PageOutline>
    <BoneSection><div className={cn(CARD, 'grid gap-4')}>
      <span className="grid grid-cols-3 gap-3">{[0, 1, 2].map(i => <span key={i} className="grid justify-items-center"><Count /><BoneText className="w-12 text-caption" /></span>)}</span>
      <span className="flex items-center justify-between gap-3 border-t border-line pt-4"><BoneText className="w-16 text-caption" />
        <span className="flex gap-1.5">{[0, 1, 2].map(i => <Bone key={i} className="size-7 rounded-md" />)}</span></span>
    </div></BoneSection>
    <BoneSection><BoneEvents rows={1} end="button" /></BoneSection>
    <BoneSection><div className={cn(LINES, CARD_EDGE)}>{[0, 1, 2, 3].map(i => <div key={i} className="grid gap-2 px-4 py-3.5 laptop:px-5">
      <span className="flex items-center gap-3"><span className="w-[4.75rem] flex-none"><Count row /></span>
        <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className={cn('text-body', i % 2 ? 'w-32' : 'w-40')} /><BoneText className="w-28 text-caption" /></span></span>
      <BoneText className="w-48 text-caption" />
    </div>)}</div></BoneSection>
  </PageOutline>
}

/** Stats: the level, the season so far as four tiles, the jobs, the trainings, then this season's columns. */
export function StatsOutline() {
  return <PageOutline>
    <div className={cn(CARD, 'grid gap-3')}>
      <BoneText className="w-20 text-caption" /><Bone className="h-[75px] w-56 rounded-xl" /><BoneText className="w-44 text-body" /><Bone className="h-1.5 w-full" />
    </div>
    <BoneSection><div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map(i =>
      <span key={i} className={cn(CARD, 'grid justify-items-center gap-2')}><Count /><BoneText className="w-24 text-caption" /></span>)}</div></BoneSection>
    <BoneSection><div className={cn(CARD, 'grid gap-4')}>
      <span className="flex items-center justify-between"><BoneText className="w-36 text-body" /><Count row /></span>
      <span className="grid grid-cols-3 gap-1.5">{[0, 1, 2].map(i => <Bone key={i} className="h-7" />)}</span>
      <BoneText className="w-52 text-caption" />
      <span className="flex items-center justify-between border-t border-line pt-4"><BoneText className="w-44 text-body" /><Count row /></span>
    </div></BoneSection>
    <div className={cn('flex items-center justify-between px-5 py-4 laptop:px-6', CARD_EDGE)}><BoneText className="w-36 text-body" /><Count row /></div>
    <BoneSection><div className={cn(CARD, 'grid gap-4')}>
      <span className="grid grid-cols-4 items-end gap-1.5 laptop:gap-3">{['h-14', 'h-14', 'h-20', 'h-24'].map((height, i) =>
        <span key={i} className="grid justify-items-center gap-2"><span className="flex h-24 w-full items-end laptop:h-32"><Bone className={cn('w-full', height)} /></span>
          <span className="grid justify-items-center"><BoneText className="hidden w-12 text-note laptop:flex" /><BoneText className="w-8 text-note" /></span></span>)}</span>
      <span className="grid gap-1 border-t border-line pt-3"><BoneText className="w-56 text-meta" /><BoneText className="w-44 text-meta laptop:hidden" /></span>
    </div></BoneSection>
  </PageOutline>
}

/** My card: the shirt, Your game's four parts, the badges. */
export function CardOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="grid grid-cols-[minmax(0,1fr)] gap-6">
    <div className={cn(CARD, 'grid justify-items-center')}>
      <BoneText className="w-40 text-caption" /><Bone className="mt-4 h-14 w-48 rounded-xl" />
      <Bone className="my-2.5 h-[150px] w-36 rounded-xl" />
      <span className="mt-4 grid justify-items-center gap-1"><BoneText className="w-24 text-body" /><BoneText className="w-36 text-body" /></span>
      <span className="mt-4 grid w-full grid-cols-3 border-t border-line pt-4">{[0, 1, 2].map(i => <span key={i} className="grid justify-items-center gap-1"><Count /><BoneText className="w-14 text-caption" /></span>)}</span>
    </div>
    <BoneSection><div className={cn(CARD, 'grid gap-6')}>
      <span className="grid grid-cols-3">{[0, 1, 2].map(i => <span key={i} className="grid justify-items-center gap-1.5 py-1"><Bone className="size-6 rounded-full" /><BoneText className="w-16 text-meta tablet:text-body" /><BoneText className="w-14 leading-none kit-row" /></span>)}</span>
      <div className="grid gap-5 border-t border-line pt-5">{[0, 1, 2, 3].map(i => <span key={i} className="grid gap-2"><span className="flex h-8 items-center justify-between"><BoneText className={cn('text-heading', i % 2 ? 'w-24' : 'w-32')} /><BoneText className="w-16 text-body" /></span><Bone className="h-2.5 w-full rounded-full" /></span>)}</div>
    </div></BoneSection>
    <BoneSection link><div className={cn(CARD_EDGE, 'flex gap-2 overflow-hidden p-5')}>
      {Array.from({ length: 9 }, (_, i) => <span key={i} className="grid w-28 flex-none content-start justify-items-center gap-2"><Bone className="size-[84px] rounded-full" /><BoneText className="w-20 text-meta leading-tight" /></span>)}
    </div></BoneSection>
  </Outline>
}

/** Every badge and award (TRAK-1092): Next up, then a card to each set. */
export function BadgesOutline({ from }: { from: { label: string; href: string } }) {
  return <FamilyPageOutline from={from}><div className="grid gap-4">
    {[3, 4, 10].map((many, card) => <div key={card} className={cn(CARD, 'grid gap-6')}>
      <span className="flex items-center justify-between"><BoneText className="w-28 text-card" />{card > 0 && <BoneText className="w-12 text-caption" />}</span>
      <span className="grid grid-cols-3 gap-x-2 gap-y-5 tablet:grid-cols-5 laptop:grid-cols-6">{Array.from({ length: many }, (_, i) => <span key={i} className="grid justify-items-center gap-2"><Bone className="size-[72px] rounded-full" /><BoneText className="w-20 text-meta leading-tight" />
        {card === 0 && <span className="grid w-[72px] justify-items-center gap-1.5"><Bone className="h-1.5 w-full" /><BoneText className="w-9 text-note" /></span>}</span>)}</span>
    </div>)}
  </div></FamilyPageOutline>
}

/** A homework: its header (TRAK-982: FamilyPage's), the steps, this week's count, Done. */
export function HomeworkOutline({ from }: { from: { label: string; href: string } }) {
  return <FamilyPageOutline from={from} facts={2}><div className="grid gap-6">
    <div className={cn('divide-y divide-line', CARD_EDGE)}>{[0, 1, 2].map(i => <span key={i} className="flex items-start gap-3 px-5 py-4"><Bone className="size-7 flex-none rounded-full" />
      <span className="flex-1 pt-0.5"><BoneText className={cn('text-body', i % 2 ? 'w-3/5' : 'w-4/5')} /></span></span>)}</div>
    <div className={cn('grid gap-3 p-5', CARD_EDGE)}><span className="flex items-center justify-between"><BoneText className="w-24 text-body" /><BoneText className="w-14 text-caption" /></span><Bone className="h-1.5 w-full" /></div>
    <Bone className="h-[50px] w-full rounded-full" />
  </div></FamilyPageOutline>
}

/** The self-reflection's first question: the way back and how far, the question, its answers, Next. */
export function ReflectionOutline() {
  return <PageOutline className="laptop:gap-6 laptop:pt-6">
    <span className="grid gap-2"><span className="flex h-11 items-center justify-between"><BoneText className="w-16 text-body" /><BoneText className="w-14 text-caption" /></span><Bone className="h-1.5 w-full" /></span>
    <span className="grid gap-5"><span className="grid gap-1"><BoneText className="w-24 text-caption" /><BoneText className="w-64 text-card leading-tight" /></span>
      <span className="grid gap-3"><BoneText className="w-32 text-heading" /><span className="grid gap-2">{[0, 1, 2, 3].map(i => <Bone key={i} className="h-[56px] w-full rounded-xl" />)}</span></span>
      <Bone className="h-11 w-24 rounded-full" /></span>
  </PageOutline>
}

/** TRAK-1045: a question on joining a squad, over the whole screen: the way back, the bar and Later; the question and six
 *  answers; Continue. */
export function JoiningOutline() {
  const { t } = useTranslation()
  return <>
    <LessonBar><span className="flex h-14 items-center gap-2"><Bone className="size-6 flex-none" /><Bone className="ml-2 h-1 flex-1" /><BoneText className="ml-2 w-9 text-caption" /></span></LessonBar>
    <LessonBody><Outline label={t('common:loading')} className="grid gap-5">
      <span className="grid gap-2"><BoneText className="w-28 text-caption" /><BoneText className="w-64 text-title leading-[1.1]" /><BoneText className="w-72 text-body leading-snug" /></span>
      <span className="grid gap-3"><BoneText className="w-24 text-caption" />
        <span className="grid grid-cols-2 gap-2">{[0, 1, 2, 3, 4, 5].map(i => <Bone key={i} className="h-[84px] rounded-2xl" />)}</span></span>
    </Outline></LessonBody>
    <Foot><Bone className="h-[50px] w-full rounded-full" /></Foot>
  </>
}

/** The welcome to a squad, over the whole screen: the phone with nothing on it yet, the words, the way on and Maybe later. */
export function WelcomeOutline() {
  const { t } = useTranslation()
  return <WelcomeShell><Outline label={t('common:loading')} className="grid gap-5">
    <span className="grid justify-items-center gap-3 laptop:justify-items-start">
      <span className="flex min-h-7 items-center"><BoneText className="w-36 text-caption" /></span>
      {[['w-52 text-title', 'w-56 text-title'], ['w-72 text-body leading-snug', 'w-64 text-body leading-snug']].map((lines, i) => <span key={i} className="grid justify-items-center laptop:justify-items-start">
        {lines.map(line => <BoneText key={line} className={line} />)}
      </span>)}
    </span>
    <span className="grid gap-1"><Bone className="h-[50px] w-full rounded-full" /><span className="grid h-11 place-items-center"><BoneText className="w-24 text-body" /></span></span>
  </Outline></WelcomeShell>
}
