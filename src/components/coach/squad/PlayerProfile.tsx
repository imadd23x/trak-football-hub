import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FaceDrawing } from '@/components/trak/PlayerFace'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { cn } from '@/lib/utils'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { BandChip, type SquadPlayer } from '@/components/arc/blocks/team-directory/squad-directory'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { CoachAssessmentCard } from '@/components/coach/CoachAssessmentCard'
import { LoadError } from '@/components/trak/LoadError'
import { areasFor, schemeFor } from '@/lib/rating-areas'
import { useFeature } from '@/components/trak/parked'
import { bornLine } from '@/lib/squad/format'
import { loadPlayerAssessments } from '@/lib/coach-assessments'
import { PlayerFactsEditor } from './PlayerFactsEditor'
import { PlayerAvatarEditor } from './PlayerAvatarEditor'
import type { PlayerFacts } from './usePlayerFacts'
import { MorphBlock, SkeletonMorph } from '@/components/arc/skeleton-morph/skeleton-morph'
import { PlayerObjectivesSection } from '@/components/coach/season-plan/PlayerObjectivesSection'
import { isPosition } from '@/lib/positions'
import { PositionAndRolesSheet } from './PositionAndRolesSheet'
import { MatchesByPosition, alsoWithPlayed, useLinesPlayed } from './MatchesByPosition'
import { SentReports } from './PlayerReport'
import { usePlayerRoles } from './usePlayerRoles'
import { useTranslation } from '@/lib/i18n'
import { POSITION_WORD } from '@/lib/position-words'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { ROLE_WORD, TRAIT_WORD, shown } from '@/lib/squad/trait-words'
import { EditIcon } from '@/components/trak/IconAction'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { BADGE, CARD as PITCH_CARD, SECTION_TITLE } from '@/components/coach/pitch-ready'
import { CARD, TextButton } from '@/components/trak/standard'
import { Button } from '@/components/arc/button/button'

const FOOT = { left: 'coachSquad:footLeft', right: 'coachSquad:footRight', both: 'coachSquad:footBoth' } as const
/** TRAK-451 (walk-through of 11 Nov): every block on the page has the same bold title. TRAK-546: Position and roles, and
 *  About, are a card each. Dimos, 25 Nov: in the season plan's pitch-ready look, the title barred and black, each card
 *  the season plan's white card with its firm border. */
const TITLE = SECTION_TITLE
const INNER = `${PITCH_CARD} p-5 sm:p-6`

/** TRAK-461: while a part of the page loads, a placeholder its size stands in its place and grows into it. */
function Grows({ loading, label, height, children }: { loading: boolean; label: string; height: number; children: ReactNode }) {
  return <SkeletonMorph loading={loading} stagger={0} loadingLabel={label}>
    <MorphBlock height={height} radius={12} style={{ width: '100%' }}>{children}</MorphBlock>
  </SkeletonMorph>
}
/** The assessments shown at first, newest first. TRAK-368: "All N" shows the rest here too. */
const SHOWN = 6

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid grid-cols-[112px_minmax(0,1fr)] items-baseline gap-3 border-b-2 border-line-soft py-2.5 last:border-b-0">
    {/* TRAK-511 (Imad, 21 Nov): the label reads apart from its value, also when the value is a grey "No position yet". Bold, not
        medium: on Apple devices Trak's font is Futura, whose lightest face is Medium, so medium looks like regular. */}
    <dt className="text-caption font-semibold text-ink-2">{label}</dt>
    <dd className="m-0 min-w-0 text-body font-extrabold text-ink">{children}</dd>
  </div>
}

/** TRAK-814: before a first assessment, the areas the squad rates, empty: six, or with idp the four. */
function NoAssessmentBars({ squad }: { squad: string | null }) {
  const { t } = useTranslation()
  return <>{areasFor(schemeFor(useFeature('idp'), squad)).map(k => <CategoryBar key={k} label={t(ATTRIBUTE_WORD[k])} />)}</>
}

/**
 * TRAK-263 (Imad, 22 Oct): one player's profile in Squad's Players view. Foot, nationality, born and traits (the
 * coach edits all but the date of birth, which is the academy roster's); the coach's assessment card exactly as it is
 * elsewhere. TRAK-546 (Kostas, 22 Nov): no "Season so far" radar here; the hexagon lives only in the report. Imad, 23 Oct: one row of cards, the latest first, swiping to
 * earlier ones, with no date line above them (the card's quick look has the date and session).
 */
