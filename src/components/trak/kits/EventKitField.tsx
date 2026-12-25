import { useEffect, useState } from 'react'
import { BLANK_KIT, copyKitSet, snapshotKit, type EventKitSnapshot, type TeamKitSet } from '@/lib/kit-templates'
import { loadTeamKits, saveTeamKits } from '@/lib/team-kits'
import { KitPicker } from './KitPicker'
import { KitAnnouncement } from './KitAnnouncement'
import { TeamKitEditor } from './TeamKitEditor'
import { Button } from '@/components/arc/button/button'
import { EditIcon } from '@/components/trak/IconAction'
import { Bone, Outline } from '@/components/trak/Outline'
import { useTranslation } from '@/lib/i18n'
import { LoadAlert } from '@/components/trak/LoadError'

/** Key by coach + event squad at the caller, so changing scope discards stale reads. */
export function EventKitField({ coachId, squad, value, onChange }: {
  coachId: string; squad: string | null; value: EventKitSnapshot | null; onChange: (value: EventKitSnapshot | null) => void
}) {
  const { t } = useTranslation()
  const [kits, setKits] = useState<TeamKitSet | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState<TeamKitSet | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(false)
    loadTeamKits(coachId, squad).then(result => { if (active) setKits(result) }, () => { if (active) setLoadError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [coachId, squad, attempt])

  async function save() {
    if (!draft || saving) return
    setSaving(true)
    setSaveError(false)
    try {
      const result = await saveTeamKits(coachId, squad, draft)
      setKits(result)
      setDraft(null)
      setSaved(true)
    } catch { setSaveError(true) } finally { setSaving(false) }
  }

  return <section aria-label={t('events:eventKit')} className="space-y-3 arc">
    <div><h3 className="text-caption font-medium">{t('events:teamKits', { squad: squad || t('events:wholeRoster') })}</h3>
      </div>
    {value && <>
      <KitAnnouncement kit={value.design} slot={value.slot} animated={false} />
      <Button type="button" variant="secondary" size="sm" onClick={() => onChange(null)}>{t('events:useText')}</Button>
    </>}
    {loading ? <Outline label={t('events:loadingKits')} className="grid grid-cols-3 gap-2">{[0, 1, 2].map(i => <Bone key={i} className="h-24 rounded-xl" />)}</Outline> : loadError ? <LoadAlert title={t('events:kitsLoadFailed')} onRetry={() => setAttempt(n => n + 1)} /> : draft ? <div className="space-y-3">
      <TeamKitEditor value={draft} onChange={setDraft} disabled={saving} />
      {saveError && <p role="alert" className="text-caption text-destructive">{t('events:kitsSaveFailed')}</p>}
      <div className="flex gap-2">
        <Button type="button" size="md" onClick={save} disabled={saving}>{saving ? t('events:savingKits') : t('events:saveKits')}</Button>
        <Button type="button" size="md" variant="secondary" disabled={saving} onClick={() => { setDraft(null); setSaveError(false) }}>{t('events:cancelKits')}</Button>
      </div>
    </div> : <>
      {kits ? <KitPicker kits={kits} value={value && JSON.stringify(value.design) === JSON.stringify(kits[value.slot]) ? value.slot : null}
        onChange={slot => onChange(snapshotKit(kits, slot))} /> : <p className="text-caption text-muted-foreground">{t('events:setUpForSquad')}</p>}
      {/* TRAK-455: editing the kits is a pencil; setting them up the first time keeps its words. */}
      {kits ? <EditIcon label={t('events:editKits')} onClick={() => { setSaved(false); setDraft(copyKitSet(kits)) }} />
        : <Button type="button" variant="secondary" size="md" onClick={() => {
          setSaved(false)
          setDraft(copyKitSet({ version: 1, home: BLANK_KIT, away: BLANK_KIT, alternate: BLANK_KIT }))
        }}>{t('events:setUpKits')}</Button>}
      {saved && <p role="status" className="text-note text-muted-foreground">{t('events:kitsSaved')}</p>}
    </>}
  </section>
}
