import { useState, type ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useFeature } from '@/components/trak/parked'
import {
  COMPETITIONS, DURATIONS, FAMILY_NOTE_MAX, WEEKDAYS, blankRepeat, dateAsDay, dayAsDate, type EventForm, type EventRow, type Repeat,
} from '@/lib/coach-events'
import { COMPETITION_WORD, WEEKDAY_WORD, canRepeat, repeatDays, type EventGroup, type GroupDraft, type Scope } from '@/lib/event-edit'
import { familyNoteProblem } from '@/lib/event-share'
import { isMapsUrl, joinVenue, splitVenue } from '@/lib/venue-link'
import { describeEventKit } from '@/lib/kit-templates'
import { EventKitField } from '@/components/trak/kits/EventKitField'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { TimePicker } from '@/components/arc/time-picker/time-picker'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Input } from '@/components/arc/input/input'
import { Textarea } from '@/components/arc/textarea/textarea'
import { Switch } from '@/components/arc/switch/switch'
import { Button } from '@/components/arc/button/button'
import { currentLanguage, useTranslation } from '@/lib/i18n'
import { TextButton } from '@/components/trak/standard'

/* TRAK-689 (Imad, 2 Dec): an event's details in groups, each edited on its own from the event's page. These are one
   group's fields; EventLogistics lists the groups, opens one and saves it. No theme is asked (his word, 2 Dec). */

/** One choice from a few, as Arc's chips; `clearable` lets the coach leave it unanswered (Home or Away). */
function Choice({ label, options, value, onChange, clearable = false }: {
  label: string; options: { value: string; label: string }[]; value: string | null; onChange: (value: string | null) => void; clearable?: boolean
}) {
  return <ChipGroup label={label} multiple={false} options={options} value={value === null ? [] : [value]}
    onValueChange={([next]) => { if (next !== undefined) onChange(next); else if (clearable) onChange(null) }} />
}

/** A control with its name above it, said the way Arc's own fields say theirs. */
function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-2"><span aria-hidden="true" className="text-caption font-medium text-ink">{label}</span>{children}</div>
}

export function ScopeChoice({ scope, onChange }: { scope: Scope; onChange: (scope: Scope) => void }) {
  const { t } = useTranslation()
  return <Choice label={t('coachSchedule:whichWeeks')} value={scope} onChange={next => { if (next) onChange(next as Scope) }}
    options={[{ value: 'one', label: t('coachSchedule:onlyThisWeek') }, { value: 'following', label: t('coachSchedule:thisAndFollowing') }]} />
}

/** The meet-time list opens half an hour before the start: the usual gap. */
function halfHourBefore(time: string) {
  if (!time) return '17:00'
  const [h, m] = time.split(':').map(Number)
  const at = Math.max(0, h * 60 + m - 30)
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}

