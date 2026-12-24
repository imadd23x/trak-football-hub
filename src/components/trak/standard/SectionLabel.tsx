import type { ReactNode } from 'react'

/** Design standard (docs/design-system/components.md): the heading above each section of a page, on every role.
 *  TRAK-981 (Imad, 22 Dec): 18 px medium, sentence case, ink; no small capitals. */
export const SECTION_LABEL = 'text-heading font-medium text-ink'

export function SectionLabel({ as: Heading = 'h2', id, action, children }: {
  as?: 'h2' | 'h3'
  id?: string
  /** A button on the right, such as "Edit objectives". */
  action?: ReactNode
  children: ReactNode
}) {
  const label = <Heading id={id} data-section-label="" className={SECTION_LABEL}>{children}</Heading>
  if (!action) return label
  return <div className="flex items-center justify-between gap-4">{label}{action}</div>
}
