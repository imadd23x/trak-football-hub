import { currentLanguage, useTranslation } from '@/lib/i18n'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { Card } from '@/components/arc/card/card'
import { SplitButton } from '@/components/arc/split-button/split-button'
import { BandChip } from '@/components/arc/blocks/team-directory/squad-directory'
import { CategoryBar, MetadataLabel } from '@/components/trak'
import { OnlyYou } from '@/components/coach/games/OnlyYou'
import { scoreToBand } from '@/lib/rating-engine'
import { BANDS } from '@/lib/types'
import { progressLabel } from '@/lib/objective-progress'
import type { AssessmentObjective } from '@/lib/coach-assessments'
import { shownObjective } from '@/lib/objective-words'
import { AREA_WORD, areasOf, overallOfRow } from '@/lib/rating-areas'

export interface CoachAssessment {
  id: string
  created_at: string
  published_at: string | null
  /** TRAK-812: work rate and coachability are empty in a four-area assessment; `scale` stages is 0 to 2. */
  work_rate: number | null; tactical: number; attitude: number; technical: number; physical: number; coachability: number | null
  scale?: string | null
  coach_sessions?: { title: string | null; session_date: string | null } | null
}

/**
 * TRAK-200 (Imad, 18 Oct): one assessment as Arc's card. Top left says Draft
 * or Published; the bands; the overall band bottom left; Publish (a draft) or
 * Published bottom right, with Edit (and Unpublish) behind its chevron.
 * Tapping opens the quick look: opponent, date, the message, the private note.
 * A draft is the coach's alone, bands included (published_at NULL); Publish
 * shows the bands and the message to the family, Unpublish hides both.
 * TRAK-585 (Imad, 25 Nov): in every squad, so TRAK-532's "Coach only" card is gone.
 */
export function CoachAssessmentCard({ assessment, playerName, message, messageFailed = false, note, objectives = [], objectivesFailed = false, onChanged }: {
  assessment: CoachAssessment
  playerName?: string
  message?: string | null
  /** The message couldn't be read: say so, never "No message". Publishing doesn't depend on it. */
  messageFailed?: boolean
  note?: string | null
  /** TRAK-526: the objectives this assessment asked about, with the answers (and any objective added). */
  objectives?: AssessmentObjective[]
  objectivesFailed?: boolean
  onChanged?: (published: boolean) => void
}) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [published, setPublished] = useState(assessment.published_at != null)
  const [busy, setBusy] = useState(false)
  // TRAK-814: the overall of the areas it holds; stages have none, so no band.
  const overall = overallOfRow(assessment)
  const stages = assessment.scale === 'stages'
  const bandName = overall == null ? null : BANDS.find(b => b.word.toLowerCase() === scoreToBand(overall))?.word ?? null
  const date = new Date(assessment.created_at).toLocaleDateString(currentLanguage() === 'en' ? 'en-GB' : currentLanguage(), { day: 'numeric', month: 'short' })
  const label = published ? t('coachHome:notePublished') : t('coachHome:stateDraft')

  const setPublishedTo = async (next: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      // One transaction (Tarek's review of #364): the bands and the message change together or not at
      // all, whatever this screen managed to read. Not this coach's, or gone: an error, never "done".
      const { error } = await supabase.rpc('set_assessment_published' as never,
        { p_assessment_id: assessment.id, p_published: next } as never)
      if (error) throw error
      setPublished(next)
      onChanged?.(next)
      toast.success(next ? t('coachAssess:cardPublishedToast') : t('coachAssess:cardUnpublishedToast'))
    } catch {
      toast.error(next ? t('coachAssess:cardNotPublished') : t('coachAssess:cardNotUnpublished'))
    } finally {
      setBusy(false)
    }
  }

  const edit = { label: t('coachSchedule:edit'), onSelect: () => navigate(`/coach/assess?assessment=${assessment.id}`) }
  return (
    // TRAK-229: a light Arc card like the rest; each bar carries its band's colour.
    <Card
      className="arc"
      aria-label={playerName ? t('coachAssess:cardAriaNamed', { label, name: playerName, date }) : t('coachAssess:cardAria', { label, date })}
      // TRAK-526 (Imad, 21 Nov): the date the coach saved it, top right; Published or Draft stays top left.
      title={label}
      corner={date}
      description={playerName}
      // TRAK-557 (Imad, 23 Nov): the overall band in the pill a player's page shows at its top right.
      meta={stages ? undefined : <BandChip band={bandName} />}
      action={<SplitButton
        label={published ? t('coachHome:notePublished') : t('coachHome:publish')}
        // TRAK-497 (Imad, 20 Nov): green like Evaluate once published too (it turned grey).
        variant="primary"
        disabled={busy}
        onClick={published ? undefined : () => void setPublishedTo(true)}
        actions={published ? [edit, { label: t('coachAssess:unpublish'), onSelect: () => void setPublishedTo(false) }] : [edit]}
      />}
      details={<div className="space-y-3 text-caption">
        {/* TRAK-500: an assessment has no session now; only an older one saved with a session names it. */}
        {assessment.coach_sessions?.title ? <p className="text-foreground">{assessment.coach_sessions.title}</p> : null}
        {objectivesFailed ? <p className="text-muted-foreground">{t('coachAssess:couldntLoadObjectives')}</p>
          : objectives.length > 0 && <div>
            <MetadataLabel text={t('coachAssess:objectivesCaps')} />
            <ul className="mt-1 grid list-none gap-1 p-0">{objectives.map(o => <li key={`${o.status}:${o.title}`} className="flex justify-between gap-3 text-foreground">
              <span className="min-w-0">{shownObjective(o.title)}</span>
              <span className="shrink-0 text-muted-foreground">{o.status === 'added' ? t('coachAssess:objectiveAdded') : progressLabel(o.status)}</span>
            </li>)}</ul>
          </div>}
        <div>
          <MetadataLabel text={t('coachAssess:messageToPlayerCaps')} />
          <p className="mt-1 text-foreground">{messageFailed ? t('coachAssess:couldntLoadMessage') : message || t('coachAssess:noMessage')}</p>
        </div>
        {note ? <div>
          <span className="flex items-center gap-2"><MetadataLabel text={t('coachAssess:privateNote')} /><OnlyYou small /></span>
          <p className="mt-1 italic text-muted-foreground">{note}</p>
        </div> : null}
      </div>}
    >
      <div className="space-y-2.5 mt-2">
        {/* TRAK-814: the areas it holds: six, four, or four in stages. */}
        {areasOf(assessment).map(key => stages
          ? <CategoryBar key={key} label={t(AREA_WORD[key])} stage={assessment[key]} />
          : <CategoryBar key={key} label={t(AREA_WORD[key])} score={assessment[key] ?? undefined} />)}
      </div>
    </Card>
  )
}
