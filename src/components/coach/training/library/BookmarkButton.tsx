import { Bookmark } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/lib/i18n'
/** What a bookmark needs: a Library drill, or a club drill under its bookmark id (TRAK-639). */
type Marked = { id: string; name: string }
import { useBookmarks, useToggleBookmark } from '../useTraining'
import { IconButton } from '@/components/trak/standard'
import { Button } from '@/components/arc/button/button'

/* TRAK-390 (Drill Library 5/11): the bookmark (Kostas, 8 Nov: a bookmark means My drills; + means Add to training). In
   a card's corner it fills in once the drill is in My drills; on the drill page it's a button that reads Add to My
   drills / In My drills. Tap again to take it out. */

function useBookmark(drill: Marked) {
  const { t } = useTranslation()
  const bookmarks = useBookmarks()
  const toggle = useToggleBookmark()
  const on = !!bookmarks.data?.includes(drill.id)
  const flip = () => {
    const next = !on
    toggle.mutate({ drill: drill.id, on: next }, {
      onSuccess: () => toast(next ? t('coachTraining:libAddedMine') : t('coachTraining:libRemovedMine')),
      onError: () => toast.error(t('coachTraining:libCouldntSave')),
    })
  }
  return { on, flip, ready: bookmarks.isSuccess }
}

/** The bookmark in a card's corner: round, as every icon button (TRAK-985). */
export function CardBookmark({ drill }: { drill: Marked }) {
  const { t } = useTranslation()
  const { on, flip, ready } = useBookmark(drill)
  if (!ready) return null
  return (
    <IconButton aria-pressed={on} label={t('coachTraining:libBookmarkAria', { label: on ? t('coachTraining:tagInMyDrills') : t('coachTraining:libAddMine'), name: drill.name })} onClick={flip} kind="outlined" className="absolute right-1.5 top-1.5 size-10 text-brand hover:text-brand tablet:right-2 tablet:top-2">
      <Bookmark aria-hidden size={19} strokeWidth={2} fill={on ? 'currentColor' : 'none'} />
    </IconButton>
  )
}

/** Add to My drills / In My drills, on the drill page. */
export function PageBookmark({ drill }: { drill: Marked }) {
  const { t } = useTranslation()
  const { on, flip, ready } = useBookmark(drill)
  return (
    <Button type="button" aria-pressed={on} disabled={!ready} onClick={flip} variant="secondary" size="lg" className="arc w-full">
      <Bookmark aria-hidden size={18} strokeWidth={2} fill={on ? 'currentColor' : 'none'} />
      {on ? t('coachTraining:tagInMyDrills') : t('coachTraining:libAddMine')}
    </Button>
  )
}
