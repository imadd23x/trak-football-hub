import { useId } from 'react'
import { useTranslation } from '@/lib/i18n'
import { LockIcon } from '@/components/icons/LockIcon'
import { Tooltip } from '@/components/arc/tooltip/tooltip'

/** Imad's lock at a card's top right (TRAK-328): "Only you can see this" on hover, focus or a tap. `what` names it for
 *  screen readers. On Tactics & analysis, and the evaluation's How they scored (TRAK-374).
 *  TRAK-605 (Imad, 3 Dec): a screen reader hears "Only you can see this" whether the bubble is open or not, so reading
 *  down the page without stopping on the lock says it too.
 *  Imad, 22 Dec: the lock replaces every coach line that said who sees a thing ("Only you see it", "Only Peter sees
 *  it"). `name`: a player sees it too ("Only Peter sees this"). Without `what` the lock is named by its own words.
 *  `small` sits in a line of 13–14 px text, such as beside a Draft pill. */
export function OnlyYou({ what, name, small = false }: { what?: string; name?: string; small?: boolean }) {
  const { t } = useTranslation()
  const said = useId()
  const words = name ? t('coachMatches:onlyNameSees', { name }) : t('coachMatches:onlyYouSee')
  return <Tooltip content={words} openOnTap>
    <button type="button" aria-label={what ? t('coachMatches:whoSees', { what }) : words} aria-describedby={what ? said : undefined}
      className={`${small ? '-m-2 size-8' : '-m-1.5 size-9'} grid shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
      <LockIcon size={small ? 17 : 20} />
      {what && <span id={said} hidden>{words}</span>}
    </button>
  </Tooltip>
}
