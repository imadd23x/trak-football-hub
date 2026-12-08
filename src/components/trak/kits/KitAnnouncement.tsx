import { colorWord, partWord, patternWord, slotKitWord, type KitDesign, type KitSlot } from '@/lib/kit-templates'
import { useTranslation } from '@/lib/i18n'
import { KitIllustration } from './KitIllustration'
import './kits.css'

/** Same family-safe content for coach, parent and player event sheets. */
export function KitAnnouncement({ kit, slot, animated = true }: { kit?: KitDesign | null; slot?: KitSlot; animated?: boolean }) {
  const { t } = useTranslation()
  if (!kit || !slot) return <p className="trak-kit-unspecified">{t('events:kitTbc')}</p>
  return <section className="trak-kit-announcement" aria-label={t('events:whatToWear')}>
    <div className="trak-kit-announcement-art"><KitIllustration kit={kit} label={slotKitWord(slot)} animated={animated} /></div>
    <div className="trak-kit-announcement-copy">
      <p className="trak-kit-eyebrow">{t('events:whatToWear')}</p>
      <h3>{slotKitWord(slot)}</h3>
      <dl>{(['shirt', 'shorts', 'socks'] as const).map(part => <div key={part}>
        <dt><span aria-hidden="true" style={{ backgroundColor: kit[part] }} />{partWord(part)}</dt>
        <dd>{colorWord(kit[part])}</dd>
      </div>)}</dl>
      {kit.pattern !== 'solid' && <p className="trak-kit-pattern">{t('events:patternLine', { color: colorWord(kit.secondary), pattern: patternWord(kit.pattern).toLowerCase() })}</p>}
      <p className="trak-kit-pattern">{t('events:trimLine', { color: colorWord(kit.trim) })}</p>
    </div>
  </section>
}
