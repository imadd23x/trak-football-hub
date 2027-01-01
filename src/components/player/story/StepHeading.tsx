import type { ReactNode } from 'react'

/** A chapter's heading, shared by the chapters that name what they show (TRAK-1076's, kept by TRAK-1085 when the steps
 *  module that hosted the old story steps went). */
export function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-title font-medium leading-tight text-ink">{children}</h2>
}
