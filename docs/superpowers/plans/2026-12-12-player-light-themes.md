# Light for every player theme: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Light gives Next-gen, Hellenic Olympic and Gold their own day colours in the player frame, as Light Pine does for Trak.

**Architecture:** CSS token blocks only. `PlayerFrame` sets `data-theme="light"` for every palette; `src/index.css` gains a
`:root.trak-nextgen[data-theme="light"]` block and two more specific `[data-palette=…][data-theme="light"]` blocks, each with a
dark `[data-event-photo]` override. The last task stops theme changes from resetting Light, and gives the Profile swatches
light values.

**Tech Stack:** React 18 + Vite, Tailwind tokens (`--t-*` rgb triplets, shadcn `--*` hsl), Vitest + MSW, Playwright (pilot config, port 4189).

**Spec:** `docs/superpowers/specs/2026-12-12-player-light-themes-design.md` (Linear TRAK-799; steps TRAK-800 to TRAK-803)

## Global Constraints

- Every text token (ink, ink-2, ink-3, success, warning, info, danger, orange) is 4.5:1 or more on ground, surface and raised. on-brand on brand ≥ 4.5. on-you on you ≥ 4.5. line-strong on surface ≥ 3.
- Dark blocks, `.trak-pine` (dark and light), and coach and parent screens stay byte-for-byte unchanged.
- One PR per task, in order. Branch and PR title: `TRAK-80N [UI] …`. Merge only after Kostas says "merge".
- Run unit tests with Node 22: `PATH=$HOME/.local/trak-node22/bin:$PATH node ./node_modules/vitest/vitest.mjs run <files>`.
- Browser specs run from an `e2e-local/` copy on port 4199 (never committed). New specs are added to `playwright.pilot.config.ts` testMatch.
- Bands and event kinds in light = Light Pine's day values (copy them from `:root.trak-pine[data-theme="light"]`).

## Review Focus

1. **Hellenic or Gold + Light before Tasks 2 and 3 land:** they show Next-gen's day colours with their own corners, and are never half dark. Task 1's frame test pins `data-palette` + `data-theme="light"` together.
2. **The match photo in Light:** the white time and buttons stay on the theme's dark ground. Each task's unit test compares the photo tokens with that theme's dark tokens.
3. **Gold lines on white (Hellenic, Gold):** a text box's edge (line-strong) stays ≥ 3:1 on a card. Covered by the contrast test.
4. **Switching theme while on Light (before Task 4):** the player is put back on Dark, which is today's behaviour. This is not a bug until Task 4, and Task 4's test pins the new rule.
5. **Trak + Light:** stays exactly Light Pine. Task 1 keeps the TRAK-762 frame test green and leaves `.trak-pine` alone.

---

### Task 1 (TRAK-800): Light turns on for every theme, with Next-gen's day colours

**Files:**
- Modify: `src/components/player/PlayerFrame.tsx` (the `mode` line, about line 132, and its comment)
- Modify: `src/lib/player-theme.ts` (header comment only)
- Modify: `src/index.css` (insert after the `:root.trak-nextgen[data-palette="gold"]` block)
- Create: `src/components/player/__tests__/player-light-themes-trak799.test.tsx`
- Modify: `src/components/player/__tests__/player-look-light-pine-trak762.test.tsx` (the "Next-gen + Light: unchanged" test)
- Create: `e2e/player-light-themes-trak799.spec.ts`; Modify: `playwright.pilot.config.ts`
- Add the spec and this plan to the commit: `docs/superpowers/specs/2026-12-12-player-light-themes-design.md`, `docs/superpowers/plans/2026-12-12-player-light-themes.md`

**Interfaces:**
- Produces: the CSS selector `:root.trak-nextgen[data-theme="light"]` and its `[data-event-photo]` override, which Tasks 2 and 3 copy in shape; a test helper `lightTokens(selector)` in the new test file, which Tasks 2 and 3 extend with `describe.each` rows.

