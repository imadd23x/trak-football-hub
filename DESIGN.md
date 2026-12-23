---
version: 2
status: confirmed        # provisional again while the "Assumed: confirm" table has rows
owner: Product (owner of the design standard)
updated: 2026-12-23
---

# Design Contract

This is the agent-facing entry point for how Trak should look and feel. It says what "good" means for Trak in rules
that can be measured. Tokens, type, spacing, corners and shared pieces are **not** repeated here: they live in the
design standard (`docs/design-system/`), and that standard wins on any value.

| File | Holds |
|---|---|
| `docs/design-system/colour-and-type.md` | colour tokens, named text sizes, weights, kit lettering, rating bands, player looks |
| `docs/design-system/spacing-and-corners.md` | the four corner sizes, the inner-corner rule, spacing |
| `docs/design-system/components.md` | the shared pieces: headings, cards, buttons, status, event rows, the laptop frame |
| `docs/design-system/navigation-and-basics.md` | page header and the way back, tabs, fixed places, standard words, forms, Settings |
| `docs/design-system/feedback-and-loading.md` | taps, skeletons, saves, motion, empty and failed states |
| `docs/design-system/pictures/` | each rule drawn: what was live on 21 to 23 Dec 2026 beside the rule |

Build only with the standard's tokens and pieces. Audit against this file and the standard. When neither covers
something users will see, treat it as a **contract gap**: build what fits §1, then propose the rule (see §Audit).
Do not improvise silently.

## §0 How the rules work

Decided by Imad on 22 and 23 Dec 2026 (index TRAK-978).

- **One standard.** It lives in this file and `docs/design-system/`. A design file, a mockup, an issue or a prompt
  can propose a change. None of them is the standard. If a mockup and the standard disagree, build to the standard
  and raise the change.
- **One owner** approves changes to the standard: Imad. The owner doesn't approve screens. The checks do that (§13).
- **Shared set first.** If a screen needs a piece the shared set lacks, add the piece to the shared set in its own
  pull request, with a line in `components.md`. Then use it. Don't keep a private copy in a page file.
- **A machine checks what a machine can check.** Each rule in §13 names its check.
- **Counts only go down.** Each check records today's count. Nobody stops building to clean up: cleanup lands one
  shared piece at a time, and each one lowers a count.
- **One person changes one piece on every role, in one pull request.** Three people each building their own role's
  version is how one training row got drawn three ways.
- **Different on purpose.** Three things differ by role and stay that way. Each role's Home has its own layout,
  because a coach, a parent and a player have different next steps. The coach's Training tab keeps its own layout.
  The player picks a look. Every other rule applies to every role: coach, parent, player, academy admin and the
  signed-out pages.
- **Which screen comes first.** Coach screens are designed and checked on a laptop and a tablet first, then a
  phone. Parent and player screens are designed and checked on a phone first. Every mockup still comes in both.

## §1 Intent

- **Feels:** clear and practical; calm and trustworthy.
- **Never feels:** cluttered.

What that means here:

- **Clear & practical.** A coach mid-session finds the next action at a glance.
  - Each key screen has a declared eye order (§7) and one main action per view state.
  - The button Trak wants pressed next is orange, on every role (§8).
  - Tap targets are at least 44 px.
  - Labels name the thing in plain words.
  - Every figure that lines up (dates, counts, scores, minutes) uses `tabular-nums`.
- **Calm & trustworthy.** Parents give consent here, so nothing shouts.
  - Light Pine covers almost all of the screen: a mist-green page, white cards, pine-green text.
  - Colour appears only with meaning: `you` (orange) means "do this next", `brand` (pine) means "selected",
    `success` means done, `attention` means "needs you", `danger` means an error or a delete.
  - Status is always in words. Colour and icon only add to it (`StatusPill`).
  - Motion shows where a thing came from or went. It never delays the result (`feedback-and-loading.md`).
  - No banner or alert appears unless the person has something to do.
  - Text contrast is at least 4.5:1.
- **Never cluttered.**
  - The budgets in §8 are hard counts. Going over one is a violation, not a matter of taste.
  - Group with space first: cards 16 px apart, sections 40 px apart (`docs/design-system/spacing-and-corners.md`).
  - Only a box within a card may nest inside another container. Nothing nests deeper.