export function PlayerProfile({ player, squad, coachId, picture, facts, factsFailed, onRetryFacts, placement, onViewReport, onOpenReport }: {
  player: SquadPlayer
  squad: string | null
  coachId: string
  /** TRAK-716: where the academy has player_pictures, the coach's picture of the player (null: none yet), shown in
   *  place of the drawn face. Undefined where the switch is off. */
  picture?: string | null
  facts: PlayerFacts | undefined
  factsFailed: boolean
  onRetryFacts: () => void
  /** TRAK-353, TRAK-354: where the season plan is on, the roster's position; the player's position and roles, and their objectives, show here. */
  placement?: { position: string | null }
  /** TRAK-527 (Reports 4/10): where the squad's plan is shared, the player's report, under Assess. */
  onViewReport?: () => void
  /** TRAK-528 (Reports 5/10): the reports he was sent, under his assessments, each opening by its evaluation. */
  onOpenReport?: (evaluationId: string) => void
}) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const notSet = <span className="font-semibold text-ink-3">{t('coachSchedule:notSet')}</span>
  const client = useQueryClient()
  const first = player.name.split(' ')[0]
  const [editing, setEditing] = useState<'roles' | 'about' | null>(null)
  const closed = (open: boolean) => { if (!open) setEditing(null) }
  const aboutEditable = !!facts && !factsFailed
  // TRAK-565 (Imad, 24 and 30 Nov): on a laptop, where Position and roles and About sit side by side, they share one
  // card and one pencil, whose menu opens either editor. A phone keeps a card and a pencil each (TRAK-546).
  const shared = useSideMenuScreen() && !!placement
  const editProfile = t('coachSquad:editProfileOf', { name: first })
  // TRAK-650: each editor gives focus back to the pencil that opened it (the card's one pencil on a laptop).
  const cardPencil = useRef<HTMLButtonElement>(null), rolesPencil = useRef<HTMLButtonElement>(null), aboutPencilRef = useRef<HTMLButtonElement>(null)
  const aboutPencil = shared
    ? <DropdownMenu label={editProfile} trigger={<EditIcon ref={cardPencil} label={editProfile} />} items={[
        { label: t('coachSquad:positionAndRoles'), onSelect: () => setEditing('roles') },
        { label: t('coachSquad:aboutName', { name: first }), onSelect: () => setEditing('about'), disabled: !aboutEditable },
      ]} />
    : aboutEditable && <EditIcon ref={aboutPencilRef} label={editProfile} haspopup onClick={() => setEditing('about')} />
  const inner = shared ? undefined : INNER
  const key = ['coach', coachId, 'player-assessments', player.id]
  const assessments = useQuery({ queryKey: key, queryFn: () => loadPlayerAssessments(player.id, coachId), enabled: !player.waiting })
  const list = assessments.data?.list ?? []
  // TRAK-368: the whole history, in place. The address keeps it open, so coming back from an assessment (or a reload)
  // finds the list as it was left.
  const [params, setParams] = useSearchParams()
  const all = params.get('history') === 'all'
  const showAll = (on: boolean) => setParams(current => {
    const next = new URLSearchParams(current)
    if (on) next.set('history', 'all')
    else next.delete('history')
    return next
  }, { replace: true })
  const card = (assessment: (typeof list)[number]) => <CoachAssessmentCard assessment={assessment} playerName={player.name}
    message={assessments.data?.messages[assessment.id]} messageFailed={assessments.data?.sent === undefined} note={assessments.data?.notes[assessment.id]}
    objectives={assessments.data?.objectives?.[assessment.id]} objectivesFailed={!!assessments.data && assessments.data.objectives === undefined}
    onChanged={() => { void client.invalidateQueries({ queryKey: key }) }} />

  // TRAK-617: the coach selects the face's avatar from it, except for a player still waiting for consent.
  const face = <span className="relative block size-20 shrink-0 rounded-full border-2 border-ink bg-surface shadow-sm sm:size-24">
    {picture ? <img src={picture} alt="" className="absolute inset-0 size-full rounded-full object-cover" /> : <FaceDrawing name={player.name} playerId={player.id} />}
    {player.shirt != null && <span className="absolute -bottom-1 -right-1 min-w-8 rounded-lg border-2 border-surface bg-brand px-1.5 py-0.5 text-center text-caption font-extrabold tabular-nums text-on-brand">
      <span className="sr-only">{t('coachSquad:shirtNumber')} </span>{player.shirt}
    </span>}
  </span>
  // The season plan's look: the face large, its shirt number on it, the name in black, position and squad as badges.
  const header = <div className={`${INNER} flex flex-wrap items-center gap-4 sm:gap-5`}>
    {player.waiting ? face : <PlayerAvatarEditor playerId={player.id} name={player.name} coachId={coachId} picture={picture}>{face}</PlayerAvatarEditor>}
    <div className="grid min-w-0 gap-2">
      {/* TRAK-428: a long name wraps beside the band, never cut ("Giourkas Sei…" on a phone). */}
      <h3 className="break-words text-title font-extrabold tracking-tight text-ink">{player.name}</h3>
      <p className="m-0 flex flex-wrap gap-2">
        {player.position && <span className={BADGE}>{player.position}</span>}
        {squad && <span className={BADGE}>{squad}</span>}
      </p>
    </div>
    <span className="ml-auto"><BandChip band={player.band} move={player.move} waiting={player.waiting} staged={player.staged} /></span>
  </div>

  // As everywhere in the coach's app: nothing is recorded about a player still waiting for consent.
  if (player.waiting) return <>{header}<p className="text-caption font-semibold text-ink-2">{t('coachSquad:waitingConsentBody', { name: first })}</p></>

  return <>
    {header}

    {/* TRAK-546 (Kostas, 22 Nov): Position and roles, and About, a card each; on a laptop side by side, the same height.
        TRAK-565: on a laptop the two share one card. */}
    <div data-inner-card={shared ? '' : undefined} className={`grid ${shared ? `${INNER} gap-x-10 gap-y-4` : 'gap-4'} ${placement ? 'laptop:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''}`}>
      {placement && <div data-inner-card={shared ? undefined : ''} className={inner}>
        <PositionAndRoles coachId={coachId} id={player.id} name={player.name} position={placement.position} onEdit={shared ? undefined : () => setEditing('roles')} pencil={rolesPencil} />
      </div>}
      <section data-inner-card={shared ? undefined : ''} aria-labelledby={`about-${player.id}`} className={`${inner ?? ''} grid content-start gap-2`}>
        {/* TRAK-546: About's pencil right of its title, as Position and roles' is. TRAK-565: on a laptop, the card's one pencil. */}
        <div className="flex items-baseline justify-between gap-3">
          <h4 id={`about-${player.id}`} className={TITLE}>{t('coachSquad:aboutName', { name: first })}</h4>
          {aboutPencil}
        </div>
        {factsFailed ? <LoadError what={t('coachSquad:profileWhat', { name: first })} onRetry={onRetryFacts} />
          : <Grows loading={!facts} label={t('coachSquad:loadingProfile', { name: first })} height={196}>{facts && <dl className="m-0 border-t-2 border-line-soft">
              <Fact label={t('coachSquad:preferredFoot')}>{facts.foot ? t(FOOT[facts.foot]) : notSet}</Fact>
              <Fact label={t('coachSquad:nationality')}>{facts.nationality ?? notSet}</Fact>
              <Fact label={t('coachSquad:born')}>{facts.born ? bornLine(facts.born, new Date()) : notSet}</Fact>
              <Fact label={t('coachSquad:traits')}>{facts.traits.length
                ? <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label={t('coachSquad:traitsOf', { name: first })}>
                    {facts.traits.map(trait => <li key={trait} className="flex"><StatusPill tone="fact" size="sm">{shown(TRAIT_WORD, trait)}</StatusPill></li>)}
                  </ul>
                : <span className="font-semibold text-ink-3">{t('coachSquad:nonePicked')}</span>}</Fact>
            </dl>}</Grows>}
      </section>
    </div>
    {placement && <PositionAndRolesSheet coachId={coachId} player={{ id: player.id, name: player.name, position: placement.position }} open={editing === 'roles'}
      onOpenChange={closed} saveNeedsChange onSaved={() => setEditing(null)} returnFocusTo={shared ? cardPencil : rolesPencil} />}
    {aboutEditable && <PlayerFactsEditor playerId={player.id} name={player.name} coachId={coachId} facts={facts} open={editing === 'about'} onOpenChange={closed}
      returnFocusTo={shared ? cardPencil : aboutPencilRef} />}

    {placement && <div data-inner-card className={INNER}><PlayerObjectivesSection coachId={coachId} id={player.id} name={player.name} position={placement.position} squad={squad} /></div>}

    {assessments.isError ? <LoadError what={t('coachSquad:assessmentsWhat', { name: first })} onRetry={() => { void assessments.refetch() }} />
      : <Grows loading={!assessments.data} label={t('coachSquad:loadingAssessments', { name: first })} height={280}>{assessments.data && <section aria-labelledby={`assessments-${player.id}`} className="grid grid-cols-[minmax(0,1fr)] gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h4 id={`assessments-${player.id}`} className={TITLE}>{t('coachSquad:assessments')}</h4>
          {/* TRAK-568 (phone review, 23 Nov): no "Swipe for earlier" line; the slider bar under the cards already says so. */}
          {list.length > SHOWN && <TextButton onClick={() => showAll(!all)} className="text-caption font-extrabold text-ink underline">{all ? t('coachSquad:showLatest', { count: SHOWN }) : t('coachSquad:allCount', { count: list.length })}</TextButton>}
        </div>
        {/* TRAK-501 (Imad, 19 Nov): before the first assessment, the six bands empty, where the first card will be. */}
        {list.length === 0 ? <div role="group" aria-label={t('coachSquad:noAssessmentYet')} className={`${INNER} grid gap-2.5 laptop:w-[calc(50%-6px)]`}>
            <NoAssessmentBars squad={squad} />
          </div>
          : all && list.length > SHOWN ? <ol className="m-0 grid list-none gap-3 p-0 laptop:grid-cols-2" aria-label={t('coachSquad:allAssessmentsOf', { name: first })}>
            {list.map(assessment => <li key={assessment.id} className="min-w-0">{card(assessment)}</li>)}
          </ol>
          : <div className="arc">
            {/* As ParentAssessmentCarousel: the viewport is the row, so 88% is of what's visible and the next card peeks in. */}
            {/* Imad, 24 Oct: room above and below, so a card lifted on hover keeps its edge and shadow; firm snapping only
                under a finger: on a trackpad or wheel any snapping pulled the row back mid-swipe. */}
            <ScrollArea orientation="horizontal" snap="x mandatory" fade={0} label={t('coachSquad:assessmentsOf', { name: first })} className="-mt-2 -mb-4" viewportClassName="flex gap-3 pt-2 pb-4">
              {list.slice(0, SHOWN).map((assessment, index) => <div key={assessment.id} role="group" aria-label={t('coachSquad:assessmentNofM', { n: index + 1, total: Math.min(list.length, SHOWN) })}
                className="min-w-0 basis-[88%] laptop:basis-[calc(50%-6px)] shrink-0 grow-0" style={{ scrollSnapAlign: 'start' }}>
                {card(assessment)}
              </div>)}
            </ScrollArea>
          </div>}
      </section>}</Grows>}

    {onOpenReport && <SentReports playerId={player.id} name={player.name} coachId={coachId} onOpen={onOpenReport} />}

    {/* TRAK-423: the same small button as Home's Needs you, named for the player. TRAK-501: in the page's grid,
        justify-self keeps its own width (self-start only set its height, so it spanned the page). */}
    <div className="flex flex-wrap gap-2.5">
      <Button type="button" aria-label={t('coachSquad:assessName', { name: first })}
        onClick={() => navigate('/coach/assess', { state: { preselectedPlayerId: player.id } })} className="arc print:hidden">
        {t('coachHome:assess')}
      </Button>
      {onViewReport && <Button type="button" aria-label={t('coachSquad:viewReportName', { name: first })} onClick={onViewReport} variant="secondary" className="arc print:hidden">
        {t('coachSquad:viewReport')}
      </Button>}
    </div>
  </>
}

