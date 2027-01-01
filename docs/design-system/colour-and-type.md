# Colour and type

One standard for every Trak screen, with [Spacing and corners](spacing-and-corners.md),
[Components](components.md), [Navigation and basics](navigation-and-basics.md) and
[Feedback and loading](feedback-and-loading.md). The look is light Pine, Trak's look for every role (Imad,
11 Dec 2026; index TRAK-850): a mist-green page, white cards, pine-green words, an orange pill for the next step,
yellow for "needs you", Instrument Sans, and kit lettering for times and scores. Since TRAK-858 these are the base
colours.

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
| `brand` / `on-brand` | `--t-brand` / `--t-on-brand` | selected states, a next step on a list row / their text | pine #143D30 / mist #EEF2EC |
| `you` / `on-you` | `--t-you` / `--t-on-you` | the next-step button; the player's shirt badge, own card and row / their text | orange #FF6B35 / #0F2E24 |
| `success` | `--t-success` | done, good | #116B39 (17 107 57) |
| `pitch` | `--t-pitch` | the pitch's fill and markings | pine #143D30 |
| `warning` | `--t-warning` | heads-up words | #92400E (146 64 14) |
| `attention` / `on-attention` | `--t-attention` / `--t-on-attention` | "needs you", always a fill / the words on it | yellow #EAB308 / #2E2400 |
| `orange` | `--t-orange` | a categorical tag (stretch, context) | #9A3412 (154 52 18) |
| `info` | `--t-info` | information | #1D4ED8 (29 78 216) |
| `danger` | `--t-danger` | errors, delete | #B91C1C (185 28 28) |

Rules:

- **The next step is orange, on every role** (Imad, 22 Dec). The button Trak wants pressed next is a solid `you`
  pill with `on-you` words (5.2:1). The rules for how many are in [Components](components.md) ("Buttons"). Built
  for every role (TRAK-862, TRAK-977, TRAK-985). In a player's Next-gen, Hellenic Olympic and Gold the button takes
  the look's own colour instead, `brand` with `on-brand` words (TRAK-984).
- **Brand means "selected".** A picked choice, the current tab and Next between steps are pine. So is a next step
  on a list row (`pine-buttons`), which is never orange. A tick, a completed state or a "saved" message is
  `success`, not `brand`. The pitch is `pitch`.
- **A link inside a sentence is underlined** (`underline underline-offset-2`). Pine `brand` is the same colour as
  `ink` and only 1.9:1 beside `ink-2`, so colour alone can't show it's a link.
- **Contrast.** Text is at least 4.5:1 on the page, a card and a chip. The tightest pairs are `ink-3` on a `raised`
  chip (4.55:1) and on the page (4.9:1); every other text colour is 5.1:1 or more on all three. Input edges and focus
  rings are at least 3:1, which is why text boxes use `line-strong` (3.8:1 on a card, 3.4:1 on the page), not `line`.
- **Yellow is always a fill.** "Needs you" is a solid `attention` chip with `on-attention` words (8.0:1), for every
  role (TRAK-872): use `StatusPill`'s `needs` tone or Arc's `attention` badge. Yellow is never used for words: it is
  only 1.9:1 on white. A heads-up badge (`warning`) is a soft yellow with the same dark words.
- **Status is `StatusPill`** on every role: pine words, colour only in the mark (Mist, TRAK-964). Don't write status
  classes by hand.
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
big counts, on every role, parents included; and for the one word on an opened match's orange card, "Started" or "Came
on". Win, draw and loss marks have one shape.

Figures that line up (dates, counts, scores, minutes) use `tabular-nums`. Big Shoulders has no equal-width digits (its
"1" is about half as wide as the others, and `tabular-nums` does nothing in it). So kit lettering is for a figure that
stands alone or starts a row, such as the time at the start of a schedule row. Figures that must line up down a column
(a table of minutes, stats rows, a score table) stay in the text font with `tabular-nums`.

### Sizes

Eight named text sizes and three kit-lettering sizes (Imad, 23 Dec), and a report's two headline sizes (TRAK-1108). No `text-[Npx]`. Nothing under 12 px. Picture:
[text sizes](pictures/text-sizes.png).

