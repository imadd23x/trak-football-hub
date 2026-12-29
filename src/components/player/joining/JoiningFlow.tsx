import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Foot, LessonBar, LessonBody, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { ReflectionSummary, useNamed, useSubmitReflection } from '@/components/player/ReflectionParts'
import { IconButton, TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import type { Position } from '@/lib/positions'
import { youngSquad } from '@/lib/rating-areas'
import { answerWord, ideaWord, nextChoices, type Joining } from '@/lib/self-reflection'
import { BestAt } from './BestAt'
import { FeelsTricky } from './FeelsTricky'
import { QUESTIONS, Question } from './Question'
import { sameSkill } from './Skills'
import { Welcome } from './Welcome'
import { WhereDoYouPlay } from './WhereDoYouPlay'
import { WhereNext } from './WhereNext'
import { WorkOn } from './WorkOn'

/* TRAK-1045 (Player onboarding 1/11, index TRAK-1044; first built in TRAK-832): the coach's three questions on joining a
   squad, over the whole screen: up to three strengths, one tricky thing, one idea to work on (U12 and under: where to
   play next), then Send. With no position from the coach it asks where they play before the ideas. What moves between
   them is the question; the bar and the button stay. */

const HOME = '/player/home'

type Step = 'welcome' | 'best' | 'tricky' | 'position' | 'idea' | 'where' | 'send'

export function JoiningFlow({ joining, welcome }: { joining: Joining; welcome: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { coach, squadPlayerId } = joining
  const young = youngSquad(joining.squad)
  const named = useNamed(coach)
  const { submit, sending } = useSubmitReflection(coach, HOME)
  // As it was when the questions opened: a coach who sets it meanwhile doesn't move the player to another question.
  const [coachs] = useState(joining.position)
  const steps: Step[] = [...(welcome ? ['welcome' as const] : []), 'best', 'tricky',
    ...(young ? ['where' as const] : coachs ? ['idea' as const] : ['position' as const, 'idea' as const]), 'send']
  const [at, setAt] = useState(0)
  const step = steps[at]
  const [best, setBest] = useState<string[]>([])
  const [tricky, setTricky] = useState('')
  const [why, setWhy] = useState('')
  const [plays, setPlays] = useState<Position | null>(null)
  const position = coachs ?? plays
  const [title, setTitle] = useState('')
  const [where, setWhere] = useState<Position | null>(null)
  const ideas = nextChoices(tricky ? [tricky] : [], position, [])
  const idea = ideas.find(one => one.title === title)

  // Another tricky thing, or another position, brings other ideas, so one is chosen again.
  const pickTricky = (value: string) => { if (value !== tricky) { setTricky(value); setTitle('') } }
  const pickPlays = (value: Position) => { setPlays(value); setTitle('') }
  const pickBest = (values: string[]) => {
    setBest(values)
    if (tricky && values.some(value => sameSkill(value, tricky))) pickTricky('')
  }
  const later = () => navigate(HOME, { replace: true })
  const back = () => (at ? setAt(at - 1) : later())
  const next = young ? where : idea && { band: idea.band, words: ideaWord(idea.title) }
  const answered = { welcome: true, best: best.length > 0, tricky: !!tricky, position: !!plays, idea: !!next, where: !!next, send: true }[step]
  const send = () => submit(squadPlayerId, null, {
    objectives: [], best: best.map(answerWord), hard: [answerWord(tricky)],
    ...(young ? { where: where! } : { next: { title: idea!.title, band: idea!.band }, why: why.trim() || undefined }),
  })

  return <>
    {welcome && <Welcome joining={joining} onStart={() => setAt(at + 1)} />}
    <LessonScreen open={step !== 'welcome'} title={t('reflection:aboutYourGame')} onLeave={later}>
      <LessonBar>
        <div className="flex items-center gap-2 py-1.5">
          <IconButton label={t('reflection:back')} onClick={back} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton>
          <JoiningBar n={step === 'best' ? 1 : step === 'tricky' ? 2 : QUESTIONS} />
          <TextButton onClick={later} className="min-h-11 pl-2 text-caption">{t('reflection:later')}</TextButton>
        </div>
      </LessonBar>
      <LessonBody>
        <Reveal key={step} className="grid gap-5">
          {step === 'best' ? <BestAt young={young} picked={best} onPick={pickBest} />
            : step === 'tricky' ? <FeelsTricky young={young} coach={coach} strengths={best} picked={tricky} onPick={pickTricky} why={why} onWhy={setWhy} />
            : step === 'position' ? <WhereDoYouPlay picked={plays} onPick={pickPlays} />
            : step === 'idea' && position ? <WorkOn coach={coach} position={position} tricky={tricky} ideas={ideas} picked={title} onPick={setTitle} />
            : step === 'where' ? <WhereNext picked={where} onPick={setWhere} />
            : step === 'send' && next ? <Question young={young} title={named('sendTitle')}>
              <ReflectionSummary joining young={young} best={best} hard={[tricky]} why={why} next={next} />
            </Question> : null}
        </Reveal>
      </LessonBody>
      <Foot><div className="pine-buttons grid">
        {step === 'send' ? <Button size="lg" loading={sending} onClick={send}>{named('send')}</Button>
          : <Button size="lg" disabled={!answered} onClick={() => setAt(at + 1)}>{t('reflection:continue')}<ArrowRight size={18} aria-hidden="true" /></Button>}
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