/** TRAK-353: the player's main position, roles and Can also play, with one Edit for all three (the mockup's profile).
 *  TRAK-565: without `onEdit` (a laptop, where the card's one pencil is About's), the pencil keeps its place unseen, so
 *  both titles and both lists line up. */
function PositionAndRoles({ coachId, id, name, position, onEdit, pencil }: {
  coachId: string; id: string; name: string; position: string | null; onEdit?: () => void; pencil: RefObject<HTMLButtonElement>
}) {
  const { t } = useTranslation()
  const roles = usePlayerRoles(coachId)
  const first = name.split(' ')[0]
  const { also: own, roles: held } = roles.of(id)
  // TRAK-830: with idp, Can also play adds every line played and a small pitch counts the matches at each. Display only.
  const lines = useLinesPlayed(coachId, id, useFeature('idp'))
  const also = lines ? alsoWithPlayed(own, lines, position) : own
  const played = lines && Object.keys(lines).length ? lines : null
  return <section aria-labelledby={`position-${id}`} className="grid gap-2">
    <div className="flex items-baseline justify-between gap-3">
      <h4 id={`position-${id}`} className={TITLE}>{t('coachSquad:positionAndRoles')}</h4>
      <EditIcon ref={pencil} label={t('coachSquad:editPositionRoles', { name: first })} haspopup onClick={onEdit} style={onEdit ? undefined : { visibility: 'hidden' }} />
    </div>
    {roles.isError ? <LoadError what={t('coachSquad:rolesWhat', { name: first })} onRetry={() => { void roles.refetch() }} />
      : <Grows loading={!roles.data} label={t('coachSquad:loadingRoles', { name: first })} height={138}>{roles.data && <dl className="m-0 border-t-2 border-line-soft">
        <Fact label={t('coachSquad:mainPosition')}>{isPosition(position) ? t(POSITION_WORD[position]) : <span className="font-semibold text-ink-3">{t('coachSquad:noPositionYet')}</span>}</Fact>
        <Fact label={t('coachSquad:roles')}>{held.length ? held.map(role => shown(ROLE_WORD, role)).join(', ') : <span className="font-semibold text-ink-3">{t('coachSquad:noRoleYet')}</span>}</Fact>
        <Fact label={t('coachSquad:canAlsoPlay')}>{also.length ? also.map(p => t(POSITION_WORD[p])).join(', ') : <span className="font-semibold text-ink-3">{t('coachSquad:noneYet')}</span>}</Fact>
      </dl>}</Grows>}
    {played && <MatchesByPosition played={played} main={position} />}
  </section>
}

