import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import { useAuth } from '@/contexts/AuthContext'
import { Avatar } from '@/components/arc/avatar/avatar'

/**
 * TRAK-163 (Imad, 12 Oct): the top of every Home: the person's name (the parent's child switcher), the calendar and the
 * bell. The coach's bell says who can't make it (TRAK-232). TRAK-982 (23 Dec): Home is a tab page on every role, so the
 * person's mark and the name sit at the left and the calendar and the bell at the right; nothing is centred.
 */
export function HomeHeader({ calendarTo, center, right, left, mark }: { calendarTo: string; center: ReactNode; right?: ReactNode; left?: ReactNode
  /** The person's mark before the name, when there is no `left` (PersonMark). */
  mark?: ReactNode }) {
  // TRAK-259: a coach's phone has the avatar that opens the menu on the left.
  const coach = left !== undefined
  const { t } = useTranslation()
  // TRAK-422: a coach's title is the one coach page title (PageTitle), beside the avatar like every coach page.
  return (
    <header className={`flex items-center gap-3 ${coach ? 'mb-4' : 'mb-3'}`}>
      <div className="flex min-w-0 flex-1 items-center gap-3 self-start">
        {/* The name shrinks and ends in "…" before it can push the calendar and the bell off the screen. */}
        {left ?? mark}<div className="min-w-0 flex-1">{center}</div>
      </div>
      {/* TRAK-255: the coach's is called Events (TRAK-449); players' and parents' stay Calendar. */}
      <div className="flex flex-none justify-end gap-2"><CalendarLink to={calendarTo} label={coach ? t('nav:events') : undefined} />{right}</div>
    </header>
  )
}

// TRAK-415: Trak's own colour names (line, ink) here and in HomeTitle: inside `.arc` (the coach's frame on a phone too)
// --border and --foreground are Arc's, which Tailwind's border-border and text-foreground can't read.
function CalendarLink({ to, label }: { to: string; label?: string }) {
  const { t } = useTranslation()
  return <Link to={to} aria-label={label ?? t('common:calendar')}
    className="w-[42px] h-[42px] rounded-[var(--radius-button,0.75rem)] flex items-center justify-center border border-line bg-card text-ink/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
    <CalendarDays size={19} strokeWidth={1.75} aria-hidden="true" />
  </Link>
}

/** TRAK-982: the signed-in person's mark at the left of their Home, their avatar. */
export function PersonMark() {
  const { profile } = useAuth()
  return <span className="arc flex flex-none"><Avatar name={profile?.full_name || '?'} size="md" /></span>
}

export function HomeTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="truncate text-heading font-semibold text-ink/90"
      style={{ fontFamily: 'var(--t-font)', letterSpacing: '-0.02em' }}>
      {children}
    </h1>
  )
}