| Name | Size | Style | For |
|---|---|---|---|
| `text-note` | 12 px | regular or semibold | small pills, footnotes, uppercase labels |
| `text-meta` | 13 px | regular, `ink-2` or `ink-3` | meta lines in a dense list |
| `text-caption` | 14 px | regular; semibold on buttons and pills | captions, buttons, pills |
| `text-body` | 15 px | regular or medium, `ink` | body text, a row's name; medium `ink-3` for the line under a page title |
| `text-heading` | 18 px | medium, sentence case, `ink` | section headings, a pop-up's title |
| `text-card` | 20 px | semibold, tracking −0.01em | card titles (`SectionCard`'s `title`), the name of a match or a training |
| `text-title` | 28 px; 32 px from a tablet | extra-bold, tracking −0.02em | page titles, inner pages too (`PAGE_TITLE` and `INNER_TITLE` in `src/components/coach/PageTop.tsx`) |
| `text-figure` | 36 px | extra-bold, tabular | big figures (`NumberBlock`) |
| `font-kit kit-row` | 22 px | kit lettering | a time or a score in a list |
| `font-kit kit-card` | 44 px | kit lettering | a figure on a card or a tile |
| `font-kit kit-hero` | 88 px | kit lettering | a figure on a photo, a player's level |
| `font-kit kit-headline` | 35–66 px on a phone, 60–95 px from 740 px wide | kit lettering in capitals, lines at 0.99 | a report chapter's headline (see "Reports") |
| `font-kit kit-cover` | 62–97 px on a phone, 82–128 px from 740 px wide | kit lettering in capitals, lines at 0.94 | a report's cover, on Overview |

The names are set once, in `tailwind.config.ts` (TRAK-980). `font-kit` gives the letters and a `kit-` name gives their
size, so kit lettering always has both. `text-sizes-trak980.test.ts` fails on any other size, in a class or in a
`style`.

These are phone sizes. On a coach's, a player's or a parent's laptop the reading sizes (`text-note` to `text-body`) are
2 px larger and `kit-row` is 26 px (TRAK-254, `--size-*` in `src/index.css`); every other size stays. On a touch screen
a text box shows the reading sizes at 16 px, so an iPhone doesn't zoom in (TRAK-178).

Three things are drawings, not text, and keep sizes of their own: the lettering inside a drawing (a pitch, a radar
chart, a round badge's initials, a shirt number fitted to the player's card), the TRAK wordmark on the signed-out
screens (`Wordmark`), and the printed Player Passport. Arc's files and the team-kit designer keep theirs too.

### Weights

Four: regular, medium, semibold, and extra-bold for page titles, big figures and kit lettering. No light, bold or
black: the same test fails on one.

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

Only the player has a choice of look, in the player's Settings, under Appearance:

- **Dark or Light.** A player who never chose starts on Light (TRAK-856).
- **Four themes:** Trak (Pine, the default), Next-gen, Hellenic Olympic and Gold.

**A look changes colours only** (Imad, 23 Dec). The font, the corners and the pieces stay Trak's. The main button
takes the look's own colour: orange in Trak, the look's main colour in the others, so every part of the screen is in
line with the look. The shirt badge stays orange in every look. Picture: [player themes](pictures/player-themes.png).

The choice is saved on the device (`src/lib/player-theme.ts`). `PlayerFrame` puts it on `<html>`: `.trak-pine` or
`.trak-nextgen`, `data-theme`, and `data-palette` for Hellenic Olympic and Gold. Light Trak is the base colours plus
the player's own day shades for bands and events. Dark Trak, and the other three themes in Dark and Light, set their
own colours in `src/index.css`.

A look changes colours only (TRAK-984): the font, the sizes, the corners and the pieces are Trak's in all eight. The
main button is a pill in the look's colour. `e2e/player-look-colours-trak984.spec.ts` compares every player page.

## Reports

A player report has a palette of its own (Tarek, 1 Jan 2027; TRAK-1108, index TRAK-1107), from the report mockup in
[mockups/player-report](mockups/player-report/). It is used only inside a report's story, the player card inside a
report and the Full report. Every other screen keeps the role tokens above.

**The same in every look.** The report tokens are set once, in the base `:root` of `src/index.css`, and no player look
redefines them: a report reads the same in Dark and Light and in all four themes. `design-standard-tokens.test.ts`
pins the values, checks the contrast below and fails if a look sets one.

| Tailwind | Token | Role | Value |
|---|---|---|---|
| `report-pine` → `report-pine-2` | `--t-report-pine`, `--t-report-pine-2` | Overview's canvas, a gradient from one to the other | #103D2F (16 61 47) → #1A543D (26 84 61) |
| `report-mint` | `--t-report-mint` | Progress's canvas | #ADEACB (173 234 203) |
| `report-sky` | `--t-report-sky` | Matchdays' canvas | #B5DBFA (181 219 250) |
| `report-peach` | `--t-report-peach` | Training's canvas | #FFD8B5 (255 216 181) |
| `report-iris` | `--t-report-iris` | the Coach's note canvas | #D6C5F9 (214 197 249) |
| `report-lime` | `--t-report-lime` | Up next's canvas; the player's name on Overview | #D9FC81 (217 252 129) |
| `report-paper` | `--t-report-paper` | cards on a chapter; words and the shirt's letters on pine | cream #FFFBED (255 251 237) |
| `report-ink` | `--t-report-ink` | words on a chapter colour and on paper | pine #143D30 (20 61 48) |
| `report-deep` | `--t-report-deep` | the shirt letters' outline and hard shadow | #0F2E24 (15 46 36) |
| `report-orange` | `--t-report-orange` | Overview's kicker mark | #FF6B35 (255 107 53) |
| `report-peach-mark` | `--t-report-peach-mark` | Training's kicker mark | #E8521D (232 82 29) |
| `report-iris-mark` | `--t-report-iris-mark` | the Coach's note kicker mark | #5B4288 (91 66 136) |

Progress, Matchdays and Up next take `report-ink` for their kicker mark. A kicker mark is decoration, never words.

Contrast, all at least 4.5:1: `report-ink` on mint 8.9, sky 8.3, peach 9.0, iris 7.6, lime 10.5 and paper 11.7;
`report-paper` on pine 11.7 and pine-2 8.5; `report-lime` on pine 10.5 and pine-2 7.6.

**Headlines are capitals.** A chapter's headline is `font-kit kit-headline`, the cover's is `font-kit kit-cover`: kit
lettering, extra-bold, tight lines, tracking −0.025em, balanced lines. The browser sets the capitals
(`text-transform: uppercase`), never the code, so Greek capitals carry no accents: the app puts `lang="el"` on
`<html>` in Greek, and "Το παιχνίδι σου" prints ΤΟ ΠΑΙΧΝΙΔΙ ΣΟΥ. Write the words in normal case in the translation
files. The sizes follow the story's width (`cqw`), so the story sets `container-type: inline-size`; they step up from
740 px. Big Shoulders has no Greek letters, so Greek falls back to the look's text font in extra-bold.

**The shirt's letters** are cream (`report-paper`) with a `report-deep` outline and a hard `report-deep` shadow, a
one-digit number stretched wide and two digits narrowed, as in the mockup ([Components](components.md), "Jersey").