/** TRAK-884: a player's page as an outline while the squad loads: the player's card, Position and roles beside About,
 *  Objectives, two assessments side by side, then the reports. */
const PLAYER_CARD = 'rounded-2xl border-2 border-line bg-surface p-5 sm:p-6'
const each = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw(i))

export function PlayerOutline({ label }: { label: string }) {
  // Position and About: two cards on a phone, one card of two columns beside the side menu.
  const shared = useSideMenuScreen(), idp = useFeature('idp')
  const title = <span className="flex h-11 items-center"><BoneText className="w-36 text-heading" /></span>
  const facts = (n: number) => <div className="border-t-2 border-line-soft">{each(n, i => <div key={i} className="grid grid-cols-[112px_minmax(0,1fr)] gap-3 border-b-2 border-line-soft py-2.5 text-body last:border-b-0">
    <BoneText className="w-24" /><BoneText className="w-32" /></div>)}</div>
  const half = cn(!shared && PLAYER_CARD, 'grid content-start gap-2')
  return <Outline label={label} className="grid gap-6 sm:gap-7">
    <div className={`${PLAYER_CARD} flex flex-wrap items-center gap-4 sm:gap-5`}>
      <Bone className="size-20 flex-none rounded-full sm:size-24" />
      <div className="grid min-w-0 gap-2"><BoneText className="w-40 text-title" /><div className="flex gap-2"><Bone className="h-[34px] w-20 rounded-lg" /><Bone className="h-[34px] w-12 rounded-lg" /></div></div>
      <Bone className="ml-auto h-6 w-24 rounded-full" />
    </div>
    <div className={cn('grid', shared ? `${PLAYER_CARD} grid-cols-2 gap-x-10 gap-y-4` : 'gap-4')}>
      <div className={half}>{title}{facts(3)}{idp && <><BoneText className="mt-2 w-36 text-caption" /><Bone className="h-28 w-full rounded-xl" /></>}</div>
      <div className={half}>{title}{facts(4)}</div>
    </div>
    <div className={`${PLAYER_CARD} grid gap-2`}>{title}{each(2, i => <BoneText key={i} className="w-64 text-body" />)}</div>
    <div className="grid gap-2">
      <BoneText className="w-28 text-heading" />
      <div className="flex gap-3 overflow-hidden">{each(2, i => <div key={i} className={`${CARD} grid flex-none basis-[88%] gap-3 laptop:basis-[calc(50%-6px)]`}>
        <div className="grid gap-1.5"><div className="flex justify-between"><Bone className="h-5 w-24" /><Bone className="h-5 w-14" /></div><Bone className="h-4 w-28" /></div>
        {each(6, j => <div key={j} className="grid gap-1.5"><div className="flex justify-between"><Bone className="h-4 w-20" /><Bone className="h-4 w-16" /></div><Bone className="h-1.5 w-full rounded-full" /></div>)}
        <div className="flex justify-between pt-1"><Bone className="h-6 w-14 rounded-full" /><Bone className="h-10 w-32 rounded-full" /></div>
      </div>)}</div>
    </div>
    <div className={`${PLAYER_CARD} grid gap-2`}><BoneText className="w-24 text-heading" /><div>{each(3, i => <div key={i} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <div className="grid gap-0.5"><BoneText className="w-28 text-caption" /><BoneText className="w-20 text-note" /></div><Bone className="h-11 w-16 rounded-full" />
    </div>)}</div></div>
  </Outline>
}
