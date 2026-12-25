import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useTranslation } from '@/lib/i18n'
import { MetadataLabel } from '@/components/trak'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* The parent's linked children, on the Profile tab in the same card as the
   player's Connections (TRAK-73, use-case test 25 Sep; the player's moved in
   TRAK-71). One row per child: Arc's avatar with a green dot (TRAK-182) and the
   word "Linked", so the state never rests on colour alone. Profile renders it inside its one
   ParentFamilyContent, so loading, error and no-child states show once. */
export function ParentConnections() {
  const { t } = useTranslation()
  const { children } = useParentChildren()
  return (
    <section className={`${CARD_EDGE} px-5 pt-5 pb-2 laptop:px-6 laptop:pt-6`}>
      <MetadataLabel text={t('family:pcConnections')} />
      <ul aria-label={t('family:pcLinkedChildren')}>
        {children.map(child => <li key={child.id} className="py-3 flex items-center gap-3 border-b border-line last:border-b-0">
          <PlayerFace name={child.name} size="md" status="online" className="arc flex-shrink-0" aria-hidden />
          <div className="min-w-0">
            <div className="text-note font-medium uppercase tracking-[0.12em] text-ink-3" style={{ fontFamily: 'var(--t-font-mono)' }}>{t('common:linked')}</div>
            <div className="truncate text-meta text-ink">{child.name}</div>
          </div>
        </li>)}
      </ul>
    </section>
  )
}
