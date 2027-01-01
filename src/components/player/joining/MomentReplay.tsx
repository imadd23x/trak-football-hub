import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Foot, LessonBar, LessonBody, LessonScreen } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { IconButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import type { Decision, MomentKey } from '@/lib/match-moments'
import { MatchMoment } from './MatchMoment'

/** TRAK-1053: the match moment again, from My focus on Home. The choice stays on this screen, as the first time. */
export function MomentReplay({ moment, title, onLeave }: { moment: MomentKey; title: string; onLeave: () => void }) {
  const { t } = useTranslation()
  const [decision, setDecision] = useState<Decision | null>(null)
  return <LessonScreen open title={t('reflection:homeFocus')} onLeave={onLeave}>
    <LessonBar>
      <div className="py-1.5"><IconButton label={t('reflection:back')} onClick={onLeave} className="-ml-3 text-ink"><ArrowLeft size={22} aria-hidden="true" /></IconButton></div>
    </LessonBar>
    <LessonBody>
      <Reveal className="grid gap-5 [@media(max-height:700px)]:gap-3">
        <MatchMoment moment={moment} title={title} decision={decision} onDecide={setDecision} />
      </Reveal>
    </LessonBody>
    <Foot><div className="pine-buttons grid"><Button size="lg" onClick={onLeave}>{t('reflection:backToHome')}</Button></div></Foot>
  </LessonScreen>
}
