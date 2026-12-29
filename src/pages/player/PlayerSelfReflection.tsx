import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { LoadError, MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { JoiningOutline, ReflectionOutline, WelcomeOutline } from '@/components/player/PlayerOutlines'
import { CheckIn } from '@/components/player/joining/CheckIn'
import { JoiningFlow } from '@/components/player/joining/JoiningFlow'
import { MomentReplay } from '@/components/player/joining/MomentReplay'
import { LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { SkillSearch } from '@/components/player/SkillSearch'
import { NEXT_POSITIONS, PositionCards, ReflectionSummary, SUMMARY_LABEL, SUMMARY_ROW, useNamed, useSubmitReflection } from '@/components/player/ReflectionParts'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { PROGRESS_TONE } from '@/components/player/ObjectivePath'
import { reportPath } from '@/components/player/SelfReflectionCard'
import { useLeave } from '@/components/player/use-leave'
import { useAuth } from '@/contexts/AuthContext'
import { useFocusTrainings } from '@/lib/check-in'
import { keptTried } from '@/lib/joining-kept'
import { momentOf } from '@/lib/match-moments'
import { useMySeason, type MyObjective, type MySeason } from '@/lib/my-season'
import { PROGRESS_OPTIONS, progressLabel, type Progress } from '@/lib/objective-progress'
import { shownObjective } from '@/lib/objective-words'
import { isPosition, type Position } from '@/lib/positions'
import { AREA_WORD, youngSquad } from '@/lib/rating-areas'
import { reportDate } from '@/lib/player-report'
import { ANSWERS, REASONS, YOUNG_ANSWERS, coachName, ideaWord, nextChoices, nextPeriod, reflectionDay, useJoining, useMyFocus, useMyReflections, type Band, type Joining,
  type ReflectionAnswers, answerWord } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'
import { TextButton } from '@/components/trak/standard'

/* TRAK-819 (IDP 9/27, index TRAK-810): the self-reflection, one question a screen (IDP v7 mockup): a word for each open
   objective, what went best, what was hard (and why, from U13), what to work on next (U12 and under: where to play
   next), then Send. A U12 player answers with a parent, on the child's own login. Only with the idp switch on, for the
   report day Home is asking about; sent once, it goes back to Home.
   TRAK-832 (IDP 22/27): `?joining` asks a squad's three questions on joining instead (JoiningFlow, TRAK-1045), after the
   welcome with `&welcome`, which Home opens once per squad.
   TRAK-1053: `?moment` plays the match moment of the idea they chose then, once more, and goes back to Home.
   TRAK-1054: `?check-in` asks, after training, if they got to try it. */

const HOME = '/player/home'

type Step = { kind: 'objective'; objective: MyObjective; n: number } | { kind: 'best' | 'hard' | 'next' | 'where' | 'send' }

/** The four steps of a word, filled to the word, as the objective's path draws them. */
function WordSteps({ word }: { word: Progress }) {
  const step = PROGRESS_OPTIONS.findIndex(o => o.value === word) + 1
  return <span aria-hidden="true" className="grid w-full grid-cols-4 gap-1">
    {PROGRESS_OPTIONS.map((o, i) => <span key={o.value} className={`h-1.5 rounded-full ${i < step ? PROGRESS_TONE[word] : 'bg-line'}`} />)}
  </span>
}

function Question({ eyebrow, title, children }: { eyebrow?: string; title: string; children: ReactNode }) {
  return <section aria-labelledby="reflection-question" className="grid gap-5">
    <div className="grid gap-1">
      {eyebrow && <p className="m-0 text-caption text-ink-3">{eyebrow}</p>}
      <h1 id="reflection-question" className="m-0 text-card font-medium leading-tight text-ink">{title}</h1>
    </div>
    {children}
  </section>
}

function Flow({ plan, day, after, done }: { plan: MySeason; day: string; after: { from: string; to: string } | null; done: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const young = youngSquad(plan.squad)
  const open = plan.objectives.filter(o => o.status === 'open')
  const steps: Step[] = [...open.map((objective, i) => ({ kind: 'objective' as const, objective, n: i + 1 })),
    { kind: 'best' }, { kind: 'hard' }, { kind: young ? 'where' : 'next' }, { kind: 'send' }]
  const [at, setAt] = useState(0)
  const [words, setWords] = useState<Record<string, Progress>>({})
  const [picked, setPicked] = useState<{ best: string[]; hard: string[] }>({ best: [], hard: [] })
  const [found, setFound] = useState<string[]>([])
  const [why, setWhy] = useState('')
  const [next, setNext] = useState<number | null>(null)
  const [where, setWhere] = useState<Position | null>(null)
  const step = steps[at]
  const named = useNamed(plan.coach_name)
  const { submit, sending } = useSubmitReflection(plan.coach_name, done)
  const eyebrow = (text?: string) => listLine([young && t('reflection:withParent'), text]) || undefined
  const keys: readonly string[] = young ? YOUNG_ANSWERS : ANSWERS
  const label = answerWord
  const choices = nextChoices(picked.hard, isPosition(plan.position) ? plan.position : null, open.map(o => o.title))
  const choice = next == null ? null : choices[next] ?? null
  const bandWord = (band: Band) => t(AREA_WORD[band])
  const question = { best: t(young ? 'reflection:enjoyedMost' : 'reflection:wentBest'), hard: t(young ? 'reflection:feltTricky' : 'reflection:foundHard') }
  const nextButton = (ready: boolean) => <div><Button disabled={!ready} onClick={() => setAt(at + 1)}>{t('reflection:next')}</Button></div>

  const pick = (kind: 'best' | 'hard', values: string[]) => {
    if (values.length > 3) return
    setPicked({ ...picked, [kind]: values })
    if (kind === 'hard') setNext(null)
  }
  // The button that added it goes, so the skill has the focus next.
  const [added, setAdded] = useState({ skill: '' })
  const chipList = useRef<HTMLDivElement>(null)
  useEffect(() => { if (added.skill) [...chipList.current!.querySelectorAll('button')].find(chip => chip.textContent === answerWord(added.skill))?.focus() }, [added])
  const add = (kind: 'best' | 'hard', skill: string) => {
    if (![...keys, ...found].includes(skill)) setFound([...found, skill])
    pick(kind, [...picked[kind], skill])
    setAdded({ skill })
  }
  const answers = (): ReflectionAnswers => ({
    objectives: open.map(o => ({ objective_id: o.id, word: words[o.id] })),
    best: picked.best.map(label), hard: picked.hard.map(label),
    ...(young ? { where: where! } : { next: { title: choice!.title, band: choice!.band }, why: why ? label(why) : undefined }),
  })

  const chips = (kind: 'best' | 'hard') => <>
    {/* A strength they added isn't offered again as the hard thing. */}
    <div ref={chipList}><ChipGroup multiple label={question[kind]}
      options={[...keys, ...found.filter(skill => kind === 'best' || !picked.best.includes(skill))].map(value => ({ value, label: label(value) }))}
      value={picked[kind]} onValueChange={values => pick(kind, values)} /></div>
    <SkillSearch young={young} taken={[...picked.best, ...picked.hard]} disabled={picked[kind].length >= 3} onAdd={skill => add(kind, skill)} />
  </>

  let body: ReactNode
  if (step.kind === 'objective') {
    const { objective } = step
    body = <Question eyebrow={eyebrow(t('reflection:objectiveN', { n: step.n }))} title={shownObjective(objective.title)}>
      <div className="grid gap-3">
        <SectionLabel id="reflection-how">{t('reflection:howDidItGo')}</SectionLabel>
        <RadioCards aria-labelledby="reflection-how" layout="list" value={words[objective.id] ?? null}
          options={PROGRESS_OPTIONS.map(o => ({ value: o.value, label: progressLabel(o.value), description: <WordSteps word={o.value} /> }))}
          onValueChange={value => setWords({ ...words, [objective.id]: value as Progress })} />
      </div>
      {nextButton(!!words[objective.id])}
    </Question>
  } else if (step.kind === 'best') {
    body = <Question eyebrow={eyebrow(t('reflection:upTo3'))} title={question.best}>
      {chips('best')}
      {nextButton(picked.best.length > 0)}
    </Question>
  } else if (step.kind === 'hard') {
    body = <Question eyebrow={eyebrow(t('reflection:upTo3'))} title={question.hard}>
      {chips('hard')}
      {!young && picked.hard.length > 0 && <div className="grid gap-3">
        <SectionLabel>{t('reflection:why')}</SectionLabel>
        <ChipGroup multiple={false} label={t('reflection:why')} options={REASONS.map(value => ({ value, label: label(value) }))}
          value={why ? [why] : []} onValueChange={([reason]) => setWhy(reason ?? '')} />
      </div>}
      {nextButton(picked.hard.length > 0)}
    </Question>
  } else if (step.kind === 'next') {
    body = <Question eyebrow={after ? t('reflection:nextPeriod', { from: reportDate(after.from), to: reportDate(after.to) }) : undefined}
      title={t('reflection:workOnNext')}>
      <RadioCards aria-labelledby="reflection-question" layout="list" value={next == null ? null : String(next)}
        options={choices.map((c, i) => ({ value: String(i), label: c.title,
          description: c.fromAnswers ? t('reflection:fromYourAnswers', { band: bandWord(c.band) }) : bandWord(c.band) }))}
        onValueChange={value => setNext(Number(value))} />
      {nextButton(!!choice)}
    </Question>
  } else if (step.kind === 'where') {
    body = <Question eyebrow={eyebrow(t('reflection:nextTime'))} title={t('reflection:whereNext')}>
      <PositionCards labelledBy="reflection-question" order={NEXT_POSITIONS} value={where} onChange={setWhere} />
      {nextButton(!!where)}
    </Question>
  } else {
    body = <Question eyebrow={eyebrow(named('readsBefore'))} title={named('sendTitle')}>
      <ReflectionSummary young={young} best={picked.best} hard={picked.hard} why={why} next={young ? where! : { band: choice!.band, words: choice!.title }}>
        {open.map(o => <div key={o.id} className={SUMMARY_ROW}>
          <p className="m-0 text-body font-medium text-ink">{shownObjective(o.title)}</p>
          <p className={SUMMARY_LABEL}>{t('reflection:youSaid', { word: progressLabel(words[o.id]) })}</p>
        </div>)}
      </ReflectionSummary>
      <div><Button loading={sending} onClick={() => submit(plan.squad_player_id, day, answers())}>{named('send')}</Button></div>
    </Question>
  }

  return <div className="grid gap-6">
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <TextButton onClick={() => (at ? setAt(at - 1) : navigate(HOME))}
          className="inline-flex min-h-11 items-center gap-1 text-body">
          <ChevronLeft size={18} aria-hidden="true" />{t(at ? 'reflection:back' : 'reflection:home')}
        </TextButton>
        <span className="text-caption text-ink-3">{t('reflection:stepOf', { n: at + 1, total: steps.length })}</span>
      </div>
      <div aria-hidden="true" className="grid gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((_, i) => <span key={i} className={`h-1.5 rounded-full ${i <= at ? 'bg-brand' : 'bg-line'}`} />)}
      </div>
    </div>
    {body}
  </div>
}

/** TRAK-820: from a report's lock, `?day=` is that report's day and `&report=` the report, which opens once it's sent. */
export default function PlayerSelfReflection() {
  const { t } = useTranslation()
  const { on: idp, known } = useFamilyFeatureState('idp')
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const onJoining = params.has('joining')
  const waiting = useJoining(idp && onJoining)
  // TRAK-1047: once open, the questions leave by themselves (sent, or Later). The read that says "answered" can come back
  // before the send is done; going Home on it would lose what Home shows next.
  const open = useRef<Joining | null>(null)
  if (waiting) open.current = waiting
  const joining = open.current ?? waiting
  const again = params.has('moment'), checkIn = params.has('check-in')
  const focus = useMyFocus(idp && (again || checkIn))
  const trainings = useFocusTrainings(checkIn ? focus : null)
  const leave = useLeave(HOME)
  const plan = useMySeason()
  const asked = params.get('day'), report = params.get('report')
  const day = onJoining ? null : asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : reflectionDay(plan.data)
  const done = report ? reportPath(report) : HOME
  const sent = useMyReflections(day ? plan.data?.squad_player_id : undefined)
  const shell = (flow: ReactNode) => <MobileShell><div className="arc grid gap-6 pb-4 laptop:pt-6">{flow}</div></MobileShell>
  // TRAK-990: with the switch off, or a read that failed, the page doesn't stay an outline.
  if (known && !idp) return <Navigate to={HOME} replace />
  if (onJoining) {
    if (!idp || joining === undefined) return shell(<LessonScreen open title={t('reflection:aboutYourGame')} onLeave={() => navigate(HOME, { replace: true })}>
      {params.has('welcome') ? <WelcomeOutline /> : <JoiningOutline />}
    </LessonScreen>)
    return joining ? shell(<JoiningFlow joining={joining} welcome={params.has('welcome')} />) : <Navigate to={HOME} replace />
  }
  if (again || checkIn) {
    if (!idp || focus === undefined || (checkIn && focus && trainings.isPending) || (checkIn && plan.isPending)) return shell(<LessonScreen open title={t('reflection:homeFocus')} onLeave={leave}><JoiningOutline /></LessonScreen>)
    const moment = focus && again ? momentOf(focus.idea) : undefined
    if (focus && moment) return shell(<MomentReplay moment={moment} title={ideaWord(focus.idea)} onLeave={leave} />)
    // Not asked before a training has ended, unless they answered (they can change it).
    return focus && checkIn && user && (trainings.data?.over || keptTried(user.id, focus.squadPlayerId))
      ? shell(<CheckIn focus={focus} trainings={trainings.data} onLeave={leave}
        coach={plan.data?.squad_player_id === focus.squadPlayerId ? coachName(plan.data.coach_name) : null} />)
      : <Navigate to={HOME} replace />
  }
  const failed = !plan.data && plan.isError ? plan : day && !sent.data && sent.isError ? sent : null
  if (failed) return shell(<LoadError what={t('reflection:yours')} onRetry={() => { void failed.refetch() }} retrying={failed.isFetching} />)
  if (!idp || plan.isLoading || (day && !sent.data)) return shell(<ReflectionOutline />)
  if (!plan.data || !day || sent.data!.some(r => r.report_day === day)) return <Navigate to={done} replace />
  return shell(<Flow plan={plan.data} day={day} after={nextPeriod(plan.data, day)} done={done} />)
}
