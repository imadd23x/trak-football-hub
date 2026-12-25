import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { toast } from 'sonner'
import { LoadError, MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Input } from '@/components/arc/input/input'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { Textarea } from '@/components/arc/textarea/textarea'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { ReflectionOutline, WelcomeOutline } from '@/components/player/PlayerOutlines'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { PROGRESS_TONE } from '@/components/player/ObjectivePath'
import { reportPath } from '@/components/player/SelfReflectionCard'
import { FirstBadge } from '@/components/player/Badges'
import { useAuth } from '@/contexts/AuthContext'
import { markOpened } from '@/lib/games/news'
import { useMySeason, type MyObjective, type MySeason } from '@/lib/my-season'
import { PROGRESS_OPTIONS, progressLabel, type Progress } from '@/lib/objective-progress'
import { shownObjective } from '@/lib/objective-words'
import { isPosition, type Position } from '@/lib/positions'
import { AREA_WORD, youngSquad } from '@/lib/rating-areas'
import { reportDate } from '@/lib/player-report'
import { ANSWERS, YOUNG_ANSWERS, nextChoices, nextPeriod, reflectionDay, useJoining, useMyReflections, useSendReflection, type Band, type Joining,
  type ReflectionAnswers, OWN, answerWord } from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'
import { TextButton } from '@/components/trak/standard'

/* TRAK-819 (IDP 9/27, index TRAK-810): the self-reflection, one question a screen (IDP v7 mockup): a word for each open
   objective, what went best, what was hard (and why, from U13), what to work on next (U12 and under: where to play
   next), then Send. A U12 player answers with a parent, on the child's own login. Only with the idp switch on, for the
   report day Home is asking about; sent once, it goes back to Home.
   TRAK-832 (IDP 22/27): `?joining` asks a squad's three questions on joining instead (no objectives, no report day),
   after the welcome with `&welcome`, which Home opens once per squad. */

const HOME = '/player/home'
const POSITION_ORDER: Position[] = ['Attacker', 'Midfielder', 'Defender', 'Goalkeeper']
const POSITION_WORD = {
  Goalkeeper: 'coachSquad:positionGoalkeeper', Defender: 'coachSquad:positionDefender', Midfielder: 'coachSquad:positionMidfielder', Attacker: 'coachSquad:positionAttacker',
} as const satisfies Record<Position, string>
/** The lines that name the coach, each with its unnamed form for a coach with no name on file. */
type Named = 'readsBefore' | 'sendTitle' | 'send' | 'sentToast'
const card = 'rounded-2xl border border-line bg-surface'

type Step = { kind: 'objective'; objective: MyObjective; n: number } | { kind: 'best' | 'hard' | 'next' | 'where' | 'send' }
/** Who answers: the season plan, or on joining their squad row. */
type Asker = Pick<MySeason, 'squad_player_id' | 'squad' | 'position' | 'coach_name' | 'objectives'>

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

