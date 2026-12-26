import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useFeature } from '@/components/trak/parked'
import { LoadError } from '@/components/trak'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { Button } from '@/components/arc/button/button'
import { Select } from '@/components/arc/select/select'
import { useTranslation } from '@/lib/i18n'
import { useAwardsBlocked } from '@/lib/player-awards'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-746 (Awards 3/5, index TRAK-743): Player of the match, on a played match's Evaluation tab once the evaluation is
   published (Tarek, 5 Dec; not on a draft), where the academy's awards switch is on. The coach selects one of the players in the match; then the card says
   who, and Change moves that same award to another player. One per match: the database holds it to that (TRAK-746's
   migration), and checks the player is in the match's squad, with consent and their family's yes to awards (TRAK-767);
   a player it would refuse isn't offered. */
type Given = { id: string; squad_player_id: string; squad_players: { player_name: string } | null }

export function PlayerOfTheMatch({ eventId, players }: { eventId: string; players: { id: string; name: string }[] }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const on = useFeature('awards')
  const client = useQueryClient()
  const key = ['coach', user?.id, 'player-of-match', eventId]
  const given = useQuery({
    queryKey: key, enabled: on && !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('recognition_awards').select('id, squad_player_id, squad_players(player_name)')
        .eq('event_id', eventId).eq('award_type', 'player_of_match').maybeSingle()
      if (error) throw error
      return data as Given | null
    },
  })
  const check = useAwardsBlocked(user?.id, on ? players.map(p => p.id) : [])
  const [changing, setChanging] = useState(false)
  const [pick, setPick] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const give = useMutation({
    mutationFn: async (playerId: string) => {
      // Changing the pick moves the same award; the first pick gives it.
      const { data, error } = given.data
        ? await supabase.from('recognition_awards').update({ squad_player_id: playerId }).eq('id', given.data.id).select('id')
        : await supabase.from('recognition_awards').insert({ coach_user_id: user!.id, coach_name_snapshot: profile?.full_name ?? null,
          squad_player_id: playerId, award_type: 'player_of_match', event_id: eventId }).select('id')
      if (error || !data?.length) throw error ?? new Error('Nothing saved')
    },
    onSuccess: async () => { await client.invalidateQueries({ queryKey: key }); setChanging(false) },
    onError: () => { setProblem(t('coachMatches:potmFailed')); void given.refetch() },
  })

  if (!on || given.isPending) return null
  const title = t('common:award_player_of_match')
  if (given.isError || check.isError) return <LoadError what={title} onRetry={() => { void given.refetch(); void check.refetch() }}
    retrying={given.isFetching || check.isFetching} />
  const shown = given.data && !changing ? given.data : null
  const submit = () => { setProblem(null); if (!pick) setProblem(t('coachTasks:needPlayer')); else give.mutate(pick) }

  return (
    <section aria-label={title} className={`grid gap-3 ${CARD} tablet:flex tablet:flex-wrap tablet:items-center`}>
      <h2 className={`${SECTION_LABEL} tablet:mr-auto`}>{title}</h2>
      {shown
        ? <div className="flex min-w-0 items-center gap-3">
            <PlayerFace name={shown.squad_players?.player_name ?? ''} playerId={shown.squad_player_id} size="sm" aria-hidden="true" />
            <span className="mr-auto min-w-0 truncate text-body text-ink">{shown.squad_players?.player_name}</span>
            <Button variant="secondary" size="sm" onClick={() => { setPick(shown.squad_player_id); setProblem(null); setChanging(true) }}>{t('coachMatches:potmChange')}</Button>
          </div>
        : <div className="grid gap-3 tablet:flex tablet:items-center">
            {/* Select's own label stays for screen readers; the card's title says what it is. */}
            <div className="tablet:w-64 [&>div>label]:sr-only">
              <Select label={t('coachTasks:player')} value={pick} placeholder={t('coachTasks:selectPlayer')}
                onValueChange={value => { setPick(value); setProblem(null) }} options={players.filter(p => check.data?.has(p.id) === false).map(p => ({ value: p.id, label: p.name }))} />
            </div>
            <Button loading={give.isPending} onClick={submit}>{t('coachTasks:giveAward')}</Button>
          </div>}
      {problem && <p role="alert" className="w-full text-note text-danger">{problem}</p>}
    </section>
  )
}