- [ ] **Step 1: Write the failing tests** in `player-light-themes-trak799.test.tsx`. Read tokens from `index.css` the way `player-look-light-pine-trak762.test.tsx` does (`block()`, `tokensOf()`, `contrast()`). Include:
  - `'Next-gen Light takes the mockup colours'`: `ground #F3F6FA, surface #FFFFFF, ink #0E1116, brand #08705E, on-brand #FFFFFF, you #F2C94C, on-you #071512, line #DDE2EA`, and the block contains `color-scheme: light;`.
  - `'every text reads (4.5:1) on ground, card and box; buttons and badges too; text box edge 3:1'`: the Global Constraints rules.
  - `'bands and event kinds take Light Pine's day values'`: each `band-*`, `band-*-text` and `event-*` equals the Trak light block's value.
  - `'the match photo keeps Next-gen's dark colours'`: the photo override's ground, surface, raised, ink, ink-2, ink-3, brand and on-brand equal `:root.trak-nextgen`'s.
  - `'Can't make it is a pale red pill'`: CSS matches `^:root\.trak-nextgen\[data-theme="light"\] \[data-cant-make-it\]:not\(:disabled\) \{ color: rgb\(185 28 28\); background: rgb\(251 228 228\);` and the photo rule `background: rgb(255 255 255)`.
  - Frame tests (MSW setup copied from the TRAK-762 test): with `trak.player-theme=light`, palette `nextgen` gives `html.trak-nextgen` with `data-theme="light"` and no `data-palette`; palette `hellenic` gives `data-palette="hellenic"` with `data-theme="light"`; leaving the frame removes the class and both attributes.