- **One product.** Cover the logo on a coach, a parent and a player screen: they read as the same app. The page
  header, section headings, tabs, buttons, cards, status, event rows and loading are the same piece on every role.
- **Fast and familiar.** Every tap answers at once (`feedback-and-loading.md`). Basic tasks follow the pattern
  people know from other apps (`navigation-and-basics.md`). Trak is original in reports, assessments, objectives,
  the match plan and its evaluation, the player's card and badges. Kit lettering, the shirt badge, the pitch and
  the event photos carry Trak's character. Everything else stays plain.

## §2 References

| Reference | Take this quality | Not this |
|---|---|---|
| The light Pine mockups (5 Dec) and the coach screens design, redrawn to match live (16 Dec), behind TRAK-850 | Mist-green page, white cards, pine-green text, solid yellow "needs you", kit lettering for times and scores, an orange pill for the one next step | Their sample content and names |
| The 24 Nov "Season plan (U16)" mockup behind TRAK-768 (history: its colours and font were replaced on 18 Dec, its uppercase section labels on 22 Dec) | Airy cards, large tabular figures, status pills with words | Its sample content and names |
| A three-rule product design guide (Dec 2026) | One set of pieces on every screen; every tap answers at once; familiar patterns for basic tasks | Its examples |

New references are recorded by quality only: no product names, no private links (this repository is public).

## §3 Typography

See `docs/design-system/colour-and-type.md` ("Type"): Instrument Sans for text, with Inter for Greek; kit lettering
for times, scores and big counts; eight named text sizes, three kit-lettering sizes and four weights. Every piece of
text takes one of the named sizes.

## §4 Space & layout

See `docs/design-system/spacing-and-corners.md` ("Spacing"), the laptop frame in `docs/design-system/components.md`
and the page header in `docs/design-system/navigation-and-basics.md`.

## §5 Colour roles

See `docs/design-system/colour-and-type.md` ("Colour", "Rating bands" and "Player looks"). `hard-coded-colours.test.ts`
and `design-standard-tokens.test.ts` enforce it.

## §6 Shape, depth, motion

- Corners: `docs/design-system/spacing-and-corners.md` ("Corners").
- Motion: `docs/design-system/feedback-and-loading.md` ("One motion set").
- `.trak-dark` islands and the team-kit designer keep their own look and are outside this contract.

## §7 Hierarchy & eye order

The eye order is what a squint at a phone screenshot (390 px wide) should show 1st, 2nd and 3rd. The main action is
that view state's orange button (§8).

| Screen | 1st | 2nd | 3rd | Main action |
|---|---|---|---|---|
| Coach Home `/coach/home` | Today (the next session or match) | Needs you | Squad | The top "Needs you" next step; the other rows' steps are `secondary` |
| Coach assess `/coach/assess` | The player being assessed | The rating inputs | The note to the player | Save the assessment |
| Parent consent `/parent/consent` | What is being agreed to | The choices | Who sees what | Give consent |
| Parent Home `/parent/home` | The child's latest message and band from the coach | The next event | Alerts | none (a reading screen) |

## §8 Discipline budgets

| Count, per view state | Budget |
|---|---|
| Orange buttons on an opened page | exactly 1, the page's next step, or 0 on a reading screen. Create is white there |
| Orange buttons on Home or a list page | Create, plus on Home the top next step. A list row's own step is never orange |
| The player's shirt badge | orange on every player tab, outside the two counts above: it opens the player's card |
| Buttons in one card | ≤ 2 |
| Distinct text sizes | ≤ 5, each a named size (§3) |
| Sections on one page | ≤ 6, each under a section heading |
| Tabs in a phone's tab bar | ≤ 5 |
| Status shown by colour alone | 0 |
| `attention` marks in one row | ≤ 1 |
| Hard-coded colours, one-off text sizes, one-off corners or one-off spacing | 0 |
| Containers nested inside a card | ≤ 1 |

## §9 Components

See `docs/design-system/components.md`. New and changed screens use the shared pieces (the section heading,
`SectionCard`, `StatusPill`, `NumberBlock`, `DetailsStrip`, the page header) and Arc's `Button`, `Tabs`, `Skeleton`,
`EmptyState` and `Alert`. They don't use their own classes.

