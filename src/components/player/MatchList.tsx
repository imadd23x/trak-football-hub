import { useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUp } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { DetailLink } from '@/components/player/DetailOverList'
import { HomeLead, useAcademyZone } from '@/components/player/HomeLook'
import { CARD_EDGE, ResultMark } from '@/components/trak/standard'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { MATCH_MARK } from '@/lib/fixed-colours'
import { wasOpened } from '@/lib/games/news'
import { useSharedRoles } from '@/lib/games/shared-plans'
import { useTranslation } from '@/lib/i18n'
import { hasEnded, useUpcomingEvents } from '@/lib/player-events'
import { lastAgainst, letterOf, matchDay, matchMonths, matchTitle, matchWords, type PlayerMatch } from '@/lib/player-matches'
import { useSeenMarks } from '@/lib/seen-marks'

/* TRAK-1091 (Imad, 29 Dec): Matches, so that it can't be taken for Events. The next match is Home's photo card, with
   how it went last time against them. Then a card to each month, newest first, with a row to each match: the score in a
   box, full when the player played and an empty, dashed one when they didn't, and what they did as marks: a ball for a
   goal, a boot for an assist, a green arrow for coming on. What a match opens is MatchOpened. */

const score = (m: PlayerMatch) => `${m.our_score}–${m.their_score}`

/** The next match, as Home shows it. Nothing while none is coming. */
export function NextMatch({ me, matches = [] }: { me: string; matches?: PlayerMatch[] }) {
  const { t } = useTranslation()
  const upcoming = useUpcomingEvents(me)
  const zone = useAcademyZone()
  // TRAK-940: "from today on" includes today's match after full time; it belongs with the results, not here.
  const next = upcoming.data?.find(e => (e.kind === 'match' || e.kind === 'tournament') && e.status !== 'cancelled' && !hasEnded(e))
  if (!next) return null
  const last = lastAgainst(matches, next)
  return <div className="arc grid gap-3">
    <SectionLabel>{t('common:nextMatch')}</SectionLabel>
    <HomeLead event={next} childId={me} zone={zone}>
      {last && <p className="m-0 ml-auto grid justify-items-end gap-1 self-end">
        <span className="text-caption text-ink-2">{t('common:lastTime')}</span>
        <span className="flex items-center gap-2 text-ink"><span className="font-kit kit-row leading-none">{score(last)}</span><ResultMark letter={letterOf(last)} /></span>
      </p>}
    </HomeLead>
  </div>
}

/** A goal. */
export function Ball() {
  return <svg viewBox="0 0 24 24" className="size-5 flex-none" stroke={MATCH_MARK.ink} strokeWidth="1.6">
    <circle cx="12" cy="12" r="10.8" fill={MATCH_MARK.fill} />
    <path d="m12 7.4 4.4 3.2-1.7 5.2H9.3l-1.7-5.2Z" fill={MATCH_MARK.ink} stroke="none" />
    <path d="M12 7.4V1.5M16.4 10.6l5.7-1.8M14.7 15.8l3.5 4.8M9.3 15.8l-3.5 4.8M7.6 10.6 1.9 8.8" />
  </svg>
}

/** An assist. */
export function Boot() {
  return <svg viewBox="0 0 36 24" className="h-5 w-[30px] flex-none" fill="none" stroke={MATCH_MARK.ink} strokeWidth="1.7">
    <path d="M5 18h5l-1.3 4.5H6.3ZM11.5 18h5l-1.3 4.5h-2.4ZM22 18h5l-1.3 4.5h-2.4ZM28 18h5l-1.7 4.5h-1.9Z" fill="currentColor" stroke="none" />
    <path d="M4.3 2.6C4 7 2 10 2 14.6 2 17 3.2 18.2 5.2 18.2h25.6c2.7 0 3.8-1.6 3-3.7-1-2.6-4.4-3.5-8.7-4.7-4.3-1.2-7-3.6-8.8-7.8-1.9 1.7-3.6 2.3-6 2.3-2.2 0-4-.6-6-1.7Z" fill={MATCH_MARK.fill} strokeLinejoin="round" />
    <path d="M2.2 14.6c8.5 1.5 20 1.5 31.5.2" />
    <path d="m16.3 8.4 2.6-2.5M19.7 10.6l2.2-2.9M23.5 12l1.6-2.9" strokeLinecap="round" />
  </svg>
}

