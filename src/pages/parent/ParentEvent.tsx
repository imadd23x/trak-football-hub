import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from '@/lib/i18n'
import { ChevronLeft } from 'lucide-react'
import { MobileShell, NavBar } from '@/components/trak'
import { ParentFamilyContent, ParentLoadError } from '@/components/parent/ParentFamily'
import { Arriving } from '@/components/trak/Outline'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { EventDetails } from '@/components/player/EventDetails'
import { CantMakeIt } from '@/components/parent/CantMakeIt'
import { SharedGamePlan } from '@/components/player/SharedGamePlan'
import { SharedGameReview } from '@/components/player/SharedGameReview'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { fetchParentEvent } from '@/lib/parent-data'
import { changesSinceSeen, markEventOpened, type PlayerEvent } from '@/lib/player-events'
import { useEventBack } from '@/lib/event-back'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { FamilyMatch, FamilyMatchOutline } from '@/components/player/FamilyMatch'
import { TextButton } from '@/components/trak/standard'

/**
 * One of the selected child's events (TRAK-131, J8.8): the player's event
 * details, read through child_events so only that child's consent counts.
 * Opening it clears "Changed" for this parent. Refetches on refocus, so a
 * withdrawal hides it at once (TRAK-88).
 */
export default function ParentEvent() {
  const { id } = useParams()
  const navigate = useNavigate()
  const backTo = useEventBack('/parent/matches')
  const look = useFamilyLook()
  const { t } = useTranslation()
  const { parentId, selectedChild, loading } = useParentChildren()
  const childId = selectedChild?.id
  const query = useQuery({
    queryKey: ['parent', parentId, childId, 'event', id],
    queryFn: ({ signal }) => fetchParentEvent(childId!, id!, signal),
    enabled: !!parentId && !!childId && !!id,
    networkMode: 'always',
  })
  // TRAK-134: what moved since this device last saw it, read before opening marks it
  // seen, and kept for this visit (a refetch on refocus reads nothing new).
  const [changes, setChanges] = useState<{ key: string; lines: string[] } | null>(null)
  useEffect(() => {
    if (!parentId || !query.data) return
    const key = `${childId}:${query.data.id}:${query.data.sequence}`
    const lines = changesSinceSeen(parentId, query.data)
    setChanges(held => held?.key === key ? held : { key, lines })
    markEventOpened(parentId, query.data)
  }, [parentId, childId, query.data])

  // TRAK-441 slices 3.3 and 7, behind family_look: the coach's page header; a match's has tabs, any other event's is Logistics.
  const inLook = look && selectedChild && query.data ? query.data : null
  // TRAK-990: the look's page and its outline have their own way back; what couldn't be read or isn't this child's has none.
  const back = <TextButton onClick={backTo.go}
    className="flex items-center gap-1 min-h-11 text-caption text-muted-foreground">
    <ChevronLeft size={16} /> {backTo.label}
  </TextButton>
  const listed = useQueryClient().getQueryData<PlayerEvent[]>(['parent', parentId, childId, 'events'])?.find(event => event.id === id)
  const outline = look ? <FamilyMatchOutline kind={listed?.kind} as="parent" back={backTo} /> : <LoadingSkeleton label={t('common:loading')} lines={3} />
  return (
    <MobileShell width={look ? 'wide' : 'page'}>
      <div className={look ? 'pb-4' : 'pt-3 pb-4 space-y-5'}>
        {!look && back}
        <Arriving outline={outline}>
        {look && !inLook && !loading && !(childId && query.isPending) && <div className="pt-3">{back}</div>}
        <ParentFamilyContent>
          {query.isError ? <ParentLoadError message={t('family:evLoadFailed')} onRetry={() => { void query.refetch() }} />
            : query.isPending ? outline
              : inLook ? <FamilyMatch event={inLook} changes={changes?.key === `${childId}:${inLook.id}:${inLook.sequence}` ? changes.lines : []} as="parent" back={backTo}
                child={{ id: selectedChild!.id, name: selectedChild!.name.split(/\s+/)[0] || selectedChild!.name }}
                cantMakeIt={<CantMakeIt key={selectedChild!.id} event={inLook} child={selectedChild!} />} />
              : query.data ? <>
                <EventDetails event={query.data} changes={changes?.key === `${childId}:${query.data.id}:${query.data.sequence}` ? changes.lines : []} />
                {/* TRAK-289: once the coach publishes, After the game; the note stays the child's. */}
                {selectedChild && <SharedGameReview event={query.data} childId={selectedChild.id}
                  childName={selectedChild.name.split(/\s+/)[0] || selectedChild.name} as="parent" />}
                {/* TRAK-286: the child's job in the shared plan, and that there's a note, never the note. */}
                {selectedChild && <SharedGamePlan event={query.data} childId={selectedChild.id}
                  childName={selectedChild.name.split(/\s+/)[0] || selectedChild.name} as="parent" />}
                {selectedChild && <CantMakeIt key={selectedChild.id} event={query.data} child={selectedChild} />}
              </>
                : <p className="text-caption text-muted-foreground">{t('family:evNotForChild', { name: selectedChild?.name })}</p>}
        </ParentFamilyContent>
        </Arriving>
      </div>
      <NavBar role="parent" activeTab="/parent/matches" onNavigate={navigate} />
    </MobileShell>
  )
}
