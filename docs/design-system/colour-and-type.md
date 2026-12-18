# Colour and type

One standard for every Trak screen, with [Spacing and corners](spacing-and-corners.md) and
[Components](components.md). The look is light Pine, Trak's look for every role (Imad, 11 Dec 2026; index TRAK-850):
a mist-green page, white cards, pine-green words and main buttons, yellow for "needs you", Instrument Sans, and kit
lettering for times and scores. Since TRAK-858 these are the base colours. Light Pine replaced TRAK-768's white and
slate standard (`docs/superpowers/specs/2026-11-24-trak-design-standard-design.md`, kept as history).

## Colour

Screens take every colour from a role token (`--t-*` in `src/index.css`, Tailwind's `ink`, `line`, `brand`…). Never a
hex code, a Tailwind scale (`slate-500`) or white/black at N%: `hard-coded-colours.test.ts` fails on one.
`design-standard-tokens.test.ts` pins the values and their contrast.

The values are the base, `:root` in `src/index.css`. Every screen has them with nothing added. Only the player frame
adds a look (see "Player looks" below).

| Tailwind | Token | Role | Value |
|---|---|---|---|
| `ground` | `--t-ground` | the screen | mist #EEF2EC (238 242 236) |
| `surface` | `--t-surface` | cards, sheets, pop-ups | white |
| `raised` | `--t-raised` | chips, quiet buttons, progress tracks | #E3EAE4 (227 234 228) |
| `rail` | `--t-rail` | a laptop's side rail | white |
| `ink` | `--t-ink` | headings, body | pine #143D30 (20 61 48) |
| `ink-2` | `--t-ink-2` | supporting lines | #4A6659 (74 102 89) |
| `ink-3` | `--t-ink-3` | labels, captions, placeholders | #536E61 (83 110 97) |
| `line` | `--t-line` | card edges, dividers | #D3DDD6 (211 221 214) |
| `line-soft` | `--t-line-soft` | hairlines inside a card | #E6ECE7 (230 236 231) |
| `line-strong` | `--t-line-strong` | text boxes, pickers | #6F887C (111 136 124) |
| `brand` / `on-brand` | `--t-brand` / `--t-on-brand` | main buttons, selected states / their text | pine #143D30 / mist #EEF2EC |
| `you` / `on-you` | `--t-you` / `--t-on-you` | a coach's one main button; the player's own card and row / their text | orange #FF6B35 / #0F2E24 |
| `success` | `--t-success` | done, good | #116B39 (17 107 57) |
| `pitch` | `--t-pitch` | the pitch's fill and markings | pine #143D30 |
| `warning` | `--t-warning` | heads-up words | #92400E (146 64 14) |
| `attention` / `on-attention` | `--t-attention` / `--t-on-attention` | "needs you", always a fill / the words on it | yellow #EAB308 / #2E2400 |
| `orange` | `--t-orange` | a categorical tag (stretch, context) | #9A3412 (154 52 18) |
| `info` | `--t-info` | information | #1D4ED8 (29 78 216) |
| `danger` | `--t-danger` | errors, delete | #B91C1C (185 28 28) |

Rules:

- **Brand means "do this" or "selected".** A tick, a completed state or a "saved" message is `success`, not `brand`.
  The pitch is `pitch`.
- **A coach's one thing to do next is orange.** On a coach's screens every button is a pill, and a solid main button
  is `you` with `on-you` words (5.2:1, TRAK-862). Next steps in a list, Next between steps and a picked choice stay
  pine (`pine-buttons`). Player and parent screens keep pine main buttons.
- **A link inside a sentence is underlined** (`underline underline-offset-2`). Pine `brand` is the same colour as
  `ink` and only 1.9:1 beside `ink-2`, so colour alone can't show it's a link.
- **Contrast.** Text is at least 4.5:1 on the page, a card and a chip. The tightest pairs are `ink-3` on a `raised`
  chip (4.55:1) and on the page (4.9:1); every other text colour is 5.1:1 or more on all three. Input edges and focus
  rings are at least 3:1, which is why text boxes use `line-strong` (3.8:1 on a card, 3.4:1 on the page), not `line`.
- **Yellow is always a fill.** "Needs you" is a solid `attention` chip with `on-attention` words (8.0:1), for every
  role (TRAK-872): use `StatusPill`'s `needs` tone or Arc's `attention` badge. Yellow is never used for words: it is
  only 1.9:1 on white. A heads-up badge (`warning`) is a soft yellow with the same dark words.
- **Other status is tone on tint:** text in the tone, background `tone/10`, edge `tone/25`. Use `StatusPill` rather
  than writing these classes.
- **Pop-ups are white cards.** Arc's floating panels (pop-ups, sheets, menus, pickers) take `surface`; chips and tracks
  inside them keep `raised` (TRAK-852).
- **An event's photo stays dark** (the next match and training cards, the player's event pop-up): it takes dark Pine's
  colours and a shade from its foot, so its white words keep their contrast.