export function EventGroupFields({ group, row, draft, onChange, venues, childNames }: {
  group: EventGroup; row: EventRow; draft: GroupDraft
  onChange: (patch: Partial<GroupDraft>) => void
  /** Venues saved before, offered in Where (TRAK-255). */
  venues: { name: string; link: string }[]
  /** The coach's children, so a message naming one says families won't see it (TRAK-161); null until known. */
  childNames: string[] | null
}) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const games = useFeature('games')
  const locale = currentLanguage() === 'en' ? 'en-GB' : currentLanguage()
  const { form, repeat, scope } = draft
  // Until the coach turns the repeat on, its weekday follows the date.
  const setForm = (patch: Partial<EventForm>) =>
    onChange({ form: { ...form, ...patch }, ...(patch.date && !repeat.on && { repeat: blankRepeat(patch.date) }) })
  const setRepeat = (patch: Partial<Repeat>) => onChange({ repeat: { ...repeat, ...patch } })
  const dayFormat = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' } as const
  // TRAK-255: the venue is stored as its name, then its map link; the form keeps them in two boxes. The link box
  // keeps what's typed until it is a Maps link; only a Maps link is saved.
  const [mapLinkText, setMapLinkText] = useState<string | null>(null)
  const venue = splitVenue(form.venue)

  if (group === 'what') return form.kind === 'match' ? <>
    <Input label={t('coachSchedule:opponent')} value={form.opponent} onChange={e => setForm({ opponent: e.target.value })} placeholder={t('coachSchedule:opponentExample')} />
    <Choice label={t('coachSchedule:homeOrAwayOptional')} clearable value={form.homeAway || null} onChange={next => setForm({ homeAway: (next ?? '') as EventForm['homeAway'] })}
      options={[{ value: 'home', label: t('coachSchedule:home') }, { value: 'away', label: t('coachSchedule:away') }]} />
    {/* TRAK-288: asked here, so publishing the evaluation reads it from the match; left out, the evaluation asks. */}
    {games && <Choice label={t('coachSchedule:competition')} value={form.competition || null} onChange={next => { if (next) setForm({ competition: next as EventForm['competition'] }) }}
      options={COMPETITIONS.map(c => ({ value: c.value, label: t(COMPETITION_WORD[c.value]) }))} />}
    <Input label={t('coachSchedule:titleOptional')} value={form.title} onChange={e => setForm({ title: e.target.value })}
      placeholder={t('coachSchedule:vsOpponent', { opponent: form.opponent || t('coachSchedule:opponent') })} />
  </> : <Input label={form.kind === 'other' ? t('coachSchedule:whatIsIt') : t('coachSchedule:title')} value={form.title} onChange={e => setForm({ title: e.target.value })}
    placeholder={form.kind === 'other' ? t('coachSchedule:titleExampleOther') : t('coachSchedule:trainingTitleExample')} />

  if (group === 'when') return <>
    <DatePicker label={repeat.on ? t('coachSchedule:firstDate') : t('coachSchedule:date')} value={dayAsDate(form.date)}
      onChange={date => { if (date) setForm({ date: dateAsDay(date) }) }} disabled={scope === 'following'} clearable={false}
      placeholder={t('coachSchedule:pickDate')} format={dayFormat} locale={locale} />
    {/* One per row: each picker's panel opens across the form's full width. A start time is picked whole (TRAK-157). */}
    <TimePicker label={form.kind === 'match' ? t('coachSchedule:kickoff') : t('coachSchedule:start')} value={form.time}
      onChange={time => setForm({ time })} minuteStep={5} format="24h" placeholder={t('coachSchedule:pickStartTime')} emptyAt="17:00" />
    <div className="grid gap-1">
      <TimePicker label={t('coachSchedule:meet')} value={form.meetTime} onChange={meetTime => setForm({ meetTime })}
        minuteStep={5} format="24h" placeholder={t('coachSchedule:sameAsStart')} emptyAt={halfHourBefore(form.time)} disabled={!form.time} />
      {form.meetTime && <TextButton onClick={() => setForm({ meetTime: '' })} className="justify-self-start text-meta text-ink-2 underline">{t('coachSchedule:noSeparateMeet')}</TextButton>}
    </div>
    <Labelled label={t('coachSchedule:length')}>
      <SegmentedControl label={t('coachSchedule:length')} value={String(form.duration)} onValueChange={next => setForm({ duration: Number(next) })}
        options={DURATIONS.map(d => ({ value: String(d), label: t('coachSchedule:lengthMinutes', { count: d }) }))} />
    </Labelled>
    {canRepeat(row) && <>
      <Switch label={t('coachSchedule:repeatsWeekly')} checked={repeat.on} onCheckedChange={on => setRepeat({ on })} />
      {repeat.on && <>
        <ChipGroup label={t('coachSchedule:repeatOn')} options={WEEKDAYS.map((_, day) => ({ value: String(day), label: t(WEEKDAY_WORD[day]) }))}
          value={repeatDays(draft).map(String)} onValueChange={next => setRepeat({ days: next.map(Number) })} />
        <DatePicker label={t('coachSchedule:endsOn')} value={dayAsDate(repeat.until)}
          onChange={date => { if (date) setRepeat({ until: dateAsDay(date) }) }} clearable={false} placeholder={t('coachSchedule:pickLastDate')}
          format={dayFormat} locale={locale} />
      </>}
    </>}
  </>

  if (group === 'where') {
    const setName = (typed: string) => {
      // A link pasted into the name box moves to the link box; a saved venue brings the link it was last used with.
      const pasted = splitVenue(typed)
      if (pasted.link) { setMapLinkText(null); return setForm({ venue: joinVenue(pasted.name, pasted.link) }) }
      const link = venue.link || (mapLinkText ? '' : venues.find(v => v.name.toLowerCase() === typed.trim().toLowerCase())?.link ?? '')
      setForm({ venue: joinVenue(typed, link) })
    }
    return <>
      <div className="grid gap-2">
        <Input label={t('coachSchedule:venue')} value={venue.name} onChange={e => setName(e.target.value)} />
        {venues.length > 0 && <div role="group" aria-label={t('coachSchedule:savedVenues')} className="flex flex-wrap gap-2">
          {venues.slice(0, 5).map(saved => <Button key={saved.name} size="sm" variant="secondary" aria-pressed={saved.name === venue.name.trim()}
            onClick={() => { setMapLinkText(null); setForm({ venue: joinVenue(saved.name, saved.link) }) }}>{saved.name}</Button>)}
        </div>}
      </div>
      <Input label={t('coachSchedule:mapLinkOptional')} value={mapLinkText ?? venue.link} inputMode="url" placeholder={t('coachSchedule:mapLinkPlaceholder')}
        onChange={e => { setMapLinkText(e.target.value); setForm({ venue: joinVenue(venue.name, isMapsUrl(e.target.value) ? e.target.value.trim() : '') }) }}
        error={mapLinkText && !isMapsUrl(mapLinkText) ? t('coachSchedule:notMapLink') : undefined} />
    </>
  }

  if (group === 'kit') return <>
    {user && <EventKitField key={`${user.id}:${row.squad ?? ''}`} coachId={user.id} squad={row.squad ?? null} value={form.kitSnapshot ?? null}
      onChange={kitSnapshot => setForm({ kitSnapshot, kit: kitSnapshot ? describeEventKit(kitSnapshot) : '' })} />}
    {!form.kitSnapshot && <Input label={t('coachSchedule:kitOptional')} value={form.kit} onChange={e => setForm({ kit: e.target.value })}
      placeholder={form.kind === 'match' ? t('coachSchedule:kitExampleMatch') : t('coachSchedule:kitExampleTraining')} />}
  </>

  // TRAK-161: said as the coach types, when families won't see the message.
  const problem = familyNoteProblem(form.familyNote, childNames)
  return <Textarea label={t('coachSchedule:messageToPlayers')} rows={3} value={form.familyNote} maxLength={FAMILY_NOTE_MAX} placeholder={t('coachSchedule:messageExample')}
    onChange={e => setForm({ familyNote: e.target.value })}
    error={problem === 'link' ? t('coachSchedule:messageHiddenLink') : problem === 'name' ? t('coachSchedule:messageHiddenName') : undefined} />
}