/** `day` null: the questions on joining, with no next period. */
function Flow({ plan, day, after, done }: { plan: Asker; day: string | null; after: { from: string; to: string } | null; done: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const send = useSendReflection()
  const young = youngSquad(plan.squad)
  const joining = day === null
  const open = plan.objectives.filter(o => o.status === 'open')
  const steps: Step[] = [...open.map((objective, i) => ({ kind: 'objective' as const, objective, n: i + 1 })),
    { kind: 'best' }, { kind: 'hard' }, { kind: young ? 'where' : 'next' }, { kind: 'send' }]
  const [at, setAt] = useState(0)
  const [words, setWords] = useState<Record<string, Progress>>({})
  const [picked, setPicked] = useState<{ best: string[]; hard: string[] }>({ best: [], hard: [] })
  const [own, setOwn] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [why, setWhy] = useState('')
  const [next, setNext] = useState<number | null>(null)
  const [where, setWhere] = useState<Position | null>(null)
  const step = steps[at]
  const coach = plan.coach_name?.trim()
  const named = (key: Named): string => (coach ? t(`reflection:${key}`, { name: coach }) : t(`reflection:${key}Unnamed`))
  const eyebrow = (text?: string) => listLine([young && t('reflection:withParent'), text]) || undefined
  const keys = young ? YOUNG_ANSWERS : ANSWERS
  const label = answerWord
  const choices = nextChoices(picked.hard, isPosition(plan.position) ? plan.position : null, open.map(o => o.title))
  const choice = next == null ? null : choices[next] ?? null
  const bandWord = (band: Band) => t(AREA_WORD[band])
  const question = { best: t(joining ? 'reflection:bestAt' : young ? 'reflection:enjoyedMost' : 'reflection:wentBest'),
    hard: t(joining ? 'reflection:hardOrAvoid' : young ? 'reflection:feltTricky' : 'reflection:foundHard') }
  const nextButton = (ready: boolean) => <div><Button disabled={!ready} onClick={() => setAt(at + 1)}>{t('reflection:next')}</Button></div>

  const pick = (kind: 'best' | 'hard', values: string[]) => {
    if (values.length > 3) return
    setPicked({ ...picked, [kind]: values })
    if (kind === 'hard') setNext(null)
  }
  const addOwn = (kind: 'best' | 'hard') => {
    const text = typed.trim().replace(/\s+/g, ' ').slice(0, 40)
    if (!text) return
    const same = [...keys, ...own.map(o => OWN + o)].find(value => label(value).toLocaleLowerCase() === text.toLocaleLowerCase())
    const value = same ?? OWN + text
    if (!same) setOwn([...own, text])
    if (!picked[kind].includes(value)) pick(kind, [...picked[kind], value])
    setTyped('')
  }
  const answers = (): ReflectionAnswers => ({
    objectives: open.map(o => ({ objective_id: o.id, word: words[o.id] })),
    best: picked.best.map(label), hard: picked.hard.map(label),
    ...(young ? { where: where! } : { next: { title: choice!.title, band: choice!.band }, why: why.trim() || undefined }),
  })
  const submit = () => send.mutate({ squadPlayerId: plan.squad_player_id, reportDay: day, answers: answers() }, {
    onSuccess: () => { toast(named('sentToast')); navigate(done, { replace: true }) },
    onError: () => toast(t('reflection:didntSend')),
  })

  const chips = (kind: 'best' | 'hard') => <>
    <ChipGroup multiple label={question[kind]}
      options={[...keys, ...own.map(o => OWN + o)].map(value => ({ value, label: label(value) }))}
      value={picked[kind]} onValueChange={values => pick(kind, values)} />
    <form className="flex items-end gap-2" onSubmit={e => { e.preventDefault(); addOwn(kind) }}>
      <Input label={t('reflection:addOwn')} placeholder={t('reflection:addOwnHint')} maxLength={40} value={typed}
        onChange={e => setTyped(e.target.value)} className="min-w-0 flex-1" />
      <Button type="submit" variant="secondary" disabled={!typed.trim()}>{t('reflection:add')}</Button>
    </form>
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
      {!young && picked.hard.length > 0 && <Textarea label={t('reflection:why')} placeholder={t('reflection:whyHint')} maxLength={280}
        value={why} onChange={e => setWhy(e.target.value)} />}
      {nextButton(picked.hard.length > 0)}
    </Question>
  } else if (step.kind === 'next') {
    body = <Question eyebrow={joining ? t('reflection:thisSeason') : after ? t('reflection:nextPeriod', { from: reportDate(after.from), to: reportDate(after.to) }) : undefined}
      title={t(joining ? 'reflection:workOn' : 'reflection:workOnNext')}>
      <RadioCards aria-labelledby="reflection-question" layout="list" value={next == null ? null : String(next)}
        options={choices.map((c, i) => ({ value: String(i), label: c.title,
          description: c.fromAnswers ? t('reflection:fromYourAnswers', { band: bandWord(c.band) }) : bandWord(c.band) }))}
        onValueChange={value => setNext(Number(value))} />
      {nextButton(!!choice)}
    </Question>
  } else if (step.kind === 'where') {
    body = <Question eyebrow={eyebrow(t('reflection:nextTime'))} title={t('reflection:whereNext')}>
      <RadioCards aria-labelledby="reflection-question" layout="grid" minColumnWidth={140} value={where}
        options={POSITION_ORDER.map(p => ({ value: p, label: t(POSITION_WORD[p]) }))} onValueChange={value => setWhere(value as Position)} />
      {nextButton(!!where)}
    </Question>
  } else {
    const row = 'grid gap-2 px-5 py-4'
    const lab = 'm-0 text-caption text-ink-3'
    const chipList = (values: string[]) => <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {values.map(v => <li key={v} className="rounded-full border border-line px-3 py-1 text-caption text-ink">{label(v)}</li>)}
    </ul>
    body = <Question eyebrow={eyebrow(joining ? undefined : named('readsBefore'))} title={named('sendTitle')}>
      <div className={`${card} divide-y divide-line`}>
        {open.map(o => <div key={o.id} className={row}>
          <p className="m-0 text-body font-medium text-ink">{shownObjective(o.title)}</p>
          <p className={lab}>{t('reflection:youSaid', { word: progressLabel(words[o.id]) })}</p>
        </div>)}
        <div className={row}><p className={lab}>{t(joining ? 'reflection:summaryBestAt' : young ? 'reflection:summaryEnjoyed' : 'reflection:summaryBest')}</p>{chipList(picked.best)}</div>
        <div className={row}>
          <p className={lab}>{t(young ? 'reflection:summaryTricky' : 'reflection:summaryHard')}</p>{chipList(picked.hard)}
          {!young && why.trim() && <blockquote className="m-0 border-l-2 border-line pl-3 text-body text-ink-2">{why.trim()}</blockquote>}
        </div>
        <div className={row}>
          <p className={lab}>{young ? t('reflection:nextTime') : t('reflection:summaryNext', { band: bandWord(choice!.band) })}</p>
          <p className="m-0 text-body font-medium text-ink">{young ? t(POSITION_WORD[where!]) : choice!.title}</p>
        </div>
      </div>
      <div><Button loading={send.isPending} onClick={submit}>{named('send')}</Button></div>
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

/** TRAK-832: the welcome to a squad, its first time: the coach's three questions, Start, and Later back to Home. */
function Welcome({ joining, onStart }: { joining: Joining; onStart: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const first = profile?.full_name?.trim().split(/\s+/)[0]
  // "Crescent Park U16": the academy's name, read as the side menu reads it.
  const squad = [useFamilyAcademy('player')?.name?.trim(), joining.squad].filter(Boolean).join(' ')
  const questions = ['reflection:bestAt', 'reflection:hardOrAvoid', youngSquad(joining.squad) ? 'reflection:whereNext' : 'reflection:workOn'] as const
  useEffect(() => { if (user) markOpened(user.id, user.id, 'welcome', joining.squadPlayerId) }, [user, joining.squadPlayerId])
  return <div className="grid gap-6">
    <FirstBadge />
    <h1 className="m-0 py-6 text-center font-kit kit-card leading-none text-ink">
      {first ? t('reflection:welcome', { squad, name: first }) : t('reflection:welcomeSquad', { squad })}
    </h1>
    <section aria-labelledby="joining-questions" className={card}>
      <h2 id="joining-questions" className="m-0 px-5 pb-2 pt-4 text-caption font-normal text-ink-3">
        {joining.coach ? t('reflection:wantsToKnow', { name: joining.coach }) : t('reflection:wantsToKnowUnnamed')}
      </h2>
      <ol className="m-0 list-none divide-y divide-line p-0">
        {questions.map((key, i) => <li key={key} className="flex items-center gap-3 px-5 py-4">
          <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-raised text-caption font-semibold text-ink-2">{i + 1}</span>
          <span className="text-body font-medium text-ink">{t(key)}</span>
        </li>)}
      </ol>
    </section>
    <div className="grid gap-2">
      <Button onClick={onStart}>{t('reflection:start')}</Button>
      <Button variant="ghost" onClick={() => navigate(HOME, { replace: true })}>{t('reflection:later')}</Button>
    </div>
  </div>
}

function JoiningFlow({ joining, welcome }: { joining: Joining; welcome: boolean }) {
  const [intro, setIntro] = useState(welcome)
  if (intro) return <Welcome joining={joining} onStart={() => setIntro(false)} />
  return <Flow plan={{ squad_player_id: joining.squadPlayerId, squad: joining.squad, position: joining.position, coach_name: joining.coach ?? '', objectives: [] }}
    day={null} after={null} done={HOME} />
}

/** TRAK-820: from a report's lock, `?day=` is that report's day and `&report=` the report, which opens once it's sent. */
export default function PlayerSelfReflection() {
  const { t } = useTranslation()
  const { on: idp, known } = useFamilyFeatureState('idp')
  const [params] = useSearchParams()
  const onJoining = params.has('joining')
  const joining = useJoining(idp && onJoining)
  const plan = useMySeason()
  const asked = params.get('day'), report = params.get('report')
  const day = onJoining ? null : asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : reflectionDay(plan.data)
  const done = report ? reportPath(report) : HOME
  const sent = useMyReflections(day ? plan.data?.squad_player_id : undefined)
  const shell = (flow: ReactNode) => <MobileShell><div className="arc grid gap-6 pb-4 laptop:pt-6">{flow}</div></MobileShell>
  // TRAK-990: with the switch off, or a read that failed, the page doesn't stay an outline.
  if (known && !idp) return <Navigate to={HOME} replace />
  if (onJoining) {
    if (!idp || joining === undefined) return shell(params.has('welcome') ? <WelcomeOutline /> : <ReflectionOutline />)
    return joining ? shell(<JoiningFlow joining={joining} welcome={params.has('welcome')} />) : <Navigate to={HOME} replace />
  }
  const failed = !plan.data && plan.isError ? plan : day && !sent.data && sent.isError ? sent : null
  if (failed) return shell(<LoadError what={t('reflection:yours')} onRetry={() => { void failed.refetch() }} retrying={failed.isFetching} />)
  if (!idp || plan.isLoading || (day && !sent.data)) return shell(<ReflectionOutline />)
  if (!plan.data || !day || sent.data!.some(r => r.report_day === day)) return <Navigate to={done} replace />
  return shell(<Flow plan={plan.data} day={day} after={nextPeriod(plan.data, day)} done={done} />)
}
