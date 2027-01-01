import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { CARD_EDGE } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { POSITION_WORD } from '@/lib/position-words'
import type { Position } from '@/lib/positions'
import { AREA_WORD } from '@/lib/rating-areas'
import { answerWord, useSendReflection, type Band, type ReflectionAnswers } from '@/lib/self-reflection'

/* TRAK-1045: what the report day's self-reflection (PlayerSelfReflection) and the questions on joining (joining/) share:
   the words that name the coach, the positions, and Send. */

/** The lines that name the coach, each with its unnamed form for a coach with no name on file. */
type Named = 'readsBefore' | 'sendTitle' | 'send' | 'sentToast' | 'answersSent' | 'onlyYouSee' | 'onlyYouRead' | 'talkItOver' | 'nothingSent' | 'welcome' | 'threeFor' | 'tellCoach'

export function useNamed(coachName: string | null | undefined) {
  const { t } = useTranslation()
  const name = coachName?.trim()
  return (key: Named): string => (name ? t(`reflection:${key}`, { name }) : t(`reflection:${key}Unnamed`))
}

/** What Home is told once the answers on joining are sent: the coach's name, null when there's none on file. */
export type AnswersSent = { answersSentTo?: string | null } | null

/** Sends the answers and moves on to `done`; on a failure it stays, with the answers kept. A report day says how it went in
 *  a toast; the questions on joining show `failed` above their button (TRAK-1046), and Home says they were sent (TRAK-1047). */
export function useSubmitReflection(coachName: string | null, done: string) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const send = useSendReflection()
  const named = useNamed(coachName)
  return {
    sending: send.isPending,
    failed: send.isError,
    clear: send.reset,
    submit: (squadPlayerId: string, reportDay: string | null, answers: ReflectionAnswers) => send.mutate({ squadPlayerId, reportDay, answers }, {
      onSuccess: () => {
        if (reportDay) toast(named('sentToast'))
        navigate(done, { replace: true, state: reportDay ? null : { answersSentTo: coachName } satisfies AnswersSent })
      },
      onError: () => { if (reportDay) toast(t('reflection:didntSend')) },
    }),
  }
}

/** Where U12 and under can say they want to play next. */
export const NEXT_POSITIONS: Position[] = ['Attacker', 'Midfielder', 'Defender', 'Goalkeeper']

/** The four positions, one to choose. */
export function PositionCards({ labelledBy, order, value, onChange }: {
  labelledBy: string; order: Position[]; value: Position | null; onChange: (value: Position) => void
}) {
  const { t } = useTranslation()
  return <RadioCards aria-labelledby={labelledBy} layout="grid" minColumnWidth={140} value={value}
    options={order.map(p => ({ value: p, label: t(POSITION_WORD[p]) }))} onValueChange={next => onChange(next as Position)} />
}

/** What was answered for a report day, before it's sent. `children`: the rows above it (the objectives). `next`: the idea to
 *  work on, in the words it was chosen by, or where to play next. */
export function ReflectionSummary({ young, best, hard, why, next, children }: {
  young: boolean; best: string[]; hard: string[]; why: string; next: { band: Band; words: string } | Position; children?: ReactNode
}) {
  const { t } = useTranslation()
  const words = (label: string, values: string[], more?: ReactNode) => <div className={SUMMARY_ROW}>
    <p className={SUMMARY_LABEL}>{label}</p>
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
      {values.map(v => <li key={v} className="rounded-full border border-line px-3 py-1 text-caption text-ink">{answerWord(v)}</li>)}
    </ul>
    {more}
  </div>
  return <div className={`${CARD_EDGE} divide-y divide-line`}>
    {children}
    {words(t(young ? 'reflection:summaryEnjoyed' : 'reflection:summaryBest'), best)}
    {words(t(young ? 'reflection:summaryTricky' : 'reflection:summaryHard'), hard,
      !young && why && <blockquote className="m-0 border-l-2 border-line pl-3 text-body text-ink-2">{answerWord(why)}</blockquote>)}
    <div className={SUMMARY_ROW}>
      <p className={SUMMARY_LABEL}>{typeof next === 'string' ? t('reflection:nextTime') : t('reflection:summaryNext', { band: t(AREA_WORD[next.band]) })}</p>
      <p className="m-0 text-body font-medium text-ink">{typeof next === 'string' ? t(POSITION_WORD[next]) : next.words}</p>
    </div>
  </div>
}
export const SUMMARY_ROW = 'grid gap-2 px-5 py-4'
export const SUMMARY_LABEL = 'm-0 text-caption text-ink-3'