/** What the player did, as marks. A start with no goal or assist has none: the full box says they played. */
function Did({ match: m }: { match: PlayerMatch }) {
  const { t } = useTranslation()
  if (m.started && !m.goals && !m.assists) return null
  return <span className="flex flex-wrap items-center gap-1.5 text-caption text-ink">
    {Array.from({ length: m.goals }, (_, i) => <Ball key={i} />)}
    {Array.from({ length: m.assists }, (_, i) => <Boot key={i} />)}
    {!m.started && <>
      <span className="grid size-5 flex-none place-items-center rounded-full bg-success text-surface"><ArrowUp size={14} strokeWidth={3} /></span>
      {t('common:lineCameOn')}
    </>}
  </span>
}

/** One match. Its link says it all in words, since the marks are pictures. */
function MatchRow({ match: m, me, role, list }: { match: PlayerMatch; me: string; role?: string; list: string }) {
  const { t } = useTranslation()
  const unopened = m.played && !wasOpened(me, me, 'review', m.event_id, new Date(0).toISOString())
  const words = matchWords(m, role)
  return <DetailLink to={`${list}/${encodeURIComponent(m.event_id)}`}
    aria-label={`${matchTitle(m)}, ${score(m)}. ${words}${unopened ? `. ${t('common:new')}` : ''}`}
    className="flex w-full items-center gap-4 p-3 pr-4 text-left hover:bg-raised focus-visible:bg-raised">
    <span className={`grid h-14 min-w-24 flex-none place-items-center rounded-xl px-2 font-kit kit-card leading-none ${m.played ? 'bg-brand text-on-brand' : 'border-2 border-dashed border-line-strong text-ink-3'}`}>
      {score(m)}
    </span>
    <span className="grid min-w-0 flex-1 gap-1">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words text-body font-medium text-ink">{matchTitle(m)}</span>
        {unopened && <StatusPill tone="needs" size="sm">{t('common:new')}</StatusPill>}
      </span>
      {m.played ? <Did match={m} /> : <span className="text-caption text-ink-2">{words}</span>}
    </span>
    <ResultMark letter={letterOf(m)} />
  </DetailLink>
}

/** The results, a card to each month. Two months first; Show more adds two. */
export function MatchMonths({ matches, me, list }: { matches: PlayerMatch[]; me: string; list: string }) {
  const { t } = useTranslation()
  // Draw again when what was seen arrives from the account.
  useSeenMarks()
  const roles = useSharedRoles(me)
  // How many months show is kept with this visit to the page, so that Back from another tab finds the same place.
  const [shown, setShown] = useState<number>(() => window.history.state?.months ?? 2)
  const months = matchMonths(matches)
  // Focus goes to the first month added: the button may be gone.
  const more = () => {
    flushSync(() => setShown(shown + 2))
    window.history.replaceState({ ...window.history.state, months: shown + 2 }, '')
    document.getElementById(`month-${months[shown].key}`)?.focus({ preventScroll: true })
  }
  return <div className="grid gap-6 laptop:gap-8">
    {months.slice(0, shown).map(({ key, matches: played }, i) => <section key={key} id={`month-${key}`} tabIndex={-1}
      aria-labelledby={`month-${key}-name`} className="grid gap-3 focus:outline-none">
      <SectionLabel id={`month-${key}-name`} action={i === 0 && matches.length > 1 && <span className="text-caption text-ink-2">
        {t('common:youPlayedOf', { played: matches.filter(m => m.played).length, total: matches.length })}
      </span>}>{matchDay(played[0], 'LLLL')}</SectionLabel>
      <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
        {played.map(m => <li key={m.event_id}><MatchRow match={m} me={me} role={roles.data?.get(m.event_id)} list={list} /></li>)}
      </ul>
    </section>)}
    {months.length > shown && <Button type="button" variant="secondary" onClick={more}>{t('common:showMore')}</Button>}
  </div>
}
