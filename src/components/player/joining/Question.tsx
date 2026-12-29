import { useEffect, type ReactNode } from 'react'
import { INNER_TITLE } from '@/components/coach/PageTop'
import { toTitle } from '@/components/player/play-it-right/round'
import { useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'

export const QUESTIONS = 3

/** One screen of the questions on joining: which question it is, the question, a line under it, and its answers. It
 *  opens at its top with the focus on the question. `n` left out: the match moment (`over` says so) and the last look before Send. */
export function Question({ n, over, young = false, title, sub, children }: { n?: number; over?: string; young?: boolean; title: string; sub?: string; children: ReactNode }) {
  const { t } = useTranslation()
  useEffect(toTitle, [])
  const eyebrow = listLine([over, young && t('reflection:withParent'), !!n && t('reflection:questionOf', { n, total: QUESTIONS })])
  return <>
    <div className="grid gap-2">
      {eyebrow && <p className="m-0 text-caption text-ink-2">{eyebrow}</p>}
      {/* The id toTitle() looks for. */}
      <h2 id="round-title" tabIndex={-1} className={`m-0 text-balance focus:outline-none ${INNER_TITLE}`}>{title}</h2>
      {sub && <p className="m-0 text-pretty text-body leading-snug text-ink-2">{sub}</p>}
    </div>
    {children}
  </>
}
