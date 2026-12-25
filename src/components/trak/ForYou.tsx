import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { eventDay, eventHeading } from '@/lib/player-events'
import { newsAlert, newsLine, useFamilyNews, type NewsItem } from '@/lib/games/news'
import { i18n, useTranslation } from '@/lib/i18n'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-441 slice 2 (spec "For you", Imad 12 Nov) and TRAK-436: the family's "Needs you". One card per new thing from
   the coach (a game plan shared or changed, a match review), each with one button to the match page at it. A card goes
   once that page has shown it (useFamilyNews). Nothing when there's nothing new. It reads the news itself, so its
   arrival redraws these cards, not the Home under them. TRAK-985: on a parent's Home only the first card's button is
   orange, as the coach's to-dos. */

const title = (item: NewsItem) => item.event.kind === 'match' && item.event.opponent ? i18n.t('events:vs', { opponent: item.event.opponent }) : eventHeading(item.event)

export function ForYou({ childId, as, childFirst = '' }: { childId: string; as: 'player' | 'parent'; childFirst?: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { news } = useFamilyNews(childId, as === 'player')
  if (!news.length) return null
  return <section aria-labelledby="for-you" className="arc">
    <h2 id="for-you" className={`mb-2 ${SECTION_LABEL}`}>{t(as === 'parent' ? 'family:forYou_parent' : 'family:forYou')} <span className="font-normal text-ink-3">{news.length}</span></h2>
    <div className="-mx-1">
      <ScrollArea orientation="horizontal" snap="x mandatory" fade={24} label={t('family:newFromCoach')}>
        <ul className="flex gap-3 px-1 pb-1">
          {news.map((item, index) => {
            const alert = newsAlert(item, as, childFirst)
            const when = item.kind === 'review' ? newsLine(item) ?? eventHeading(item.event) : `${eventDay(item.event)}, ${item.event.time ?? t('family:timeTbcLower')}`
            return <li key={alert.id} className="w-[248px] flex-none" style={{ scrollSnapAlign: 'start' }}>
              <div className={`flex h-full flex-col gap-3 ${CARD_EDGE} p-4`}>
                <span className="grid min-w-0">
                  <span className="truncate text-body font-medium text-ink">{title(item)}</span>
                  <span className="truncate text-caption text-ink-3">{when}</span>
                </span>
                <span className="text-caption text-ink-2">{alert.title}</span>
                <span className="mt-auto"><Button size="sm" variant={index ? 'secondary' : 'primary'} onClick={() => navigate(alert.path)}>{alert.action}</Button></span>
              </div>
            </li>
          })}
        </ul>
      </ScrollArea>
    </div>
  </section>
}
