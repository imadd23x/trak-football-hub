# Arc Pro files

The files listed here come from **Arc Pro** (uiarc.dev), licensed to Imad El Solh under the
[Arc Pro license](https://uiarc.dev/license). They are part of Trak, the end product, and are
**not** covered by this repository's licence or by the MIT licence in `LICENSE` (which covers
Arc's free components only). Don't copy them out of Trak or publish them on their own.

Each person who edits these files needs their own Arc Pro seat (a team plan covers up to 10).
Keep the notice line at the top of every file.

- `action-morph/`
- `glass-segmented/`
- `glass-tabbar/`
- `radar-chart/`
- `skeleton-morph/` (TRAK-461: loading placeholders that grow into the page)
- `team-switcher/` (TRAK-324: the coach's squad switcher; adapted: no Create or Join, no sample brands; TRAK-1096: `words` takes every word in the page's language)
- `date-reel/` (TRAK-880: Answer by and Due; adapted: the locale's order of day, month and year, a day out of range springs back, a month over this year moves the year on (TRAK-1095), off screen it lands at once, the Done button reads one word)
- `presence-stack/` (TRAK-881: who is in a line of the season plan's pitch; adapted: every word in the reader's language, no status mark unless a person has one, a `fallback` in place of the initials (a player's drawn face), the list's panel carries `arc`)
- `blocks/` (adapted from Arc Pro blocks), except `blocks/page-header/` (Arc's free Page header) and `blocks/empty-states/` (Arc's free Empty states, adapted: Trak's pitch and cone scenes), both under the MIT licence
  - `blocks/plan-review/` (TRAK-332: the Game plan's Review & share step, adapted from Account health)
