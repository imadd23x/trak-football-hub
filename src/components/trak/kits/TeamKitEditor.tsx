import { useState } from 'react'
import { KIT_COLORS, KIT_COLLECTIONS, KIT_PATTERNS, collectionWord, colorWord, copyKitSet, partWord, patternWord, slotWord, type KitColorPart, type KitDesign, type KitSlot, type TeamKitSet } from '@/lib/kit-templates'
import { useTranslation } from '@/lib/i18n'
import { KitPicker } from './KitPicker'
import { RowButton } from '@/components/trak/standard'

const parts: KitColorPart[] = ['shirt', 'secondary', 'trim', 'shorts', 'socks']

export function TeamKitEditor({ value, onChange, disabled }: { value: TeamKitSet; onChange: (kits: TeamKitSet) => void; disabled: boolean }) {
  const { t } = useTranslation()
  const [slot, setSlot] = useState<KitSlot>('home')
  const [part, setPart] = useState<KitColorPart>('shirt')
  const kit = value[slot]
  const activePart = part === 'secondary' && kit.pattern === 'solid' ? 'shirt' : part
  // How the part is said inside a sentence ("Home shirt color"); the pattern's own colour is "secondary".
  const partName = activePart === 'secondary' ? t('events:secondaryWord') : partWord(activePart).toLowerCase()
  const update = (patch: Partial<KitDesign>) => onChange({ ...value, [slot]: { ...kit, ...patch } })

  return <fieldset disabled={disabled} className="trak-team-kit-editor space-y-4 min-w-0">
    <legend className="sr-only">{t('events:customize')}</legend>
    <label className="block text-caption">{t('events:startWithSet')}
      <select className="trak-kit-select mt-1" value="" onChange={e => {
        const collection = KIT_COLLECTIONS.find(item => item.id === e.target.value)
        if (collection) onChange(copyKitSet(collection.kits))
      }}>
        <option value="">{t('events:choosePreset')}</option>
        {KIT_COLLECTIONS.map(item => <option key={item.id} value={item.id}>{collectionWord(item.id)}</option>)}
      </select>
    </label>
    <KitPicker kits={value} value={slot} onChange={setSlot} />
    <label className="block text-caption">{t('events:shirtStyle', { slot: slotWord(slot) })}
      <select className="trak-kit-select mt-1" value={kit.pattern} onChange={e => update({ pattern: e.target.value as KitDesign['pattern'] })}>
        {KIT_PATTERNS.map(pattern => <option key={pattern} value={pattern}>{patternWord(pattern)}</option>)}
      </select>
    </label>
    <div role="group" aria-label={t('events:partToColor')} className="flex flex-wrap gap-2">
      {parts.filter(p => p !== 'secondary' || kit.pattern !== 'solid').map(p => <RowButton key={p}
        aria-pressed={activePart === p} className="trak-kit-part" onClick={() => setPart(p)}>{partWord(p)}</RowButton>)}
    </div>
    <div role="group" aria-label={t('events:partColor', { slot: slotWord(slot), part: partName })} className="trak-kit-swatches">
      {KIT_COLORS.map(color => <RowButton key={color.hex} label={colorWord(color.hex)} title={colorWord(color.hex)}
        aria-pressed={kit[activePart].toLowerCase() === color.hex.toLowerCase()} className="trak-kit-swatch"
        onClick={() => update({ [activePart]: color.hex })}><span style={{ background: color.hex }} /></RowButton>)}
    </div>
    <label className="flex items-center justify-between gap-3 text-caption">{t('events:customColor', { part: partName })}
      <span className="flex items-center gap-2"><span>{colorWord(kit[activePart])}</span><input type="color" value={kit[activePart]}
        className="h-11 w-12 bg-transparent" onChange={e => update({ [activePart]: e.target.value.toUpperCase() })} /></span>
    </label>
  </fieldset>
}
