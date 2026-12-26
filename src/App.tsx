import { lazy, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/lib/query-client";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { AccountLanguage } from "@/components/trak/AccountLanguage";
import { ParentChildrenProvider } from "@/contexts/ParentChildrenContext";
import { RouteGuard } from "@/components/layout/RouteGuard";
import { PlayerConsentWatcher } from "@/components/player/PlayerConsentWatcher";
import { PlayerSessionWatcher } from "@/components/player/PlayerSessionWatcher";
import { SeenMarksSync } from "@/components/trak/SeenMarksSync";
import { ParentConsentWatcher } from "@/components/parent/ParentConsentWatcher";
import { CoachLayout } from "@/components/coach/CoachLayout";
import { FamilyFrame } from "@/components/trak/FamilyFrame";
import { PlayerSection } from "@/components/player/PlayerFrame";
import { OldEventLink, OldPlayerLink, OldReportLink, OldTrainingsLink } from "@/components/player/OldPlayerLink";
import { CoachFrame } from "@/components/coach/CoachFrame";
import { COACH_HOW_PATH, COACH_SCREEN_PATH, PAST_TRAININGS_PATH } from "@/lib/coach-places";
import { drillsLink } from "@/lib/training-theme";
import { ErrorBoundary } from "@/components/trak/ErrorBoundary";
import { ParkedScreen } from "@/components/trak/ParkedScreen";

// Landing eagerly loaded so the first paint is instant
import LandingPage from "./pages/LandingPage";
import ResetPassword from "./pages/ResetPassword";
import { WithLanguageSwitch } from "./components/trak/LanguageSwitch";
import NotFound from "./pages/NotFound";

// Lazy-loaded routes — split bundles so navigating between sections is fast
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const ParentInfoPage = lazy(() => import("./pages/ParentInfoPage"));
const ParentOnboarding = lazy(() => import("./pages/ParentOnboarding"));
const AuthConfirm = lazy(() => import("./pages/AuthConfirm"));
const AuthCode = lazy(() => import("./pages/AuthCode"));
const EventLink = lazy(() => import("./pages/EventLink"));
const Settings = lazy(() => import("./pages/Settings"));
// The import itself is conditional, not just the route. A bare
// lazy(() => import(...)) is a static reference Rollup always emits, so the
// chunk shipped even though the route never registered.
const DevSetupPage = import.meta.env.DEV
  ? lazy(() => import("./pages/DevSetupPage"))
  : null;
// Was a static import, so it sat in the ENTRY bundle for every visitor with
// only its render guarded. Same treatment.
const DevSwitcher = import.meta.env.DEV
  ? lazy(() => import("@/components/trak/DevSwitcher").then(m => ({ default: m.DevSwitcher })))
  : null;

/** TRAK-315: /coach/games… is now /coach/matches…, with the same tab and step. */
function OldGamesLink() {
  const { pathname, search } = useLocation();
  return <Navigate replace to={pathname.replace(/^\/coach\/games/, "/coach/matches") + search} />;
}

const PlayerHome = lazy(() => import("./pages/player/PlayerHome"));
const PlayerFrameHome = lazy(() => import("./pages/player/PlayerFrameHome"));
const PlayerSelfReflection = lazy(() => import("./pages/player/PlayerSelfReflection"));
const PlayerHomework = lazy(() => import("./pages/player/PlayerHomework"));
const PlayerMatches = lazy(() => import("./pages/player/PlayerMatches"));
const PlayerMatchDetail = lazy(() => import("./pages/player/PlayerMatchDetail"));
const PlayerEvent = lazy(() => import("./pages/player/PlayerEvent"));
const PlayerCalendar = lazy(() => import("./pages/player/PlayerCalendar"));
const PlayerProfilePage = lazy(() => import("./pages/player/PlayerProfilePage"));
const PlayerFrameProfile = lazy(() => import("./pages/player/PlayerFrameProfile"));
const PlayerFrameEvents = lazy(() => import("./pages/player/PlayerFrameEvents"));
const PlayerFrameMatches = lazy(() => import("./pages/player/PlayerFrameMatches"));
const PlayerFrameStats = lazy(() => import("./pages/player/PlayerFrameStats"));
const PlayerFrameCard = lazy(() => import("./pages/player/PlayerFrameCard"));
const PlayerFeedback = lazy(() => import("./pages/player/PlayerFeedback"));
const FamilyReport = lazy(() => import("./pages/FamilyReport"));
const PlayerSeason = lazy(() => import("./pages/player/PlayerSeason"));
const PlayerFrameObjectives = lazy(() => import("./pages/player/PlayerFrameObjectives"));
const PlayerFrameReports = lazy(() => import("./pages/player/PlayerFrameReports"));
const PlayerFrameDevelopment = lazy(() => import("./pages/player/PlayerFrameDevelopment"));
const PlayerFramePlayItRight = lazy(() => import("./pages/player/PlayerFramePlayItRight"));
const PlayItRightTopic = lazy(() => import("./pages/player/PlayItRightTopic"));
const PlayItRightHomework = lazy(() => import("./pages/player/PlayerFramePlayItRight").then(m => ({ default: m.PlayItRightHomework })));
const PlayerFullReport = lazy(() => import("./pages/player/PlayerFullReport"));
const DetailOverListCheck = lazy(() => import("./pages/player/DetailOverListCheck"));
const HowTrakWorks = lazy(() => import("./pages/HowTrakWorks"));

const CoachHomePage = lazy(() => import("./pages/coach/CoachHomePage"));
const CoachSquadPage = lazy(() => import("./pages/coach/CoachSquadPage"));
const CoachFeedbackPage = lazy(() => import("./pages/coach/CoachFeedbackPage"));
const CoachAssessPage = lazy(() => import("./pages/coach/CoachAssessPage"));
const CoachHowTrakWorks = lazy(() => import("./pages/coach/CoachHowTrakWorks"));
const TrainingsPage = lazy(() => import("./pages/TrainingsPage"));

const ParentHome = lazy(() => import("./pages/parent/ParentHome"));
const ParentSeason = lazy(() => import("./pages/parent/ParentSeason"));
const ParentMatches = lazy(() => import("./pages/parent/ParentMatches"));
const ParentAssessments = lazy(() => import("./pages/parent/ParentAssessments"));
const ParentAssessment = lazy(() => import("./pages/parent/ParentAssessment"));
const ParentMatchDetail = lazy(() => import("./pages/parent/ParentMatchDetail"));
const ParentEvent = lazy(() => import("./pages/parent/ParentEvent"));
const ParentProfilePage = lazy(() => import("./pages/parent/ParentProfilePage"));
const ParentConsent = lazy(() => import("./pages/parent/ParentConsent"));

// TRAK-85: parked screens show as designed, inside ParkedScreen ("Coming soon"
// pill; actions say so and send nothing). Their backend writes stay closed (G7).
const PlayerPassport = lazy(() => import("./pages/player/PlayerPassport"));
const CoachReviewFeedback = lazy(() => import("./pages/coach/CoachReviewFeedback"));
const CoachAssistant = lazy(() => import("./pages/coach/CoachAssistant"));
const CoachSchedule = lazy(() => import("./pages/coach/CoachSchedule"));
// TRAK-283: Games, parked until the academy's games switch is on.
const CoachGames = lazy(() => import("./pages/coach/CoachGames"));
const CoachPastMatches = lazy(() => import("./pages/coach/CoachGames").then(m => ({ default: m.CoachPastMatches })));
// TRAK-350: the season plan, parked until the academy's season_plan switch is on.
const CoachSeasonPlan = lazy(() => import("./pages/coach/CoachSeasonPlan"));
const CoachEvaluation = lazy(() => import("./pages/coach/CoachEvaluation"));
// TRAK-602: a coach's announcements to a squad, parked until the academy's announcements switch is on.
const CoachAnnouncement = lazy(() => import("./pages/coach/CoachAnnouncement"));
const CoachSentTasks = lazy(() => import("./pages/coach/CoachSentTasks"));
const CoachGame =lazy(() => import("./pages/coach/CoachGame"));
const CoachEvent = lazy(() => import("./pages/coach/CoachEvent"));
const CoachTraining = lazy(() => import("./pages/coach/training/CoachTraining"));
const ParentAlerts = lazy(() => import("./pages/parent/ParentAlerts"));
const ClubHome = lazy(() => import("./pages/club/ClubHome"));
const ClubSquads = lazy(() => import("./pages/club/ClubSquads"));
const ClubCoaches = lazy(() => import("./pages/club/ClubCoaches"));
const ClubProfile = lazy(() => import("./pages/club/ClubProfile"));
const ClubRadar = lazy(() => import("./pages/club/ClubRadar"));

/** TRAK-368: /coach/player/:id was the older player page; the player's own page in Squad replaced it. */
function PlayerPageMoved() {
  const { id } = useParams();
  return <Navigate to={`/coach/squad/player/${id}`} replace />;
}

/** TRAK-783: the old Library is gone. Its addresses open Training › Drills, and a theme's address that theme's drills,
 *  as they already did wherever Training is on (TRAK-419). Its coach-only Play It Right pages open Drills too. */
function OldLibraryMoved() {
  const { "*": rest = "" } = useParams();
  return <Navigate to={drillsLink(rest.split("/")[0])} replace />;
}

const queryClient = createQueryClient();

const RouteFallback = () => <div className="min-h-screen bg-ground" />;

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <ParentChildrenProvider>
          {/* TRAK-406: Trak shows the language saved on the signed-in account. */}
          <AccountLanguage />
          {/* G6: an open player or guardian session drops coach content on withdrawal (TRAK-13, TRAK-88). */}
          <PlayerConsentWatcher />
          {/* TRAK-104: signs out an open app whose session a password reset ended. */}
          <PlayerSessionWatcher />
          <ParentConsentWatcher />
          {/* TRAK-681 fix 11: what this person has seen comes with their account to every device. */}
          <SeenMarksSync />
          {/* TRAK-199: a coach's screens use a tablet's or laptop's width. */}
          <CoachLayout />
          {DevSwitcher && <DevSwitcher />}
          <Suspense fallback={<RouteFallback />}>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/reset-password" element={<WithLanguageSwitch><ResetPassword /></WithLanguageSwitch>} />
            <Route path="/auth/confirm" element={<AuthConfirm />} />
            <Route path="/auth/code" element={<AuthCode />} />
            {/* TRAK-168: a shared event link; routes each person to that event. */}
            <Route path="/event/:id" element={<EventLink />} />
            <Route path="/onboarding/:role" element={<WithLanguageSwitch><OnboardingPage /></WithLanguageSwitch>} />
            <Route path="/parent-info" element={<ParentInfoPage />} />
            <Route path="/parent-invite" element={<WithLanguageSwitch><ParentOnboarding /></WithLanguageSwitch>} />
            {DevSetupPage && <Route path="/dev-setup" element={<DevSetupPage />} />}

            {/* Player routes. TRAK-441: inside the family frame (a laptop with the academy's family_look on). */}
            <Route element={<FamilyFrame />}>
            {/* TRAK-695: with the academy's player_frame switch on, a section's route is the new frame's section (PlayerSection);
                off, Home, Matches and Profile are today's pages, and the new sections open Home. */}
            <Route path="/player/home" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameHome />}><PlayerHome /></PlayerSection></RouteGuard>} />
            <Route path="/player/home/self-reflection" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerSelfReflection />} /></RouteGuard>} />
            <Route path="/player/home/homework/:id" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerHomework />} /></RouteGuard>} />
            <Route path="/player/events/:id?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameEvents />} /></RouteGuard>} />
            {/* TRAK-700: Development opens on Reports. Shown in place, not redirected: a change of address closes More. */}
            <Route path="/player/development" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameDevelopment />} /></RouteGuard>} />
            <Route path="/player/development/reports/:id?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameReports />} /></RouteGuard>} />
            {/* TRAK-764: a report's Full report, the coach's report as sent, in the look. */}
            <Route path="/player/development/reports/:id/full" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFullReport />} /></RouteGuard>} />
            <Route path="/player/development/play-it-right/:momentId?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFramePlayItRight />} /></RouteGuard>} />
            {/* TRAK-998: one topic, and its lesson over the whole screen at /play (TRAK-1016). Nothing links to it until TRAK-1002. */}
            <Route path="/player/development/play-it-right/topic/:topicId/play?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayItRightTopic />} /></RouteGuard>} />
            {/* TRAK-894 (B1): a coach's Play It Right homework, from its task. */}
            <Route path="/player/development/play-it-right/homework/:taskId/:momentId?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayItRightHomework />} /></RouteGuard>} />
            <Route path="/player/development/objectives/:id?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameObjectives />} /></RouteGuard>} />
            <Route path="/player/stats" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameStats />} /></RouteGuard>} />
            <Route path="/player/card" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameCard />} /></RouteGuard>} />
            <Route path="/player/matches/:id?" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameMatches />}><PlayerMatches /></PlayerSection></RouteGuard>} />
            <Route path="/player/match/:id" element={<RouteGuard allowedRole="player"><PlayerMatchDetail /></RouteGuard>} />
            {/* TRAK-708: with the player_frame switch on, the old addresses below land in their new place (OldPlayerLink). */}
            <Route path="/player/event/:id" element={<RouteGuard allowedRole="player"><OldEventLink><PlayerEvent /></OldEventLink></RouteGuard>} />
            <Route path="/player/calendar" element={<RouteGuard allowedRole="player"><OldPlayerLink to="/player/events"><PlayerCalendar /></OldPlayerLink></RouteGuard>} />
            <Route path="/player/profile" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameProfile />}><PlayerProfilePage /></PlayerSection></RouteGuard>} />
            {/* TRAK-765: Profile's own pages (Calendar, Language, Notifications, Account) in the player look. */}
            <Route path="/player/profile/:page" element={<RouteGuard allowedRole="player"><PlayerSection framed={<PlayerFrameProfile />} /></RouteGuard>} />
            {/* TRAK-398: the player's My season page, opened from the Home card. */}
            <Route path="/player/season" element={<RouteGuard allowedRole="player"><OldPlayerLink to="/player/development/objectives"><PlayerSeason /></OldPlayerLink></RouteGuard>} />
            {/* TRAK-696: a test list for the detail-over-list spec, until slice 6 (TRAK-704) moves it onto Events. */}
            <Route path="/player/detail-check/:id?" element={<RouteGuard allowedRole="player"><DetailOverListCheck /></RouteGuard>} />
            <Route path="/player/passport" element={<RouteGuard allowedRole="player"><ParkedScreen><PlayerPassport /></ParkedScreen></RouteGuard>} />
            {/* TRAK-440 (Imad, 11 Nov): Card left the bar; it becomes part of Profile (TRAK-441, slice 6). The parked card (TRAK-30) has no address. */}
            <Route path="/player/evolution" element={<Navigate to="/player/profile" replace />} />
            <Route path="/player/feedback/:assessmentId" element={<RouteGuard allowedRole="player"><PlayerFeedback /></RouteGuard>} />
            <Route path="/player/report/:evaluationId" element={<RouteGuard allowedRole="player"><OldReportLink><FamilyReport as="player" /></OldReportLink></RouteGuard>} />
            <Route path="/player/trainings" element={<RouteGuard allowedRole="player"><OldTrainingsLink><TrainingsPage role="player" /></OldTrainingsLink></RouteGuard>} />
            </Route>

            {/* Coach routes. TRAK-259: inside the coach's frame (the sidebar on a laptop, the glass tab bar on a phone).
                Settings and How Trak works are shared; the frame shows only for a coach. */}
            <Route element={<CoachFrame />}>
            <Route path="/settings" element={<Settings />} />
            {/* TRAK-992: a Settings row's own page (/settings/language). */}
            <Route path="/settings/:page" element={<Settings />} />
            <Route path="/how-it-works" element={<HowTrakWorks />} />
            <Route path="/coach/home" element={<RouteGuard allowedRole="coach"><CoachHomePage /></RouteGuard>} />
            {/* TRAK-351: /coach/squad/player/:id is a player's own page, inside Squad so the list keeps its place. */}
            <Route path="/coach/squad/*" element={<RouteGuard allowedRole="coach"><CoachSquadPage /></RouteGuard>} />
            <Route path="/coach/squad/add" element={<RouteGuard allowedRole="coach"><Navigate to="/coach/squad" replace /></RouteGuard>} />
            <Route path="/coach/assess" element={<RouteGuard allowedRole="coach"><CoachAssessPage /></RouteGuard>} />
            <Route path="/coach/feedback" element={<RouteGuard allowedRole="coach"><CoachFeedbackPage /></RouteGuard>} />
            <Route path="/coach/feedback/:assessmentId" element={<RouteGuard allowedRole="coach"><ParkedScreen><CoachReviewFeedback /></ParkedScreen></RouteGuard>} />
            {/* TRAK-783 (Kostas, 8 Dec): the old log's pages are gone (TRAK-426 had retired them wherever Training and
                Matches are on, which is every academy). Old links and bookmarks land where each went: the Log page and
                Full session on Training, the quick match log on Matches (TRAK-288), Sessions history and a session's
                page on Past trainings. */}
            <Route path="/coach/sessions" element={<RouteGuard allowedRole="coach"><Navigate to={COACH_SCREEN_PATH.training} replace /></RouteGuard>} />
            <Route path="/coach/sessions/add" element={<RouteGuard allowedRole="coach"><Navigate to={COACH_SCREEN_PATH.training} replace /></RouteGuard>} />
            <Route path="/coach/sessions/quick" element={<RouteGuard allowedRole="coach"><Navigate to={COACH_SCREEN_PATH.games} replace /></RouteGuard>} />
            <Route path="/coach/sessions/*" element={<RouteGuard allowedRole="coach"><Navigate to={PAST_TRAININGS_PATH} replace /></RouteGuard>} />
            {/* TRAK-418: the old Profile and the old coach manual are gone; old links and bookmarks land on Settings and
                on the coach's How Trak works. */}
            <Route path="/coach/profile" element={<Navigate to="/settings" replace />} />
            {/* TRAK-783 (Kostas, 8 Dec): the old Library (TRAK-264) is gone; Training › Drills replaced it (TRAK-294,
                TRAK-394). Old links and bookmarks land on Drills. */}
            <Route path="/coach/trainings/*" element={<RouteGuard allowedRole="coach"><OldLibraryMoved /></RouteGuard>} />
            <Route path="/coach/manual" element={<Navigate to={COACH_HOW_PATH} replace />} />
            <Route path={COACH_HOW_PATH} element={<RouteGuard allowedRole="coach"><CoachHowTrakWorks /></RouteGuard>} />
            <Route path="/coach/quick-assess" element={<RouteGuard allowedRole="coach"><Navigate to="/coach/assess" replace /></RouteGuard>} />
            {/* TRAK-368: a player's page is in Squad now, with their whole history; old links and bookmarks land there. */}
            <Route path="/coach/player/:id" element={<PlayerPageMoved />} />
            {/* TRAK-745: awards are given from Create now; the September screens' old addresses lead to Home. */}
            <Route path="/coach/recognition" element={<Navigate to="/coach/home" replace />} />
            <Route path="/coach/award" element={<Navigate to="/coach/home" replace />} />
            <Route path="/coach/schedule" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="events"><CoachSchedule /></ParkedScreen></RouteGuard>} />
            {/* TRAK-689: an event's own page (one that is neither a match nor a training), where its details are filled in. */}
            <Route path="/coach/events/:eventId" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="events"><CoachEvent /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/matches" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="games"><CoachGames /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/season-plan/*" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="season_plan"><CoachSeasonPlan /></ParkedScreen></RouteGuard>} />
            {/* TRAK-364: the squad's evaluation, where the season plan is on; Home's Evaluation due card opens it. TRAK-905: a
                player's report has its own address, so Back and a reload keep him open. */}
            <Route path="/coach/evaluation/:playerId?" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="season_plan"><CoachEvaluation /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/announcements" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="announcements"><CoachAnnouncement /></ParkedScreen></RouteGuard>} />
            {/* TRAK-670: the tasks the coach sent, and who answered; a row in the coach's menu. TRAK-793: called Tasks, with
                the New task form on top; the old address still opens it. */}
            <Route path={COACH_SCREEN_PATH.sentTasks} element={<RouteGuard allowedRole="coach"><ParkedScreen unless="tasks"><CoachSentTasks /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/sent-tasks" element={<RouteGuard allowedRole="coach"><Navigate to={COACH_SCREEN_PATH.sentTasks} replace /></RouteGuard>} />
            {/* TRAK-592: played matches, behind Matches' Past matches button. */}
            <Route path="/coach/matches/past" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="games"><CoachPastMatches /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/matches/:eventId" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="games"><CoachGame /></ParkedScreen></RouteGuard>} />
            {/* TRAK-315: Games became Matches; an old link or bookmark still opens the same match. */}
            <Route path="/coach/games/*" element={<OldGamesLink />} />
            {/* TRAK-294: the Training tab (TRAK-293), behind the academy's training switch. */}
            <Route path="/coach/training/*" element={<RouteGuard allowedRole="coach"><ParkedScreen unless="training"><CoachTraining /></ParkedScreen></RouteGuard>} />
            <Route path="/coach/assistant" element={<RouteGuard allowedRole="coach"><ParkedScreen><CoachAssistant /></ParkedScreen></RouteGuard>} />
            </Route>

            {/* Parent routes, in the family frame too. */}
            <Route element={<FamilyFrame />}>
            <Route path="/parent/home" element={<RouteGuard allowedRole="parent"><ParentHome /></RouteGuard>} />
            {/* TRAK-400: the family's Season plan page, opened from the Home card. */}
            <Route path="/parent/season" element={<RouteGuard allowedRole="parent"><ParentSeason /></RouteGuard>} />
            <Route path="/parent/matches" element={<RouteGuard allowedRole="parent"><ParentMatches /></RouteGuard>} />
            {/* TRAK-171 (live run 3): one Events page for parents, the tab's; old links land there. */}
            <Route path="/parent/events" element={<Navigate to="/parent/matches" replace />} />
            <Route path="/parent/assessments" element={<RouteGuard allowedRole="parent"><ParentAssessments /></RouteGuard>} />
            <Route path="/parent/assessment/:id" element={<RouteGuard allowedRole="parent"><ParentAssessment /></RouteGuard>} />
            <Route path="/parent/report/:evaluationId" element={<RouteGuard allowedRole="parent"><FamilyReport as="parent" /></RouteGuard>} />
            <Route path="/parent/session/:sessionId/assessment" element={<RouteGuard allowedRole="parent"><ParentAssessment /></RouteGuard>} />
            <Route path="/parent/match/:id" element={<RouteGuard allowedRole="parent"><ParentMatchDetail /></RouteGuard>} />
            <Route path="/parent/event/:id" element={<RouteGuard allowedRole="parent"><ParentEvent /></RouteGuard>} />
            <Route path="/parent/alerts" element={<RouteGuard allowedRole="parent"><ParkedScreen><ParentAlerts /></ParkedScreen></RouteGuard>} />
            <Route path="/parent/profile" element={<RouteGuard allowedRole="parent"><ParentProfilePage /></RouteGuard>} />
            {/* TRAK-992: a Settings row's own page, and a child's page. */}
            <Route path="/parent/profile/:page" element={<RouteGuard allowedRole="parent"><ParentProfilePage /></RouteGuard>} />
            <Route path="/parent/profile/child/:childId" element={<RouteGuard allowedRole="parent"><ParentProfilePage /></RouteGuard>} />
            <Route path="/parent/consent" element={<RouteGuard allowedRole="parent"><ParentConsent /></RouteGuard>} />
            </Route>

            {/* Club admin routes */}
            <Route path="/club/home" element={<RouteGuard allowedRole="club"><ParkedScreen><ClubHome /></ParkedScreen></RouteGuard>} />
            <Route path="/club/squads" element={<RouteGuard allowedRole="club"><ParkedScreen><ClubSquads /></ParkedScreen></RouteGuard>} />
            <Route path="/club/coaches" element={<RouteGuard allowedRole="club"><ParkedScreen><ClubCoaches /></ParkedScreen></RouteGuard>} />
            <Route path="/club/profile" element={<RouteGuard allowedRole="club"><ParkedScreen><ClubProfile /></ParkedScreen></RouteGuard>} />
            <Route path="/club/radar" element={<RouteGuard allowedRole="club"><ParkedScreen><ClubRadar /></ParkedScreen></RouteGuard>} />

            {/* Legacy redirects */}
            <Route path="/dashboard" element={<RouteGuard allowedRole="player"><OldPlayerLink to="/player/home"><PlayerHome /></OldPlayerLink></RouteGuard>} />
            <Route path="/profile" element={<RouteGuard allowedRole="player"><OldPlayerLink to="/player/profile"><PlayerProfilePage /></OldPlayerLink></RouteGuard>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </ParentChildrenProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
