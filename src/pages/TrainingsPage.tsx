import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MobileShell, NavBar } from '@/components/trak'
import { QuickAdd } from '@/components/coach/QuickAdd'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { FamilyPageTitle } from '@/components/trak/FamilyPageTitle'
import { TeamTraining } from '@/components/player/TeamTraining'
import { useAuth } from '@/contexts/AuthContext'
import { SOURCE_LANGUAGE, useLanguage, useTranslation } from '@/lib/i18n'
import { TRAINING_THEMES, type TrainingTheme } from '@/lib/training-theme'
import { RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* The two training pages are static HTML in public/trainings, kept exactly as
   designed (white, their own fonts and scripts). vercel.json lets only
   /trainings/* run inline scripts and be framed, and only by this site.
   Unlike the rest of the app, the frame is not held to the 430px phone
   column: on a tablet or desktop it spans the whole window.
   TRAK-787: the words around them are in the reader's language, and Play It Right is told the language (?lang=el),
   so it shows its Greek; the catalogue stays English for now, at its own address. */
const PAGES = [
  { id: 'sessions', tab: 'common:coachingSessions', title: 'common:sessionCatalogue', src: '/trainings/coaching-session-catalogue.html' },
  { id: 'play-it-right', tab: 'playItRight:tab', title: 'playItRight:tab', src: '/trainings/play-it-right.html' },
] as const

export default function TrainingsPage({ role }: { role: 'coach' | 'player' }) {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const look = useFamilyLook()
  const [params, setParams] = useSearchParams()
  const page = PAGES.find(p => p.id === params.get('page')) ?? PAGES[0]
  // New event's theme link: the catalogue opens on that library.
  const lib = page.id === 'sessions' ? params.get('lib') : null
  // TRAK-787: Play It Right is told the language showing; in English its address is as it always was.
  const lang = page.id === 'play-it-right' && language !== SOURCE_LANGUAGE ? language : null
  const query = new URLSearchParams({ ...(lib ? { lib } : {}), ...(lang ? { lang } : {}) }).toString()

  // TRAK-441 slice 7, behind family_look: the tab opens on Team training and the libraries; a library opens the catalogue.
  if (look && role === 'player' && !params.has('page') && !params.has('lib')) return <FamilyTrainings />

  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className="mx-auto w-full max-w-[760px] px-5 pt-3 pb-3 border-b border-line grid gap-3">
        <h1
          className="text-body font-medium text-ink tracking-tight text-center"
          style={{ fontFamily: 'var(--t-font)' }}
        >
          {t('nav:trainings')}
        </h1>
        <div role="tablist" aria-label={t('common:trainingPages')} className="grid grid-cols-2 gap-2">
          {PAGES.map(p => {
            const selected = p.id === page.id
            return (
              <RowButton
                key={p.id}
                role="tab"
                aria-selected={selected}
                // In the family look the bare address is the Trainings page, so the catalogue keeps its own.
                onClick={() => setParams(p.id === PAGES[0].id && !look ? {} : { page: p.id }, { replace: true })}
                className="min-h-11 rounded-xl border text-meta font-medium"
                style={{
                  fontFamily: 'var(--t-font)',
                  background: selected ? 'rgb(var(--t-brand) / 0.06)' : 'rgb(var(--t-raised))',
                  borderColor: selected ? 'rgb(var(--t-brand))' : 'rgb(var(--t-line))',
                  color: selected ? 'rgb(var(--t-brand))' : 'rgb(var(--t-ink-2))',
                }}
              >
                {t(p.tab)}
              </RowButton>
            )
          })}
        </div>
      </div>

      <iframe
        key={page.id}
        title={t(page.title)}
        src={query ? `${page.src}?${query}` : page.src}
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        // TRAK-199: beside a coach's laptop side menu there is no bottom bar, so the frame runs to the bottom (index.css).
        className="trak-trainings-frame block w-full h-[calc(100dvh-186px)] border-0 bg-surface"
      />

      {/* TRAK-254: "+ Create" in a coach's side menu on a laptop. */}
      {role === 'coach' && <QuickAdd sideMenuOnly />}
      <NavBar role={role} activeTab={`/${role}/trainings`} onNavigate={navigate} />
    </div>
  )
}

/** Each library's word: the coach's theme words, with the mockup's short ones where those run to two lines. */
const LIBRARY_WORD = {
  technical: 'coachSchedule:themeTechnical', defending: 'coachSchedule:themeDefending', attacking: 'coachSchedule:themeAttacking',
  goalkeeping: 'coachSchedule:themeGoalkeeping', transition: 'coachSchedule:themeTransition',
  physical: 'common:cataloguePhysical', psychological: 'common:cataloguePsychological',
} as const satisfies Record<TrainingTheme, string>
const LIBRARIES = [...TRAINING_THEMES].sort((a, b) => b.sessions - a.sessions)
const ALL_SESSIONS = TRAINING_THEMES.reduce((sum, theme) => sum + theme.sessions, 0)

/** TRAK-441 slice 7 (mockup, 12 Nov): Team training (moved from Sessions), then the catalogue's libraries as the coach's
 *  cards. "Set for you" waits until a coach can set one. A phone: the avatar and the tab's name; a laptop: the top bar's. */
function FamilyTrainings() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const cards: [word: string, search: string, count: number][] = [
    [t('common:allSessions'), `?page=${PAGES[0].id}`, ALL_SESSIONS],
    ...LIBRARIES.map(theme => [t(LIBRARY_WORD[theme.key]), `?${new URLSearchParams({ lib: theme.library })}`, theme.sessions] as [string, string, number]),
  ]
  return <MobileShell width="wide">
    <div className="arc pt-3 pb-28 laptop:pt-6">
      <FamilyPageTitle title={t('nav:trainings')} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8">
        {user && <TeamTraining childId={user.id} />}
        <section aria-labelledby="catalogue">
          <h2 id="catalogue" className={`mb-2 ${SECTION_LABEL}`}>{t('common:catalogue')}</h2>
          <ul className="grid grid-cols-2 gap-4">{cards.map(([word, search, count]) => <li key={search}>
            <Link to={{ search }} className="flex h-full items-baseline justify-between gap-2 rounded-2xl border border-line bg-surface p-5 transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-brand laptop:p-6">
              <span className="text-body font-medium text-ink">{word}</span>
              <span className="text-caption text-ink-3 tabular-nums">{count}</span>
            </Link>
          </li>)}</ul>
        </section>
      </div>
    </div>
    <NavBar role="player" activeTab="/player/trainings" onNavigate={navigate} />
  </MobileShell>
}
