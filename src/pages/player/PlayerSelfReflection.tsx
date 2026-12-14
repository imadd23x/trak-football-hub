import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { toast } from 'sonner'
import { MobileShell } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Input } from '@/components/arc/input/input'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { Textarea } from '@/components/arc/textarea/textarea'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { useFamilyFeature } from '@/components/trak/parked'
import { PROGRESS_TONE } from '@/components/player/ObjectivePath'
import { reportPath } from '@/components/player/SelfReflectionCard'
import { useMySeason, type MyObjective, type MySeason } from '@/lib/my-season'
import { PROGRESS_OPTIONS, progressLabel, type Progress } from '@/lib/objective-progress'
import { shownObjective } from '@/lib/objective-words'
import { isPosition, type Position } from '@/lib/positions'
import { AREA_WORD, youngSquad } from '@/lib/rating-areas'
import { reportDate } from '@/lib/player-report'
import { ANSWERS, YOUNG_ANSWERS, nextChoices, nextPeriod, reflectionDay, useMyReflections, useSendReflection, type Band, type ReflectionAnswers }
  from '@/lib/self-reflection'
import { useTranslation } from '@/lib/i18n'

/* TRAK-819 (IDP 9/27, index TRAK-810): the self-reflection, one question a screen (IDP v7 mockup): a word for each open
   objective, what went best, what was hard (and why, from U13), what to work on next (U12 and under: where to play
   next), then Send. A U12 player answers with a parent, on the child's own login. Only with the idp switch on, for the
   report day Home is asking about; sent once, it goes back to Home. */

const HOME = '/player/home'
const POSITION_ORDER: Position[] = ['Attacker', 'Midfielder', 'Defender', 'Goalkeeper']
const POSITION_WORD = {
  Goalkeeper: 'coachSquad:positionGoalkeeper', Defender: 'coachSquad:positionDefender', Midfielder: 'coachSquad:positionMidfielder', Attacker: 'coachSquad:positionAttacker',
} as const satisfies Record<Position, string>
/** The lines that name the coach, each with its unnamed form for a coach with no name on file. */
type Named = 'readsBefore' | 'sendTitle' | 'send' | 'sentToast'
const OWN = 'own:'
const card = 'rounded-2xl border border-line bg-surface'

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
      {eyebrow && <p className="m-0 text-sm text-ink-3">{eyebrow}</p>}
      <h1 id="reflection-question" className="m-0 text-[22px] font-medium leading-tight text-ink">{title}</h1>
    </div>
    {children}
  </section>
}

function Flow({ plan, day, done }: { plan: MySeason; day: string; done: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const send = useSendReflection()
  const young = youngSquad(plan.squad)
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
  const eyebrow = (text?: string) => [young && t('reflection:withParent'), text].filter(Boolean).join(' · ') || undefined
  const keys = young ? YOUNG_ANSWERS : ANSWERS
  const label = (value: string) => (value.startsWith(OWN) ? value.slice(OWN.length) : t(`reflection:${value}` as 'reflection:a_headers'))
  const choices = nextChoices(picked.hard, isPosition(plan.position) ? plan.position : null, open.map(o => o.title))
  const choice = next == null ? null : choices[next] ?? null
  const bandWord = (band: Band) => t(AREA_WORD[band])
  const after = nextPeriod(plan, day)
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
    <ChipGroup multiple label={t(kind === 'best' ? (young ? 'reflection:enjoyedMost' : 'reflection:wentBest') : (young ? 'reflection:feltTricky' : 'reflection:foundHard'))}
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
    body = <Question eyebrow={eyebrow(t('reflection:upTo3'))} title={t(young ? 'reflection:enjoyedMost' : 'reflection:wentBest')}>
      {chips('best')}
      {nextButton(picked.best.length > 0)}
    </Question>
  } else if (step.kind === 'hard') {
    body = <Question eyebrow={eyebrow(t('reflection:upTo3'))} title={t(young ? 'reflection:feltTricky' : 'reflection:foundHard')}>
      {chips('hard')}
      {!young && picked.hard.length > 0 && <Textarea label={t('reflection:why')} placeholder={t('reflection:whyHint')} maxLength={280}
        value={why} onChange={e => setWhy(e.target.value)} />}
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
      <RadioCards aria-labelledby="reflection-question" layout="grid" minColumnWidth={140} value={where}
        options={POSITION_ORDER.map(p => ({ value: p, label: t(POSITION_WORD[p]) }))} onValueChange={value => setWhere(value as Position)} />
      {nextButton(!!where)}
    </Question>
  } else {
    const row = 'grid gap-2 px-5 py-4'
    const lab = 'm-0 text-sm text-ink-3'
    const chipList = (values: string[]) => <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {values.map(v => <li key={v} className="rounded-full border border-line px-3 py-1 text-sm text-ink">{label(v)}</li>)}
    </ul>
    body = <Question eyebrow={eyebrow(named('readsBefore'))} title={named('sendTitle')}>
      <div className={`${card} divide-y divide-line`}>
        {open.map(o => <div key={o.id} className={row}>
          <p className="m-0 text-[15px] font-medium text-ink">{shownObjective(o.title)}</p>
          <p className={lab}>{t('reflection:youSaid', { word: progressLabel(words[o.id]) })}</p>
        </div>)}
        <div className={row}><p className={lab}>{t(young ? 'reflection:summaryEnjoyed' : 'reflection:summaryBest')}</p>{chipList(picked.best)}</div>
        <div className={row}>
          <p className={lab}>{t(young ? 'reflection:summaryTricky' : 'reflection:summaryHard')}</p>{chipList(picked.hard)}
          {!young && why.trim() && <blockquote className="m-0 border-l-2 border-line pl-3 text-[15px] text-ink-2">{why.trim()}</blockquote>}
        </div>
        <div className={row}>
          <p className={lab}>{young ? t('reflection:nextTime') : t('reflection:summaryNext', { band: bandWord(choice!.band) })}</p>
          <p className="m-0 text-[15px] font-medium text-ink">{young ? t(POSITION_WORD[where!]) : choice!.title}</p>
        </div>
      </div>
      <div><Button loading={send.isPending} onClick={submit}>{named('send')}</Button></div>
    </Question>
  }

  return <div className="grid gap-6">
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => (at ? setAt(at - 1) : navigate(HOME))}
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-[15px] font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <ChevronLeft size={18} aria-hidden="true" />{t(at ? 'reflection:back' : 'reflection:home')}
        </button>
        <span className="text-sm text-ink-3">{t('reflection:stepOf', { n: at + 1, total: steps.length })}</span>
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
  const idp = useFamilyFeature('idp')
  const plan = useMySeason()
  const [params] = useSearchParams()
  const asked = params.get('day'), report = params.get('report')
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : reflectionDay(plan.data)
  const done = report ? reportPath(report) : HOME
  const sent = useMyReflections(day ? plan.data?.squad_player_id : undefined)
  if (!idp || plan.isLoading || (day && !sent.data)) return null
  if (!plan.data || !day || sent.data!.some(r => r.report_day === day)) return <Navigate to={done} replace />
  return <MobileShell>
    <div className="arc grid gap-6 pb-4 laptop:pt-6"><Flow plan={plan.data} day={day} done={done} /></div>
  </MobileShell>
}
