import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Send } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Foot, LessonBar, LessonBody, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { useNamed, useSubmitReflection } from '@/components/player/ReflectionParts'
import { IconButton, TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { POSITION_WORD } from '@/lib/position-words'
import type { Position } from '@/lib/positions'
import { youngSquad } from '@/lib/rating-areas'
import { answerWord, ideaWord, nextChoices, type Joining } from '@/lib/self-reflection'
import { BestAt } from './BestAt'
import { FeelsTricky } from './FeelsTricky'
import { QUESTIONS } from './Question'
import { ReadyToShare, type AnswerRow } from './ReadyToShare'
import { Welcome } from './Welcome'
import { WhereDoYouPlay } from './WhereDoYouPlay'
import { WhereNext } from './WhereNext'
import { WorkOn } from './WorkOn'

/* TRAK-1045 (Player onboarding 1/11, index TRAK-1044; first built in TRAK-832): the coach's three questions on joining a
   squad, over the whole screen: up to three strengths, one tricky thing, one idea to work on (U12 and under: where to
   play next), then a last look at the answers and Send (TRAK-1046). With no position from the coach it asks where they
   play before the ideas. What moves between them is the question; the bar and the button stay. */

const HOME = '/player/home'

type Step = 'welcome' | 'best' | 'tricky' | 'position' | 'idea' | 'where' | 'send'
type Answers = { best: string[]; tricky: string; why: string; plays: Position | null; title: string; where: Position | null }

export function JoiningFlow({ joining, welcome }: { joining: Joining; welcome: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { coach, squadPlayerId } = joining
  const young = youngSquad(joining.squad)
  const named = useNamed(coach)
  const { submit, sending, failed, clear } = useSubmitReflection(coach, HOME)
  // As it was when the questions opened: a coach who sets it meanwhile doesn't move the player to another question.
  const [coachs] = useState(joining.position)
  const steps: Step[] = [...(welcome ? ['welcome' as const] : []), 'best', 'tricky',
    ...(young ? ['where' as const] : coachs ? ['idea' as const] : ['position' as const, 'idea' as const]), 'send']
  const [at, setAt] = useState(0)
  const step = steps[at]
  const [answers, setAnswers] = useState<Answers>({ best: [], tricky: '', why: '', plays: null, title: '', where: null })
  const change = (some: Partial<Answers>) => setAnswers(was => ({ ...was, ...some }))
  const { best, tricky, why, plays, title, where } = answers
  const position = coachs ?? plays
  const ideas = nextChoices(tricky ? [tricky] : [], position, [])
  const idea = ideas.find(one => one.title === title)

  // Another tricky thing, or another position, brings other ideas, so one is chosen again; the reason was for the old one.
  const pickTricky = (value: string) => { if (value !== tricky) change({ tricky: value, why: '', title: '' }) }
  const pickBest = (values: string[]) => change({ best: values, ...(values.includes(tricky) && { tricky: '', why: '', title: '' }) })
  const answered: Record<Step, boolean> = { welcome: true, best: best.length > 0, tricky: !!tricky, position: !!plays, idea: !!idea, where: !!where, send: true }

  // The question a pencil opened, and the answers as they were. From it the way on is the last look again, or first any
  // question the change emptied; Back from it puts the answers back.
  const [edit, setEdit] = useState<{ step: Step; was: Answers } | null>(null)
  const onward = edit ? steps.find(one => one !== step && !answered[one]) ?? 'send' : steps[at + 1]
  const go = (to: Step) => { if (to === 'send') setEdit(null); setAt(steps.indexOf(to)) }
  const open = (to: Step) => { clear(); setEdit({ step: to, was: answers }); go(to) }
  const later = () => navigate(HOME, { replace: true })
  const back = () => {
    clear()
    if (step === edit?.step) { setAnswers(edit.was); go('send') }
    else if (at) setAt(at - 1)
    else later()
  }
  const rows: AnswerRow[] = [
    { name: t('reflection:myStrengths'), answer: best.map(answerWord).join(', '), onEdit: () => open('best') },
    { name: t('reflection:whatTricky'), answer: answerWord(tricky), more: why && answerWord(why), onEdit: () => open('tricky') },
    young ? { name: t('reflection:nextTime'), answer: where ? t(POSITION_WORD[where]) : '', onEdit: () => open('where') }
      : { name: t('reflection:myFocus'), answer: ideaWord(title), onEdit: () => open('idea') },
  ]
  const send = () => submit(squadPlayerId, null, {
    objectives: [], best: best.map(answerWord), hard: [answerWord(tricky)],
    ...(young ? { where: where! } : { next: { title: idea!.title, band: idea!.band }, why: why ? answerWord(why) : undefined }),
  })

  return <>
    {welcome && <Welcome joining={joining} onStart={() => setAt(at + 1)} />}
    <LessonScreen open={step !== 'welcome'} title={t('reflection:aboutYourGame')} onLeave={later}>
      <LessonBar>
        <div className="flex items-center gap-2 py-1.5">
          <IconButton label={t('reflection:back')} onClick={back} disabled={sending} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton>
          <JoiningBar n={step === 'best' ? 1 : step === 'tricky' ? 2 : QUESTIONS} />
          <TextButton onClick={later} className="min-h-11 pl-2 text-caption">{t('reflection:later')}</TextButton>
        </div>
      </LessonBar>
      <LessonBody>
        <Reveal key={step} className="grid gap-5">
          {step === 'best' ? <BestAt young={young} picked={best} onPick={pickBest} />
            : step === 'tricky' ? <FeelsTricky young={young} coach={coach} strengths={best} picked={tricky} onPick={pickTricky} why={why} onWhy={value => change({ why: value })} />
            : step === 'position' ? <WhereDoYouPlay picked={plays} onPick={value => change({ plays: value, title: '' })} />
            : step === 'idea' && position ? <WorkOn coach={coach} position={position} tricky={tricky} ideas={ideas} picked={title} onPick={value => change({ title: value })} />
            : step === 'where' ? <WhereNext picked={where} onPick={value => change({ where: value })} />
            : step === 'send' ? <ReadyToShare joining={joining} rows={rows} sending={sending} /> : null}
        </Reveal>
      </LessonBody>
      <Foot><div className="pine-buttons grid gap-2">
        {failed && <p role="alert" className="m-0 text-caption text-danger">{t('reflection:answersDidntSend')}</p>}
        {step === 'send' ? <Button size="lg" loading={sending} onClick={send}>{named('send')}<Send size={18} aria-hidden="true" /></Button>
          : <Button size="lg" disabled={!answered[step]} onClick={() => go(onward)}>
            {t(edit && onward === 'send' ? 'common:done' : 'reflection:continue')}<ArrowRight size={18} aria-hidden="true" /></Button>}
      </div></Foot>
    </LessonScreen>
  </>
}

/** Which question it is, as three lines. */
function JoiningBar({ n }: { n: number }) {
  const { t } = useTranslation()
  return <div role="progressbar" aria-label={t('reflection:aboutYourGame')} aria-valuemin={0} aria-valuemax={QUESTIONS} aria-valuenow={n}
    aria-valuetext={t('reflection:questionOf', { n, total: QUESTIONS })} className="grid flex-1 grid-cols-3 gap-1.5">
    {Array.from({ length: QUESTIONS }, (_, i) => <span key={i} className={`h-1 rounded-full motion-safe:transition-colors ${i < n ? 'bg-brand' : 'bg-line'}`} />)}
  </div>
}