## §Audit (how agents judge a screen)

1. **Measure first.** List the distinct text sizes, weights, colours, spacing values and corners. Count the orange
   buttons, the sections and the buttons per card. Compute contrast for each text and background pair.
2. **Then squint** at a 390 px screenshot and check the eye order in §7.
3. **Then compare.** Put the screen beside one coach, one parent and one player screen from live. It reads as the
   same product.
4. **Report** in this shape:
   - A verdict line, for example: "FAIL against DESIGN.md v2: 3 violations, 1 gap".
   - A table with the columns `# | Term | Rule (§) | Measured | Required | Fix`.
   - **Gaps:** where this file and the standard are silent, the proposed rule text.
   - **Taste notes:** opinion, labelled, no more than 3, never blocking.
5. **Scope.** This contract governs how things look and feel. What exists on a screen (features, states, copy)
   comes from the issue and `MVP Requirements`. A taste word never justifies adding or rewriting content.

## §10 Decisions log

| Date | Decision | Why |
|---|---|---|
| 2026-11-24 | The design standard (TRAK-768): Inter, slate palette, near-black brand, shared pieces (colours and font replaced 18 Dec, below) | One look by construction |
| 2026-11-28 | Intent: clear & practical, calm & trustworthy, never cluttered | Pilot users are coaches mid-session and parents giving consent |
| 2026-11-28 | Section labels stay uppercase but readable: 12 px bold, 0.12em, `ink-3` (replaced 22 Dec, below) | The 8–9 px labels were below readable size |
| 2026-11-28 | TRAK-768 values win over any value proposed here | One source per value |
| 2026-11-28 | The eye orders and main actions in §7 for coach Home, coach assess, parent consent and parent Home | One clear next step per key pilot screen (TRAK-628) |
| 2026-11-28 | Coach Home's "Needs you": only the top row's step is `primary`, the others are `secondary`; no exception | One main action per view state (TRAK-628) |
| 2026-11-28 | Budgets: ≤ 2 buttons per card, ≤ 6 sections per page, ≤ 5 text sizes per view | Never cluttered, as counts (TRAK-628) |
| 2026-11-28 | Motion is fades of 200 ms or less only (replaced 23 Dec, below) | Calm (TRAK-628) |
| 2026-12-16 | A coach's main button is an orange pill. Next steps in a list, Next between steps and a picked choice stay pine (TRAK-862) | The coach's one next step stands out |
| 2026-12-18 | Light Pine is Trak's look for every role, with no theme and no switch (Imad, 11 Dec); since TRAK-858 its colours are the base colours. Players start on Light and keep any look they chose (Imad, 14 Dec). Band colours did not change. Text is Instrument Sans | One look for coaches, parents and players (TRAK-850) |
| 2026-12-22 | The owner of the standard is Imad. One person changes one piece on every role, in one pull request | Each role had drifted one level below the colours and the font |
| 2026-12-22 | Each role's Home, the coach's Training tab and the player's look differ on purpose. Everything else is the same on every role | A coach, a parent and a player have different next steps |
| 2026-12-22 | Section headings are 18 px medium, sentence case, on every role | One heading style; the player and academy screens drop their small capitals |
| 2026-12-22 | The next-step button is an orange pill on every role | People learn one colour for "do this next" |
| 2026-12-22 | One status pill, Mist, on every role (TRAK-964) | The same status had three looks |
| 2026-12-22 | Every page loads with a skeleton shaped like its content | Loading words make a fast app feel slow |
| 2026-12-23 | Eight named text sizes, three kit-lettering sizes, four weights | Main had 51 sizes and 7 weights |
| 2026-12-23 | Page header: two forms on a phone with no trail; on a laptop the trail in the top bar and the title, status and buttons in one pinned row | Eight headers on a phone; a laptop needs the trail |
| 2026-12-23 | Underline tabs switch sections, a segmented control switches the view, chips filter | One job was done three ways |
| 2026-12-23 | Create is orange on Home and the list pages and white on an opened page. A list row's step stays off orange. The player's shirt badge stays orange (TRAK-977) | One orange button on an opened page; ten orange rows would drown Create |
| 2026-12-23 | One card and three named kinds: photo card, next-step card, tile. The content of a tile and of the player's card sits on the centre line; club and age group share a line with no comma | 191 hand-built card shells; the tile and two rows of the card read as lopsided |
| 2026-12-23 | One event row on every role; a role adds only its last part | One training was drawn three ways |
| 2026-12-23 | A player's look changes colours only. The main button takes the look's colour | Font and corners changed with the look, so the pieces stopped matching |
| 2026-12-23 | One Settings design on every role. The player's page is Settings; the parent's stays Profile until the parent screens are built | Three Settings designs |
| 2026-12-23 | Motion is Arc's motion tokens and nothing else; it never delays the result | Replaces "fades only": a thing may show where it came from |
| 2026-12-23 | `check-design` reports only for its first week, then the owner decides whether it blocks | It must not slow anyone before its false alarms are known |