- `.trak-dark` islands (band cards, the player card artwork) and the team-kit designer keep their own colours.
- The browser bar and the installed app's splash are the page colour, #EEF2EC (`index.html`,
  `public/manifest.webmanifest`).

## Type

**Instrument Sans** for all text (`--t-font`), and **Inter** for the Greek letters it lacks. Both are served from our
own site (`public/fonts/`), because the site's security rules allow fonts from our origin only: Instrument Sans in
Latin and Latin-ext, Inter in Latin, Latin-ext and Greek. Headings use the text font too (`heading-typeface.test.ts`).

**Kit lettering** (`font-kit`) is Big Shoulders, extra-bold (800), in Latin and Latin-ext. It has no Greek, so a Greek
name falls back to Inter, extra-bold. It is for shirt numbers, the surname on a player's card, clock times, scores and
big counts.

Figures that line up (dates, counts, scores, minutes) use `tabular-nums`. Big Shoulders has no equal-width digits (its
"1" is about half as wide as the others, and `tabular-nums` does nothing in it). So kit lettering is for a figure that
stands alone or starts a row, such as the time at the start of a schedule row. Figures that must line up down a column
(a table of minutes, stats rows, a score table) stay in the text font with `tabular-nums`.

| Role | Style | Where it lives |
|---|---|---|
| Page title | 28 px on a phone, 32 px from a tablet; extra-bold; tracking −0.02em | `PAGE_TITLE` in `src/components/coach/PageTop.tsx` |
| Inner page title (a match, a training) | 28 px, 36 px from 560 px wide; extra-bold; tracking −0.03em | `INNER_TITLE`, same file |
| Page subtitle | 16 px medium `ink-3` | `PageTop`'s `subtitle` |
| Section heading (coach and parent screens) | 18 px medium, sentence case, `ink` | `text-lg font-medium text-ink` on the section's `h2` |
| Section label (academy and player screens) | 12 px bold uppercase, tracking 0.12em, `ink-3` | `SectionLabel` |
| Card title | 20 px bold, tracking −0.01em | `SectionCard`'s `title` |
| Body, a row's name | 15 px, regular or medium, `ink` | |
| Caption, meta | 14 px regular, `ink-2` or `ink-3`; 12 to 13 px in a dense list or a footnote | |
| Big figure | 36 px extra-bold, tabular | `NumberBlock` |
| Clock times, scores, big counts | Kit lettering: 22 px in a list, larger on a photo card or a player's screen | `font-kit` |
| Buttons and pills | 14 px semibold; a small pill 12 px | Arc `Button`, `StatusPill` |

These are phone sizes. On a coach's tablet or laptop, text from 12 to 17 px is 2 px larger and 22 px becomes 26 px
(TRAK-254, `src/index.css`); section headings, page titles and big figures keep their size. The text colours are the
same on every screen size.

## Rating bands

A player's ratings fall in five rating bands (TRAK-556): 10 Exceptional, 7 to 9 Good, 5 to 6 Steady, 3 to 4
Developing, 0 to 2 Difficult. An average is rounded first. Always say "rating bands", never "pillars". The band's word
is always shown beside its colour.

- **Coach and parent screens** use `BANDS` in `src/lib/types.ts`: violet #5B21B6, green #22C55E, yellow #EAB308,
  tangerine #F97316 and crimson #DC2626. Each band also has a darker `text` shade for a word written in colour, a
  `bg` tint, a `border` and the `ink` for words on its fill.
- **The player's screens** use their own shades, `PINE_BANDS` in the same file. They are tokens (`--t-band-*`) whose
  fallbacks are the bright shades of a Dark look. The player's Light looks set darker day shades in `src/index.css`:
  violet #6D28D9, green #15803D, yellow #EAB308 (its words #2E2400), tangerine #D9500B and crimson #DC2626.
  `--t-on-bright` is the letter colour on a band fill: black on the bright shades, white on the day shades.
- Event kinds (training, match, other) work the same way: `PINE_EVENT_COLOR` in `src/lib/coach-events.ts`, with
  `--t-event-*` day shades.

## Player looks

Only the player has a choice of look, in Profile:

- **Dark or Light.** A player who never chose starts on Light (TRAK-856).
- **Four themes:** Trak (Pine, the default), Next-gen, Hellenic Olympic and Gold.

The choice is saved on the device (`src/lib/player-theme.ts`). `PlayerFrame` puts it on `<html>`: `.trak-pine` or
`.trak-nextgen`, `data-theme`, and `data-palette` for Hellenic Olympic and Gold. Light Trak is the base colours plus
the player's own day shades for bands and events. Dark Trak, and the other three themes in Dark and Light, set their
own colours in `src/index.css`. The Next-gen themes write in Inter and have their own corners
(`spacing-and-corners.md`).
