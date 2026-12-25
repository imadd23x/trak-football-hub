import type { ReactNode } from 'react'

/** Design standard (docs/design-system/components.md): the heading above each section of a page, on every role.
 *  TRAK-981 (Imad, 22 Dec): 18 px medium, sentence case, ink; no small capitals. */
export const SECTION_LABEL = 'text-heading font-medium text-ink'

export function SectionLabel({ as: Heading = 'h2', id, bar, action, children }: {
  as?: 'h2' | 'h3'
  id?: string
  /** A thin bar in the group's colour before the words, for Squad's position groups. */
  bar?: string
  /** A button on the right, such as "Edit objectives". */
  action?: ReactNode
  children: ReactNode
}) {
  const heading = <Heading id={id} data-section-label="" className={SECTION_LABEL}>{children}</Heading>
  const label = bar ? <div className="flex items-center gap-2">
    <span aria-hidden="true" className={`h-4 w-[3px] rounded-sm ${bar}`} />{heading}
  </div> : heading
  if (!action) return label
  return <div className="flex items-center justify-between gap-4">{label}{action}</div>
}
