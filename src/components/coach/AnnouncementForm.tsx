import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useFeature } from '@/components/trak/parked'
import { Button } from '@/components/arc/button/button'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { reelWords } from '@/lib/date-reel-words'
import { localTodayISO } from '@/lib/event-time'
import { dateAsDay, dayAsDate } from '@/lib/coach-events'
import { currentLanguage, useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-602: a short announcement to one of the coach's squads; the rules are on CoachAnnouncement.tsx, and the database
   checks them all again (publish_announcement). TRAK-714 (Imad, 3 Dec): moved here so Announcements and, on a laptop,
   Create's pop-up use the one form. */

const MAX = 500
/** Squad fills the row in equal parts, as on the New task form (TRAK-879). */
const FILL = '[&>div]:w-full [&_button]:flex-1 [&_button]:px-2 [&_button]:whitespace-normal [&_button]:leading-tight'
const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary'
const locale = () => (currentLanguage() === 'en' ? 'en-GB' : currentLanguage())

/** The coach's New announcement form (TRAK-602): on Announcements as a card with its heading, and on a laptop in
 *  Create's pop-up (`inPopup`, TRAK-714), where the pop-up's title is the heading. */
export function AnnouncementForm({ squads, picked, known, onPosted, inPopup = false }: { squads: string[]; picked: string | null; known: boolean; onPosted: () => void; inPopup?: boolean }) {
  const { t } = useTranslation()
  const tasksOn = useFeature('tasks')
  const [squadPick, setSquadPick] = useState<string>()
  const squad = squadPick ?? picked ?? squads[0] ?? ''
  const [body, setBody] = useState('')
  const [link, setLink] = useState('')
  const [gotIt, setGotIt] = useState(false)
  const [day, setDay] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [posting, setPosting] = useState(false)
  // Characters as the database counts them (an emoji is one), of what it keeps (trimmed).
  const length = [...body.trim()].length
  const tooLong = length > MAX
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setError(null) }

  const post = async () => {
    if (!length) { setError(t('coachTasks:needMessage')); return }
    if (link.trim() && !/^https:\/\/\S+$/.test(link.trim())) { setError(t('coachTasks:linkHttps')); return }
    if (gotIt && !day) { setError(t('coachTasks:needAnswerBy')); return }
    setPosting(true)
    const { error: failed } = await supabase.rpc('publish_announcement', {
      p_squad: squad, p_body: body.trim(), p_link: link.trim() || undefined, p_got_it_by: gotIt ? day : undefined,
    })
    setPosting(false)
    if (failed) { setError(t('coachTasks:couldntPost')); return }
    toast.success(t('coachTasks:postedTo', { squad }))
    setBody(''); setLink(''); setGotIt(false); setDay('')
    onPosted()
  }

  return (
    <section aria-labelledby={inPopup ? undefined : 'new-announcement'} className={inPopup ? 'grid gap-4' : `grid gap-4 ${CARD}`}>
      {!inPopup && <h2 id="new-announcement" className={`${SECTION_LABEL} laptop:scroll-mt-[148px]`}>{t('coachTasks:newAnnouncement')}</h2>}
      {squads.length >= 2 && <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('nav:squad')}</span>
        <SegmentedControl label={t('nav:squad')} className={FILL} value={squad} onValueChange={change(setSquadPick)} options={squads.map(s => ({ value: s, label: s }))} />
      </div>}
      <div className="grid gap-1.5">
        <label className="arc-trak-field grid gap-1.5">
          <span>{t('coachTasks:message')}</span>
          <textarea value={body} rows={4} aria-describedby="announcement-count" onChange={e => change(setBody)(e.target.value)}
            placeholder={t('coachTasks:messageExample')} className={field} />
        </label>
        <p id="announcement-count" className={`text-note ${tooLong ? 'text-danger' : 'text-ink-3'}`}>
          {t('coachTasks:characters', { n: length })}{tooLong && `. ${t('coachTasks:tooLong')}`}
        </p>
      </div>
      <label className="arc-trak-field grid gap-1.5">
        <span>{t('coachTasks:link')}</span>
        <input type="url" inputMode="url" value={link} onChange={e => change(setLink)(e.target.value)} placeholder="https://" className={field} />
      </label>
      {tasksOn && <Checkbox label={t('coachTasks:askGotIt')} checked={gotIt} onCheckedChange={v => change(setGotIt)(v === true)} />}
      {tasksOn && gotIt && <DatePicker label={t('coachTasks:answerBy')} className="arc-trak-field" value={(day && dayAsDate(day)) || undefined}
        minDate={dayAsDate(localTodayISO())} onChange={d => change(setDay)(d ? dateAsDay(d) : '')} placeholder={t('coachSchedule:pickDate')}
        format={{ weekday: 'short', day: 'numeric', month: 'short' }} locale={locale()} reel={reelWords()} />}
      {known && !squads.length && <p className="text-caption text-ink-2">{t('coachTasks:noSquad')}</p>}
      {error && <p role="alert" className="text-note text-danger">{error}</p>}
      <Button size="md" className="w-full laptop:w-auto laptop:justify-self-start" loading={posting} disabled={tooLong || !squad}
        onClick={() => void post()}>{t('coachTasks:post')}</Button>
    </section>
  )
}