## §11 Decided, not built yet

The rules are decided. These pieces are still being built, one issue each under TRAK-978. Until an issue lands,
do what its row says.

| Rule | Issue | Until it lands |
|---|---|---|
| Named text sizes, four weights | TRAK-980 | Use the Tailwind class of the same size (`colour-and-type.md`). Add no size outside the list |
| One section heading | TRAK-981 | Coach and parent: `text-lg font-medium text-ink` on the `h2`. Player and academy: `SectionLabel`, which changes in one place |
| One page header | TRAK-982 | Coach: `PageTop`. Other roles: reuse that role's nearest header. Don't draw a ninth |
| Tabs, segmented controls, chips | TRAK-983 | New screens follow the rule now |
| A player's look changes colours only | TRAK-984 | Don't add a font, a corner or a piece per look |
| Orange pills on parent, academy and signed-out screens | TRAK-985 | Use Arc `Button` `primary`. Its colour and shape change in one place |
| One card shell, three named kinds | TRAK-986 | New cards use `SectionCard`. Don't hand-build a shell |
| The tile and the player's card on the centre line | TRAK-987 | A new tile centres its figure and label |
| Mist on parent screens | TRAK-988 | New status uses `StatusPill` |
| One event row | TRAK-989 | Reuse that role's existing row. Don't draw a fourth |
| Skeletons on every page | TRAK-990 | A new page loads with a skeleton now |
| Pressed style, show-first saves | TRAK-991 | A new row or tile uses an Arc piece that shows a press |
| One Settings design | TRAK-992 | Don't add a row or a page to today's Settings outside the mockup's order |
| Signed-out pages | TRAK-976 | Reuse the pieces above; don't add to the pages' own styles |
| `check-design` | TRAK-993 | Go through §12 by hand |

## §12 Before you open a pull request that changes a screen

1. The screen uses the shared set. Anything new went into the shared set first.
2. Phone and laptop pictures are attached.
3. Your screen sits beside one coach, one parent and one player screen from live. It reads as the same product.
4. Loading, empty, failed and full states exist, and nothing jumps between them.
5. Each tap answers at once. Safe saves show first.
6. The next step is the orange button, and on an opened page it is the only one. Back, close and the main action
   sit in their places.
7. English and Greek both fit.
8. No count in §13 went up.

## §13 Checks

One script with no dependencies, `scripts/check-design.mjs` (TRAK-993, not built yet), scans the screen files in
about a second. Each line keeps the day's count as its ceiling. In its first week it reports and blocks nothing.

| Rule | Check | Count on 21 Dec 2026 |
|---|---|---|
| Colour | no hard-coded colours in screens (`hard-coded-colours.test.ts`, live) | 0 |
| Text sizes | no `text-[…]`, no size outside the named list | 51 sizes |
| Weights | only the four weights | 7 weights |
| Headings | headings come from the shared heading piece | 108 recipes |
| Buttons | no `<button className=` outside the shared set | 275 |
| Cards | no hand-built card shell | 191 |
| Status | no status chip outside `StatusPill` | `StatusPill` in 5 files |
| Corners | no one-off `rounded-[…]` | 23 |
| Loading | no "Loading" sentence in `src/locales` | 20 or more |

## Assumed: confirm

None. An agent that picks a value the owner hasn't given adds a row here (§, assumed value, alternative), and the
status goes back to provisional until the owner confirms it.
