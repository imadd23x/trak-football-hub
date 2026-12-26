import { Trash2 } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Textarea } from '@/components/arc/textarea/textarea'
import { Select } from '@/components/arc/select/select'
import { MAX_SEASON_OBJECTIVES, OBJECTIVE_LINE_MAX, OBJECTIVE_TITLE_MAX, PHASES, phaseLabel, SEASON_OBJECTIVE_PRESETS, shownPreset } from '@/lib/season-plan'
import { useTranslation } from '@/lib/i18n'
import { AddChip } from '../AddChip'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-350's season objectives card, which TRAK-356's Edit after sharing shares: up to three, each a title and what it
   looks like, from the mockup's six or the coach's own. Before the first share an objective is deleted; after it, it
   is removed, and kept in its history. 24 Nov: each may name its phase of play (the coach's cards only). */

const NO_PHASE = 'none'

export type EditableObjective = { key: string; id?: string; title: string; looksLike: string; phase: string | null }

export function SeasonObjectivesEditor({ objectives, focusKey, removeWord, onChange, onAdd, bare = false }: {
  objectives: EditableObjective[]
  /** TRAK-845: inside View plan's pop-up, whose title already names them: no card and no heading of its own. */
  bare?: boolean
  /** The one just added to write, which takes the focus. */
  focusKey: string | null
  removeWord: 'Delete' | 'Remove'
  onChange: (next: EditableObjective[]) => void
  onAdd: (title: string, looksLike: string, phase: string | null) => void
}) {
  const { t } = useTranslation()
  const phaseOptions = [{ value: NO_PHASE, label: t('seasonPlan:noPhase') }, ...PHASES.map(p => ({ value: p.value, label: phaseLabel(p.value)! }))]
  const presets = SEASON_OBJECTIVE_PRESETS.map((_, index) => shownPreset(index))
  const removeText = t(removeWord === 'Delete' ? 'seasonPlan:delete' : 'seasonPlan:remove')
  const full = objectives.length >= MAX_SEASON_OBJECTIVES
  const chosen = new Set(objectives.map(o => o.title.trim()))
  const set = (key: string, patch: Partial<EditableObjective>) => onChange(objectives.map(o => (o.key === key ? { ...o, ...patch } : o)))

  return (
    <section aria-labelledby="season-objectives" className={bare ? 'grid gap-4' : `grid gap-4 ${CARD}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="season-objectives" className={bare ? 'sr-only' : SECTION_LABEL}>{t('seasonPlan:seasonObjectives')}</h2>
        <span className="text-caption text-ink-3">{t('seasonPlan:countOfMax', { count: objectives.length, max: MAX_SEASON_OBJECTIVES })}</span>
      </div>
      {/* TRAK-948: in the pop-up the count and the suggestions already say it; the heading stays for screen readers. */}
      {!bare && objectives.length === 0 && <p className="text-caption text-ink-3">{t('seasonPlan:noneYet')}</p>}
      <ol className="grid gap-4">
        {objectives.map((o, index) => (
          <li key={o.key} className="grid gap-2 rounded-xl border border-line p-3">
            <Input label={t('seasonPlan:objectiveN', { n: index + 1 })} value={o.title} maxLength={OBJECTIVE_TITLE_MAX} autoFocus={o.key === focusKey}
              placeholder={t('seasonPlan:objectivePlaceholder')} onChange={event => set(o.key, { title: event.target.value })} />
            <Textarea label={t('seasonPlan:looksLike')} value={o.looksLike} maxLength={OBJECTIVE_LINE_MAX} rows={2}
              onChange={event => set(o.key, { looksLike: event.target.value })} />
            <Select label={t('seasonPlan:phaseOfPlay')} options={phaseOptions} value={o.phase ?? NO_PHASE}
              onValueChange={value => set(o.key, { phase: value === NO_PHASE ? null : value })} />
            <span className="justify-self-end">
              <Button variant="ghost" size="sm" aria-label={t('seasonPlan:removeWhat', { word: removeText, what: o.title.trim() || t('seasonPlan:objectiveNLower', { n: index + 1 }) })}
                onClick={() => onChange(objectives.filter(other => other.key !== o.key))}>
                <Trash2 size={16} aria-hidden="true" />{removeText}
              </Button>
            </span>
          </li>
        ))}
      </ol>
      <div className="grid gap-2">
        <h3 className={bare ? 'sr-only' : 'text-caption font-medium text-ink-2'}>{t('seasonPlan:addOne')}</h3>
        <div className="flex flex-wrap gap-2">
          {presets.filter(preset => !chosen.has(preset.title)).map(preset => (
            <AddChip key={preset.title} disabled={full} title={preset.looksLike} onClick={() => onAdd(preset.title, preset.looksLike, preset.phase)}>
              {preset.title}
            </AddChip>
          ))}
          <AddChip disabled={full} onClick={() => onAdd('', '', null)}>{t('seasonPlan:writeYourOwn')}</AddChip>
        </div>
      </div>
    </section>
  )
}
