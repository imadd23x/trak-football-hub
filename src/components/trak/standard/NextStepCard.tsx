import type { ReactNode } from 'react'

/** Design standard (TRAK-986): the next-step card, the pine block on Home with the one orange button. One a page. */
export function NextStepCard({ children }: { children: ReactNode }) {
  return <div data-todo-first="" className="arc pine-buttons grid gap-4 rounded-2xl bg-brand p-5 text-on-brand laptop:flex laptop:items-center laptop:gap-6 laptop:px-7 laptop:py-6">{children}</div>
}
