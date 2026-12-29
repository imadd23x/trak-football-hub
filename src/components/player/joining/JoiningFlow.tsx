import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Send } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Foot, LessonBar, LessonBody, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { useNamed, useSubmitReflection } from '@/components/player/ReflectionParts'
import { IconButton, TextButton } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { markOpened } from '@/lib/games/news'
import { keepJoining } from '@/lib/joining-kept'
import { momentOf, type Decision, type MomentKey } from '@/lib/match-moments'
import { POSITION_WORD } from '@/lib/position-words'
import { youngSquad } from '@/lib/rating-areas'
import { answerWord, ideaWord, nextChoices, type Joining } from '@/lib/self-reflection'
import { BestAt } from './BestAt'
import { FeelsTricky } from './FeelsTricky'
import { MatchMoment } from './MatchMoment'
import { QUESTIONS } from './Question'
import { ReadyToShare, type AnswerRow } from './ReadyToShare'
import { NO_ANSWERS, startedJoining, type Answers, type Edit, type Started, type Step } from './started'
import { JoiningWelcome } from './Welcome'
import { WhereDoYouPlay } from './WhereDoYouPlay'
import { WhereNext } from './WhereNext'
import { WorkOn } from './WorkOn'

/* TRAK-1045 (Player onboarding 1/11, index TRAK-1044; first built in TRAK-832): the coach's three questions on joining a
   squad, over the whole screen: up to three strengths, one tricky thing, one idea to work on (U12 and under: where to
   play next), then a last look at the answers and Send (TRAK-1046). With no position from the coach it asks where they
   play before the ideas. The idea chosen is shown as a match moment, if it has one, only for the player (TRAK-1048).
   What moves between them is the question; the bar and the button stay. Where the player is stays on this device until
   they send, so Later, a closed tab and a refresh all come back to the same screen (TRAK-1049). */

const HOME = '/player/home'

