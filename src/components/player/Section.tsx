import { useId, useState, type ReactNode } from 'react'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { LoadError } from '@/components/trak/LoadError'
import { useArrived } from '@/components/trak/Outline'
import { useTranslation } from '@/lib/i18n'

/* TRAK-697 (Player frame 3/14, index TRAK-690, R7 "each section on its own"): one part of a player page, its label
   and its body, with its own read. From states.js's section() and sectionState() in player_app_proposal_gold.html:
   - loading: a skeleton that grows into the body once it's read (Arc's Skeleton);
   - nothing to show: its own empty line;
   - its read failed: today's LoadError with Retry, which reads only this section again. Every other section keeps
     working (in the HTML, Error fails the first section; here, the section whose read failed).
   A section that already has its data keeps showing it while a later read fails or reloads.
   TRAK-990: under its page's outline (Arriving) a section draws nothing of its own, so it's at its full size when the
   page shows. The skeleton is for one that comes later than its page. */

/** The part of a read a Section needs: a TanStack query's result fits. */
export type SectionRead<T> = { data: T | undefined; isError: boolean; isFetching?: boolean; refetch: () => unknown }

const nothing = (data: unknown) => data == null || (Array.isArray(data) && data.length === 0)

export function Section<T>({ label, action, read, empty, what, isEmpty = nothing, lines = 3, children }: {
  /** The small label above the section; leave out for a section with none. */
  label?: string
  /** TRAK-736: a link at the right of the label ("Development"). */
  action?: ReactNode
  read: SectionRead<T>
  /** The line shown when there's nothing (R9: one plain line, no helper text). */
  empty: string
  /** What failed to load, in the language showing, for LoadError ("your tasks"). */
  what?: string
  /** When the read counts as nothing; by default no data or an empty list. */
  isEmpty?: (data: T) => boolean
  /** Rows of the skeleton while it loads. */
  lines?: number
  children: (data: T) => ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const { data, isError, isFetching = false, refetch } = read
  const loading = data === undefined && !isError
  const arrived = useArrived()
  const [late, setLate] = useState(false)
  if (arrived && loading && !late) setLate(true)
  const body = data !== undefined
    ? isEmpty(data) ? <p className="text-caption text-ink-3">{empty}</p> : children(data)
    : isError ? <LoadError what={what} onRetry={() => { refetch() }} retrying={isFetching} /> : null
  return <section aria-labelledby={label ? id : undefined} className="arc grid gap-3">
    {label && <SectionLabel id={id} action={action}>{label}</SectionLabel>}
    {late ? <Skeleton loading={loading} lines={lines} label={t('common:loading')}>{body}</Skeleton> : <div className="flow-root">{body}</div>}
  </section>
}
