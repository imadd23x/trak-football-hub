import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { IconButton } from '@/components/trak/standard'

/* TRAK-1016 (Play It Right, new look 5/15, index TRAK-1011): a lesson takes the whole screen, over the menu and the
   page. Four rows: × and the topic's name, the ball bar, the round, and the round's buttons, which stay on the screen
   while the round scrolls. Escape and × leave; Back does too, since the lesson has its own address. The focus stays in. */

/** The lesson's one column, on every row; in the middle of a laptop. */
const COLUMN = 'mx-auto w-full max-w-[680px] px-5'

const FootSlot = createContext<HTMLElement | null>(null)

/** A round's buttons: wherever the round draws them, they show in the lesson's bottom row. */
export function Foot({ children }: { children: ReactNode }) {
  const slot = useContext(FootSlot)
  return slot && createPortal(children, slot)
}

export function LessonScreen({ open, title, onLeave, children }: { open: boolean; title: string; onLeave: () => void; children: ReactNode }) {
  const screen = useRef<HTMLDivElement>(null)
  const [foot, setFoot] = useState<HTMLElement | null>(null)
  // What opened it (Start) has the focus again when it closes. Read before the round's name takes the focus.
  const opener = useRef<Element | null>(null)
  useLayoutEffect(() => { if (open) opener.current = document.activeElement }, [open])
  return <DialogPrimitive.Root open={open} onOpenChange={next => { if (!next) onLeave() }}>
    <DialogPrimitive.Portal>
      {/* At a pop-up's own layer (z-50): over the page, and under a badge's sheet opened from it (TRAK-1021).
          The round's name takes the focus as it opens (Lesson); until it has loaded, the screen itself does. */}
      <DialogPrimitive.Content ref={screen} aria-describedby={undefined} data-lesson=""
        onOpenAutoFocus={event => { event.preventDefault(); screen.current?.focus() }}
        onCloseAutoFocus={event => { event.preventDefault(); if (opener.current instanceof HTMLElement) opener.current.focus() }}
        className="arc fixed inset-0 z-50 flex flex-col bg-ground pt-[env(safe-area-inset-top,0px)] text-ink outline-none">
        <DialogPrimitive.Title asChild><h1 className="sr-only">{title}</h1></DialogPrimitive.Title>
        <FootSlot.Provider value={foot}>{children}</FootSlot.Provider>
        {/* Clear of the phone's home line, also with nothing in it. */}
        <div ref={setFoot} data-lesson-foot="" className={cn(COLUMN, 'grid flex-none gap-2 pb-[calc(20px+env(safe-area-inset-bottom,0px))] pt-2.5 empty:pb-[env(safe-area-inset-bottom,0px)] empty:pt-0')} />
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}

/** The first row: × and the topic's name. */
export function LessonTop({ name, onLeave }: { name?: string; onLeave: () => void }) {
  const { t } = useTranslation()
  return <div className={cn(COLUMN, 'flex flex-none items-center gap-1 py-1.5')}>
    <IconButton onClick={onLeave} label={t('coachSchedule:close')} className="-ml-3 text-ink"><X size={22} aria-hidden="true" /></IconButton>
    {name && <p className="m-0 min-w-0 text-body font-medium leading-tight text-ink">{name}</p>}
  </div>
}

/** The second row: the ball bar alone, as wide as the lesson. */
export const LessonBar = ({ children }: { children: ReactNode }) => <div className={cn(COLUMN, 'flex-none')}>{children}</div>

/** The third row, the only one that scrolls. `middle`: in the middle of the screen when there is room (the end). */
export function LessonBody({ children, middle = false }: { children: ReactNode; middle?: boolean }) {
  return <div data-lesson-body="" className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain">
    <div className={cn(COLUMN, 'flex flex-[1_0_auto] flex-col gap-5 pb-5 pt-3.5 [@media(max-height:700px)]:pb-2 [@media(max-height:700px)]:pt-2.5', middle && 'justify-center')}>{children}</div>
  </div>
}
