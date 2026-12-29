import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: ['page-header-trak982.spec.ts', 'parent-invitation.spec.ts', 'parent-family.spec.ts', 'parent-consent.spec.ts', 'child-login.spec.ts', 'pilot-g7.spec.ts', 'text-box-zoom.spec.ts', 'arc-refresh-screens.spec.ts', 'player-home-contrast.spec.ts', 'team-kits.spec.ts', 'coach-wide-layout.spec.ts', 'games.spec.ts', 'training.spec.ts', 'season-plan.spec.ts', 'positions.spec.ts', 'player-roles.spec.ts', 'player-objectives.spec.ts', 'formations.spec.ts', 'lineup-pitch.spec.ts', 'watch-first.spec.ts', 'season-plan-share.spec.ts', 'season-plan-card.spec.ts', 'evaluation.spec.ts', 'my-season-card.spec.ts', 'family-season-page.spec.ts', 'family-season-plan.spec.ts', 'language.spec.ts', 'player-evaluation.spec.ts', 'parent-evaluation.spec.ts', 'family-report-trak529.spec.ts', 'my-tasks.spec.ts', 'training-plan.spec.ts', 'who-answered.spec.ts', 'player-frame.spec.ts', 'event-page-todo-trak709.spec.ts', 'player-detail-over-list.spec.ts', 'player-offline.spec.ts', 'create-dialog-trak712.spec.ts', 'create-announcement-trak714.spec.ts', 'create-task-trak713.spec.ts', 'create-assess-trak715.spec.ts', 'player-frame-bell-trak707.spec.ts', 'player-look-trak724.spec.ts', 'player-frame-badge-trak726.spec.ts', 'my-card-look-trak727.spec.ts', 'seen-on-account-trak681.spec.ts', 'events-look-trak728.spec.ts', 'event-popup-look-trak729.spec.ts', 'matches-look-trak730.spec.ts', 'objectives-look-trak731.spec.ts', 'reports-look-trak732.spec.ts', 'report-story-trak733.spec.ts', 'stats-look-trak734.spec.ts', 'profile-look-trak735.spec.ts', 'home-look-trak736.spec.ts', 'home-matchday-trak737.spec.ts', 'awards-my-card-trak747.spec.ts', 'give-award-trak745.spec.ts', 'player-of-the-match-trak746.spec.ts', 'awards-bell-trak748.spec.ts', 'player-look-light-pine-trak762.spec.ts', 'player-light-themes-trak799.spec.ts', 'stats-development-trak773.spec.ts', 'self-reflection-trak819.spec.ts', 'report-gate-trak820.spec.ts', 'coach-reflections-trak821.spec.ts', 'report-idp-trak823.spec.ts', 'coach-homework-trak826.spec.ts', 'player-homework-trak827.spec.ts', 'coach-joining-trak833.spec.ts', 'badges-trak835.spec.ts', 'report-day-trak842.spec.ts', 'report-tidy-trak843.spec.ts', 'coach-look-trak853.spec.ts', 'parent-look-trak855.spec.ts', 'coach-orange-trak862.spec.ts', 'coach-kit-times-trak863.spec.ts', 'coach-photo-cards-trak864.spec.ts', 'coach-floating-sidebar-trak865.spec.ts', 'parent-laptop-settings-trak869.spec.ts', 'settings-long-email-trak870.spec.ts', 'tasks-segments-trak879.spec.ts', 'date-reel-trak880.spec.ts', 'season-plan-trak881.spec.ts', 'light-pine-base-trak858.spec.ts', 'page-outlines-trak884.spec.ts', 'home-trak922.spec.ts', 'season-plan-ruler-trak924.spec.ts', 'evaluation-pitch-trak926.spec.ts', 'squad-team-sheet-trak927.spec.ts', 'positions-objectives-trak925.spec.ts', 'todo-date-reel-trak934.spec.ts', 'ends-on-month-trak938.spec.ts', 'saved-sessions-trak930.spec.ts', 'drill-objectives-trak931.spec.ts', 'match-plan-preview-trak947.spec.ts', 'empty-scenes-trak994.spec.ts', 'clash-draft-edit-trak1008.spec.ts', 'play-it-right-topic-trak998.spec.ts', 'play-it-right-cards-trak999.spec.ts', 'play-it-right-spot-guess-best-trak1000.spec.ts', 'play-it-right-who-to-call-trak1001.spec.ts', 'settings-one-design-trak992.spec.ts', 'orange-pills-trak985.spec.ts', 'player-look-colours-trak984.spec.ts', 'tabs-one-job-trak983.spec.ts', 'event-row-trak989.spec.ts', 'press-and-saves-trak991.spec.ts', 'month-challenges-trak848.spec.ts', 'page-outlines-trak990.spec.ts', 'player-guardian-profile.spec.ts', 'play-it-right-lesson-trak1016.spec.ts', 'play-it-right-topic-page-trak1017.spec.ts', 'play-it-right-new-topics-trak1002.spec.ts', 'play-it-right-badges-trak1021.spec.ts', 'page-kept-on-turn-trak1026.spec.ts', 'create-kept-on-turn-trak1028.spec.ts', 'home-play-it-right-trak1020.spec.ts', 'play-it-right-send-topic-trak1003.spec.ts', 'play-it-right-greek-trak1006.spec.ts', 'player-tablet-trak1068.spec.ts', 'player-tablet-trak1069.spec.ts'],
  timeout: 45_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4189',
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.PW_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PW_CHROMIUM_EXECUTABLE } : {},
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4189',
    url: 'http://127.0.0.1:4189',
    reuseExistingServer: false,
  },
})
