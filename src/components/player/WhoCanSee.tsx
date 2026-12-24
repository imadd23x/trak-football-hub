import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, User, Users, UsersRound } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { FamilyRows, familyH2 } from '@/components/trak/FamilyPage'
import { loadConnections } from '@/components/player/PlayerConnections'
import { useMySeason } from '@/lib/my-season'
import { usePlayerShirt } from '@/lib/player-shirt'
import { useLanguage } from '@/lib/i18n'

/** The player's active coaches and linked parents. A coach's name the access rules hide comes from the season plan
 *  that coach shared; with neither there is no name, and never the word "Linked" in its place (TRAK-992). */
export function usePlayerPeople(userId: string | undefined) {
  const plan = useMySeason().data
  const { data } = useQuery({
    queryKey: ['player-connections', userId],
    queryFn: ({ signal }) => loadConnections(userId!, signal),
    enabled: !!userId,
  })
  const named = data?.coaches.filter((name): name is string => !!name) ?? []
  return {
    coached: !!data?.coaches.length,
    // The plan's coach stands in only for a coach the player has now: one who left has no place here.
    coaches: named.length || !data?.coaches.length || !plan?.coach_name ? named : [plan.coach_name],
    /** undefined until read. */
    parents: data?.parents,
  }
}

/* TRAK-992 (Imad, 22 Dec): who sees the player's Trak is part of How Trak works, not a card on Settings.
   Each row's "what they see" line is what the access rules back (5 Dec check, TRAK-756).
   - You: what a coach shares; coach-only notes and drafts never are.
   - Coaches: each reads what they wrote, plus the player's Can't make it (with the reason) and task answers; not
     player_details, the profile or matches the player logged.
   - Parents: reports (the family copy), shared objectives, events and attendance; not the job, tasks or line-up.
   - Teammates: the shared line-up (game_lineup_for_players) and the squad's objectives (season_plan_for_player). */
export function WhoCanSee() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const headingId = useId()
  const { coached, coaches, parents } = usePlayerPeople(user?.id)
  const squad = usePlayerShirt(user?.id).data?.squad
  return <section aria-labelledby={headingId} className="grid gap-3">
    <h2 id={headingId} className={familyH2}>{t('common:whoCanSee')}</h2>
    <FamilyRows rows={[
      { key: 'you', icon: <User />, label: t('common:you'), line: t('common:seesYou') },
      ...(coached ? [{ key: 'coaches', icon: <ClipboardList />, label: t('common:yourCoaches'), line: t('common:seesCoaches'), value: coaches.join(', ') || undefined }] : []),
      ...(parents?.length ? [{ key: 'parents', icon: <Users />, label: t(parents.length > 1 ? 'common:yourParents' : 'common:yourParent'), line: t('common:seesParents'),
        value: parents.filter(Boolean).join(', ') || undefined }] : []),
      ...(squad ? [{ key: 'teammates', icon: <UsersRound />, label: t('common:yourTeammates'), line: t('common:seesTeammates') }] : []),
    ]} />
  </section>
}