- [ ] **Step 2: Change the TRAK-762 test** "Next-gen + Light: unchanged…" so it expects `trak-nextgen` with `data-theme="light"` (rename it: "Next-gen + Light: the look stays on, in day colours (TRAK-800)").
- [ ] **Step 3: Run them and see them fail.** Run vitest on both files. Expected: the token tests fail ("no … rule") and the frame tests fail (no class).
- [ ] **Step 4: Implement.** In PlayerFrame, set `const mode = !look ? null : playerTheme`. In index.css, add the Next-gen light block (the TRAK-799 values, shadcn hsl vars worked out from the same colours, with Light Pine's danger/success/warning/attention/orange/info/on-bright/band/event lines), the `[data-event-photo]` override, and the three `[data-cant-make-it]` rules scoped to `:root.trak-nextgen[data-theme="light"]`. Update the comments in PlayerFrame and player-theme.ts.
- [ ] **Step 5: Run the tests and see them pass.** Run vitest on the two files plus `player-theme-palettes`, `player-nextgen-finishes`, `player-look-trak724`, `design-standard-tokens` and `player-frame-profile-catalogue`. Expected: all pass.
- [ ] **Step 6: Browser spec** `e2e/player-light-themes-trak799.spec.ts`, built from `player-look-light-pine-trak762.spec.ts`'s backend. For Next-gen Light at 390×844 and 1440×900, check: the body background is `rgb(243, 246, 250)`; the "Transition games" row is white; Can't make it has color `rgb(185, 28, 28)` and background `rgb(251, 228, 228)`; the pop-up photo's `--t-ground` is `14 17 22`. Take full-page pictures. Add the spec to the testMatch list. Run it from `e2e-local` on port 4199. Expected: 2 passed.
- [ ] **Step 7: Check.** Run `tsc --noEmit -p tsconfig.app.json` and eslint on the changed files. Expected: clean.
- [ ] **Step 8: Commit, push, open the PR** `TRAK-800 [UI] Light for every theme 1/4: Next-gen's day colours`. Put before/after pictures on TRAK-800 and set it to In Review.

### Task 2 (TRAK-801): Hellenic Olympic's day colours

**Files:**
- Modify: `src/index.css` (after Task 1's Next-gen light rules)
- Modify: `src/components/player/__tests__/player-light-themes-trak799.test.tsx`
- Modify: `e2e/player-light-themes-trak799.spec.ts`

**Interfaces:**
- Consumes: Task 1's test helpers, and its selector shape `:root.trak-nextgen[data-palette="hellenic"][data-theme="light"]`.

- [ ] **Step 1: Write the failing tests.** Turn Task 1's token tests into `describe.each` and add a Hellenic row: `ground #ECF2F9, surface #FFFFFF, ink #081224, brand #7A5C00, on-brand #FFFFFF, you #38BDF8, on-you #091220, line #E4D8B4`. The photo override equals the `:root.trak-nextgen[data-palette="hellenic"]` dark tokens.
- [ ] **Step 2: Run and see it fail** ("no … rule").
- [ ] **Step 3: Implement** the Hellenic light block and its photo override in index.css.
- [ ] **Step 4: Run and see it pass**, together with the Task 1 list of files.
- [ ] **Step 5: Browser spec.** Add Hellenic rows: body background `rgb(236, 242, 249)`, and the photo's `--t-ground` is `8 18 36`. Run it. Expected: passes at 390 and 1440.
- [ ] **Step 6: Commit and open the PR** `TRAK-801 [UI] Light for every theme 2/4: Hellenic Olympic's day colours`, with pictures on TRAK-801.

### Task 3 (TRAK-802): Gold's day colours

Same shape as Task 2.

**Files:** the same three as Task 2.

- [ ] **Step 1: Failing test row for Gold:** `ground #FAF6ED, surface #FFFFFF, ink #140F05, brand #805E08, on-brand #FFFFFF, you #38BDF8, on-you #141005, line #EADEC0`. The photo override equals the `:root.trak-nextgen[data-palette="gold"]` dark tokens.
- [ ] **Step 2: Run and see it fail.**
- [ ] **Step 3: Implement** the Gold light block and its photo override.
- [ ] **Step 4: Run and see it pass**, with the Task 1 list.
- [ ] **Step 5: Browser spec rows for Gold:** body background `rgb(250, 246, 237)`, photo `--t-ground` `11 10 8`.
- [ ] **Step 6: Commit and open the PR** `TRAK-802 [UI] Light for every theme 3/4: Gold's day colours`.

### Task 4 (TRAK-803): Changing theme keeps Dark or Light; swatches follow Light

**Files:**
- Modify: `src/lib/player-theme.ts` (`setPlayerPalette(palette: PlayerPalette): void`: stop writing `THEME_KEY`)
- Modify: `src/pages/player/PlayerFrameProfile.tsx` (the `ThemeChoice` comment, which says choosing a theme "turns Dark back on")
- Modify: `src/index.css` (`[data-swatch]` light values)
- Modify: `src/pages/player/__tests__/player-frame-profile-catalogue.test.tsx` (the TRAK-754 test at about line 80)

**Interfaces:**
- Consumes: nothing new. `setPlayerPalette`'s signature is unchanged.

- [ ] **Step 1: Change the TRAK-754 test** to "choosing a theme keeps Dark or Light (TRAK-803)". With Light pressed, choose Gold: `trak.player-theme` stays `light`, the Light button stays pressed, and `html` has `data-palette="gold"` and `data-theme="light"`. Add a CSS test: `:root[data-theme="light"] [data-swatch="trak"]` sets `--sw-ground: 238 242 236; --sw-brand: 20 61 48; --sw-second: 255 107 53;`, and the same for nextgen (`243 246 250` / `8 112 94` / `242 201 76`), hellenic (`236 242 249` / `122 92 0` / `56 189 248`) and gold (`250 246 237` / `128 94 8` / `56 189 248`).
- [ ] **Step 2: Run and see it fail.**
- [ ] **Step 3: Implement.** Remove the `store(THEME_KEY, 'dark')` line. Add the four light swatch rules after the dark `[data-swatch]` rules. Update both comments.
- [ ] **Step 4: Run and see it pass**, with the Task 1 list.
- [ ] **Step 5: Browser check.** In `profile-look-trak735.spec.ts` style, at 390: on Light, choose Hellenic, and Light stays pressed. Take a picture of the swatches in Light.
- [ ] **Step 6: Commit and open the PR** `TRAK-803 [UI] Light for every theme 4/4: theme change keeps Light; swatches follow it`. After it merges and deploys, move TRAK-799 to Done once Kostas has looked on his phone.