export function JoiningFlow({ joining, welcome }: { joining: Joining; welcome: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { coach, squadPlayerId } = joining
  const userId = useAuth().user?.id
  const young = youngSquad(joining.squad)
  const named = useNamed(coach)
  const { submit, sending, failed, clear } = useSubmitReflection(coach, HOME)
  // As it was when the questions opened: a coach who sets it meanwhile doesn't move the player to another question.
  const [coachs] = useState(joining.position)
  const [started] = useState(() => startedJoining(userId, joining))
  const [last, setStep] = useState<Step>(started?.step ?? (welcome ? 'welcome' : 'best'))
  const [answers, setAnswers] = useState<Answers>(started?.answers ?? NO_ANSWERS)
  const change = (some: Partial<Answers>) => setAnswers(was => ({ ...was, ...some }))
  const { best, tricky, why, plays, title, where } = answers
  const position = coachs ?? plays
  const ideas = nextChoices(tricky ? [tricky] : [], position, [])
  const idea = ideas.find(one => one.title === title)
  const moment = young ? undefined : momentOf(title)
  // Theirs only: apart from the answers, so it is never sent. Another idea has its own moment, not decided yet.
  const [decided, setDecided] = useState<{ moment: MomentKey; decision: Decision | null } | null>(null)
  const decision = moment && decided?.moment === moment ? decided.decision : null
  const steps: Step[] = [...(welcome ? ['welcome' as const] : []), 'best', 'tricky',
    ...(young ? ['where' as const] : [...(coachs ? [] : ['position' as const]), 'idea' as const, ...(moment ? ['moment' as const] : [])]), 'send']

  // Another tricky thing, or another position, brings other ideas, so one is chosen again; the reason was for the old one.
  const pickTricky = (value: string) => { if (value !== tricky) change({ tricky: value, why: '', title: '' }) }
  const pickBest = (values: string[]) => change({ best: values, ...(values.includes(tricky) && { tricky: '', why: '', title: '' }) })
  const answered: Record<Step, boolean> = { welcome: true, best: best.length > 0, tricky: !!tricky, position: !!plays, idea: !!idea, moment: true, where: !!where, send: true }
  // Every question before the one showing is answered. One left earlier may not be any more: that one is asked first.
  const step = steps.find(one => one === last || !answered[one]) ?? 'send'
  const at = steps.indexOf(step)

  // From the question a pencil opened, the way on is the last look again, or first any question the change emptied;
  // Back from it puts the answers back.
  const [edit, setEdit] = useState<Edit | null>(started?.edit ?? null)
  // Never the match decision.
  useEffect(() => { if (userId && step !== 'welcome') keepJoining(userId, squadPlayerId, { step, answers, edit } satisfies Started) },
    [userId, squadPlayerId, step, answers, edit])
  // Home opens the welcome once a squad, also for a player who comes back to a question they left.
  useEffect(() => { if (welcome && userId) markOpened(userId, userId, 'welcome', squadPlayerId) }, [welcome, userId, squadPlayerId])
  const onward = edit ? steps.find(one => one !== step && !answered[one]) ?? 'send' : steps[at + 1]
  const go = (to: Step) => { if (to === 'send') setEdit(null); setStep(to) }
  const open = (to: Step) => { clear(); setEdit({ step: to, was: answers }); go(to) }
  const later = () => navigate(HOME, { replace: true })
  const back = () => {
    clear()
    if (step === edit?.step) { setAnswers(edit.was); go('send') }
    else if (at) setStep(steps[at - 1])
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

  return <LessonScreen open title={t('reflection:aboutYourGame')} onLeave={later}>
    {step === 'welcome' ? <JoiningWelcome joining={joining} onStart={() => go('best')} onLater={later} /> : <>
      <LessonBar>
        <div className="flex items-center gap-2 py-1.5">
          <IconButton label={t('reflection:back')} onClick={back} disabled={sending} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton>
          <JoiningBar n={step === 'best' ? 1 : step === 'tricky' ? 2 : QUESTIONS} />
          <TextButton onClick={later} className="min-h-11 pl-2 text-caption">{t('reflection:later')}</TextButton>
        </div>
      </LessonBar>
      <LessonBody>
        <Reveal key={step} className={`grid gap-5 ${step === 'moment' ? '[@media(max-height:700px)]:gap-3' : ''}`}>
          {step === 'best' ? <BestAt young={young} picked={best} onPick={pickBest} />
            : step === 'tricky' ? <FeelsTricky young={young} coach={coach} strengths={best} picked={tricky} onPick={pickTricky} why={why} onWhy={value => change({ why: value })} />
            : step === 'position' ? <WhereDoYouPlay picked={plays} onPick={value => change({ plays: value, title: '' })} />
            : step === 'idea' && position ? <WorkOn coach={coach} position={position} tricky={tricky} ideas={ideas} picked={title} onPick={value => change({ title: value })} />
            : step === 'moment' && moment ? <MatchMoment moment={moment} title={ideaWord(title)} decision={decision} onDecide={decision => setDecided({ moment, decision })} />
            : step === 'where' ? <WhereNext picked={where} onPick={value => change({ where: value })} />
            : step === 'send' ? <ReadyToShare joining={joining} rows={rows} decided={!!decision} sending={sending} /> : null}
        </Reveal>
      </LessonBody>
      <Foot><div className="pine-buttons grid gap-2">
        {failed && <p role="alert" className="m-0 text-caption text-danger">{t('reflection:answersDidntSend')}</p>}
        {step === 'send' ? <Button size="lg" loading={sending} onClick={send}>{named('send')}<Send size={18} aria-hidden="true" /></Button>
          : <Button size="lg" disabled={!answered[step]} onClick={() => go(onward)}>
            {t(edit && onward === 'send' ? 'common:done' : 'reflection:continue')}<ArrowRight size={18} aria-hidden="true" /></Button>}
      </div></Foot>
    </>}
  </LessonScreen>
}

/** Which question it is, as three lines. */
function JoiningBar({ n }: { n: number }) {
  const { t } = useTranslation()
  return <div role="progressbar" aria-label={t('reflection:aboutYourGame')} aria-valuemin={0} aria-valuemax={QUESTIONS} aria-valuenow={n}
    aria-valuetext={t('reflection:questionOf', { n, total: QUESTIONS })} className="grid flex-1 grid-cols-3 gap-1.5">
    {Array.from({ length: QUESTIONS }, (_, i) => <span key={i} className={`h-1 rounded-full motion-safe:transition-colors ${i < n ? 'bg-brand' : 'bg-line'}`} />)}
  </div>
}
