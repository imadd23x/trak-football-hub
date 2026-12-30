import type { ReactNode } from 'react'

/* TRAK-1076 moved TRAK-733's steps here until each chapter landed; TRAK-1081 replaced the last of them (the coach's
   message, the homework and the next objectives). What is left is the chapters' shared heading. */

export function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-title font-medium leading-tight text-ink">{children}</h2>
}
