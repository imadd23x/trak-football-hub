import { useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, Lock, RotateCcw, Target } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Foot, LessonBar, LessonBody, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { answerShape } from '@/components/player/play-it-right/round'
import { useNamed } from '@/components/player/ReflectionParts'
import { CARD, IconButton, RowButton, TextButton } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { nearDay, type FocusTrainings } from '@/lib/check-in'
import { useTranslation } from '@/lib/i18n'
import { keepTried, keptTried, type Tried } from '@/lib/joining-kept'
import { momentOf } from '@/lib/match-moments'
import { ideaWord, type Focus } from '@/lib/self-reflection'
import { Question } from './Question'

const ANSWERS: Tried[] = ['yes', 'no']

/** TRAK-1054: after training, "Did you get to try it?" Neither answer is a failure, and it can be changed. It stays on this
 *  device (joining-kept.ts): nothing here is sent. */
export function CheckIn({ focus, trainings, coach, onLeave }: { focus: Focus; trainings: FocusTrainings | undefined; coach: string | null; onLeave: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const named = useNamed(coach)
  const [tried, setTried] = useState(() => keptTried(user!.id, focus.squadPlayerId))
  const answer = (next: Tried | null) => { keepTried(user!.id, focus.squadPlayerId, next); setTried(next) }
  const moment = momentOf(focus.idea), day = nearDay(trainings?.over), next = nearDay(trainings?.ahead)
  return <LessonScreen open title={t('reflection:homeFocus')} onLeave={onLeave}>
    <LessonBar>
      <div className="py-1.5"><IconButton label={t('reflection:back')} onClick={onLeave} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton></div>
    </LessonBar>
    <LessonBody>
      <Reveal key={tried} className="grid gap-5">
        <Question over={day ? t('reflection:afterTrainingOn', { day }) : t('reflection:afterTraining')}
          title={!tried ? t('reflection:didYouTry') : tried === 'yes' ? t('reflection:gaveItAGo') : next ? t('reflection:alwaysDay', { day: next }) : t('reflection:alwaysNextTime')}
          sub={!tried ? undefined : tried === 'yes' ? named('tellCoach') : t('reflection:keepFocus')}>
          <div className={`${CARD} grid gap-2`}>
            <p className="m-0 flex items-center gap-2 text-caption text-ink-2"><Target size={16} aria-hidden="true" className="flex-none" />{t('reflection:homeFocus')}</p>
            <p className="m-0 text-card font-semibold leading-tight text-ink">{ideaWord(focus.idea)}</p>
            {moment && <p className="m-0 text-pretty text-body leading-snug text-ink-2">{t(`moments:${moment}.cue`)}</p>}
          </div>
          {tried ? <TextButton onClick={() => answer(null)} className="flex min-h-11 items-center gap-2 justify-self-start text-caption"><RotateCcw size={16} aria-hidden="true" />{t('reflection:changeAnswer')}</TextButton>
            : <div className="grid gap-3">
              <ul aria-label={t('reflection:didYouTry')} className="m-0 grid list-none gap-2 p-0">
                {ANSWERS.map(one => <li key={one}>
                  <RowButton onClick={() => answer(one)} className={`${answerShape()} flex items-center justify-between gap-4 border-line font-semibold hover:bg-raised active:bg-raised`}>
                    {t(one === 'yes' ? 'reflection:triedYes' : 'reflection:triedNo')}<ChevronRight size={18} aria-hidden="true" className="flex-none text-ink-3" /></RowButton></li>)}
              </ul>
              <p className="m-0 flex items-center gap-2 text-caption text-ink-2"><Lock size={16} aria-hidden="true" className="flex-none" />{t('reflection:onlyYouCheckIn')}</p>
            </div>}
        </Question>
      </Reveal>
    </LessonBody>
    <Foot><div className="pine-buttons grid"><Button size="lg" onClick={onLeave}>{tried ? t('reflection:backToHome') : <>{t('reflection:maybeLater')}<ArrowRight size={18} aria-hidden="true" /></>}</Button></div></Foot>
  </LessonScreen>
}
