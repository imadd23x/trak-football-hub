import { useId, type ReactNode } from 'react'

/** Design standard (TRAK-986): Trak's one card shell, white with a 1 px line and 16 px corners. CARD_EDGE alone is for a card whose
 *  rows run to its edges and bring their own room; CARD has the standard room inside. For a card that is a list, a link
 *  or an article; any other card is a SectionCard. Nothing else writes these classes (scripts/check-design.mjs). */
export const CARD_EDGE = 'rounded-2xl border border-line bg-surface'
export const CARD = `${CARD_EDGE} p-5 laptop:p-6`

/** Design standard: a card. Optional header (title, pill, action) and a footer strip under a soft hairline. A titled
 *  card is a region named by its title. */
export function SectionCard({ title, label, titleAs: Title = 'h3', pill, action, footer, as: Tag = 'section', children }: {
  title?: ReactNode
  /** Names the card when its title is not plain text, such as a name the coach edits in place (TRAK-882). */
  label?: string
  /** The title's heading level: h3 under a section label (default), h2 where nothing labels the card from above. */
  titleAs?: 'h2' | 'h3'
  pill?: ReactNode
  action?: ReactNode
  footer?: ReactNode
  as?: 'section' | 'div' | 'article'
  children?: ReactNode
}) {
  const titleId = useId()
  return <Tag aria-labelledby={title ? titleId : undefined} aria-label={label} className={`grid gap-6 ${CARD}`}>
    {(title || pill || action) && <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {title && <Title id={titleId} className="text-card font-semibold tracking-[-0.01em] text-ink">{title}</Title>}
        {pill}
      </div>
      {action}
    </div>}
    {children}
    {footer && <div className="border-t border-line-soft pt-5">{footer}</div>}
  </Tag>
}
