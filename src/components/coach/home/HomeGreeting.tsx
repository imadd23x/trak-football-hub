import { format } from 'date-fns'
import { dateLocale, useTranslation } from '@/lib/i18n'
import type { HomeDay } from './useHomeTodos'
import { greetingFor } from '@/lib/greeting'

/* TRAK-608 (New Home 2/8): the top of Home, as the 26 Nov mockup: the day, then "Good morning, Jürgen".
   TRAK-922 (Imad, 19 Dec): the line under it for the kind of day ("Full time. Well done today.") is gone.
   Imad, 23 Dec: the day without the time ("Wednesday 23 December", not "…, 20:33"). */

export function HomeGreeting({ name, day }: { name: string; day: HomeDay | null }) {
  const { t } = useTranslation()
  const now = day?.now ?? Date.now()
  const hour = new Date(now).getHours()
  const first = name.trim().split(/\s+/)[0] ?? ''
  const greeting = t(greetingFor(hour), { name: first })
  return <section aria-labelledby="home-greeting" className="grid gap-1">
    <p className="text-[13px] font-medium text-ink-3">{format(new Date(now), 'EEEE d MMMM', { locale: dateLocale() })}</p>
    <h1 id="home-greeting" className="text-[26px] font-semibold leading-tight tracking-tight text-ink laptop:text-[30px]">{greeting}</h1>
  </section>
}
