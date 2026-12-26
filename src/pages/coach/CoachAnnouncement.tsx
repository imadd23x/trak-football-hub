import { useEffect, useRef, useState } from 'react'
import { Megaphone } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import type { Database } from '@/integrations/supabase/types'
import { NavBar, ONE_COLUMN } from '@/components/trak'
import { LoadError } from '@/components/trak/LoadError'
import { PostsOutline } from '@/components/trak/Outline'
import { PageTop } from '@/components/coach/PageTop'
import { WhoAnswered } from '@/components/coach/WhoAnswered'
import { AnnouncementForm } from '@/components/coach/AnnouncementForm'
import { Button } from '@/components/arc/button/button'
import { useCoachSquad } from '@/lib/coach-squad'
import { dayAsDate } from '@/lib/coach-events'
import { currentLanguage, useTranslation } from '@/lib/i18n'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-602 (coach–player P16, Makis's PR list of 23 Nov): the coach posts a short announcement to one of their squads,
   from "+" (behind the academy's announcements switch, App.tsx). A link is optional and https:// only; Got it is asked
   by a day, as Send a task does (Tarek, 27 Nov), and only where the tasks switch is on too. Each one posted stays listed
   here; Withdraw hides it from players and keeps it for the coach. The database checks all of it again
   (publish_announcement, TRAK-668; was post_announcement); players read it in their bell from P17. Nothing counts who read or answered.
   TRAK-670 (Tarek's mockup, 1 Dec; Kostas, 2 Dec): an announcement that asked for Got it lists who answered, by name, and
   Announcements has its own row in the coach's menu. TRAK-805 (Kostas, 13 Dec): it opens at the top, like every other
   menu page; it no longer jumps to what was posted. */

type Posted = Database['public']['Functions']['coach_announcements']['Returns'][number]

const locale = () => (currentLanguage() === 'en' ? 'en-GB' : currentLanguage())
const shortDay = (date: Date) => date.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })

export default function CoachAnnouncement() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  const posted = useQuery({
    queryKey: ['coach-announcements', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Posted[]> => {
      const { data, error } = await supabase.rpc('coach_announcements')
      if (error) throw error
      return data ?? []
    },
  })
  const title = t('coachTasks:announcements')
  const fromCreate = (location.state as { write?: boolean } | null)?.write === true
  // "+" › Post announcement while this page is open: back to the form.
  const firstVisit = useRef(location.key)
  useEffect(() => {
    if (fromCreate && location.key !== firstVisit.current) document.getElementById('new-announcement')?.scrollIntoView?.({ block: 'nearest' })
  }, [fromCreate, location.key])

  let list
  if (posted.isError) list = <LoadError what={t('coachTasks:yourAnnouncements')} onRetry={() => void posted.refetch()} retrying={posted.isFetching} />
  else if (!posted.data) list = <PostsOutline label={t('coachTasks:loading')} rows={2} />
  else if (!posted.data.length) list = <EmptyState className="arc" icon={<Megaphone size={24} strokeWidth={1.5} />} title={t('coachTasks:nonePosted')} />
  else list = posted.data.map(item => <PostedCard key={item.id} item={item} showSquad={coachSquad.squads.length >= 2} onWithdrawn={() => void posted.refetch()} />)

  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className={ONE_COLUMN}>
        {/* TRAK-670: a menu page now, as Matches: no trail of its own. */}
        <PageTop title={title} />
        <div className="grid gap-6">
          <AnnouncementForm squads={coachSquad.squads} picked={coachSquad.squad} known={coachSquad.ready} onPosted={() => void posted.refetch()} />
          <section aria-labelledby="posted-announcements" className="grid scroll-mt-5 gap-3 laptop:scroll-mt-[148px]">
            <h2 id="posted-announcements" className={SECTION_LABEL}>{t('coachTasks:posted')}</h2>
            {list}
          </section>
        </div>
      </div>
      <NavBar role="coach" activeTab={location.pathname} onNavigate={navigate} />
    </div>
  )
}

function PostedCard({ item, showSquad, onWithdrawn }: { item: Posted; showSquad: boolean; onWithdrawn: () => void }) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const about = item.body.length > 40 ? `${item.body.slice(0, 40)}…` : item.body

  const withdraw = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('withdraw_announcement', { p_id: item.id })
    setBusy(false)
    if (error) { toast(t('coachTasks:couldntWithdraw')); return }
    setAsking(false)
    onWithdrawn()
  }

  const facts = [showSquad && item.squad, shortDay(new Date(item.published_at)),
    item.got_it_by && t('coachTasks:gotItBy', { day: shortDay(dayAsDate(item.got_it_by)!) }), item.withdrawn_at && t('coachTasks:withdrawn')]
  return (
    <article className={`grid gap-3 ${CARD}`}>
      <p className="text-caption text-ink-3">{facts.filter(Boolean).join(', ')}</p>
      <p className="whitespace-pre-wrap break-words text-body text-ink">{item.body}</p>
      {item.link && <a href={item.link} target="_blank" rel="noopener noreferrer" className="w-fit text-caption font-medium text-brand underline">{t('coachTasks:openLink')}</a>}
      {item.got_it_by && <WhoAnswered about={item.id} name={about} />}
      {!item.withdrawn_at && (asking
        ? <div className="grid gap-2">
            <p className="text-caption text-ink-2">{t('coachTasks:withdrawAsk')}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="danger" loading={busy} aria-label={`${t('coachTasks:withdraw')}: ${about}`} onClick={() => void withdraw()}>{t('coachTasks:withdraw')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>{t('coachTasks:keep')}</Button>
            </div>
          </div>
        : <span><Button size="sm" variant="secondary" aria-label={`${t('coachTasks:withdraw')}: ${about}`} onClick={() => setAsking(true)}>{t('coachTasks:withdraw')}</Button></span>)}
    </article>
  )
}
