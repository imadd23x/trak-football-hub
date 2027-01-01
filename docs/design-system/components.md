# Components

The shared pieces that apply [Colour and type](colour-and-type.md) and [Spacing and corners](spacing-and-corners.md).
New and changed screens build with these instead of their own classes. Set by TRAK-768; the rules for every role
were decided on 22 and 23 Dec 2026 (TRAK-978).

If a screen needs a piece this file lacks, add the piece to the shared set in its own pull request, with a section
here. Then use it. Don't keep a private copy in a page file.

Trak's own pieces import from `@/components/trak/standard` (also re-exported from `@/components/trak`). Every piece
uses role tokens only; `standard-pieces.test.tsx` checks. Arc's pieces live in `src/components/arc/` and are used as
they come: don't restyle one in a page file.

## Section heading

One style on every role (Imad, 22 Dec): 18 px medium, sentence case, `ink`. No small capitals. Picture:
[section headings](pictures/section-headings.png).

```tsx
<SectionLabel action={<Button variant="secondary">Edit objectives</Button>}>Season objectives</SectionLabel>
```

`as` (`'h2'` default, or `'h3'`), `id`, `action`. Its class is exported as `SECTION_LABEL` for a heading that isn't a
heading element.

Every section heading on every role uses `SectionLabel`, or `SECTION_LABEL` on its own heading element when it needs
a `ref`, a `style` or an extra class (TRAK-981). `familyH2` in `trak/FamilyPage.tsx` is another name for it. `bar` puts
a thin bar in a group's colour before the words, for Squad's position groups. A line of text that only borrows the size, such as a summary or a
player's name on a card, is not a section heading and keeps its own class.

## StatusPill

Mist (TRAK-964): one look for every status, on every role. The words are always pine; colour is only the mark. The
same status has the same word and the same look in a list, beside a page title and on a photo.

```tsx
<StatusPill tone="done">All placed</StatusPill>
<StatusPill tone="needs">1 missing</StatusPill>
<StatusPill tone="needs" mark={false}>No plan</StatusPill>
<StatusPill tone="fact" size="sm">Default for 11-a-side</StatusPill>
<StatusPill tone="band" color={band.color}>Steady</StatusPill>
```

`tone`: `needs` (yellow bar, the only bold one: it waits on the coach, or on a player's screen the reader), `watch`
(yellow bar), `risk` (red bar), `good` (green bar), `done` (green tick), `fact` (no mark, `ink-2` words), `band` (the
bar in `color`, a band's colour from `BANDS`). `mark={false}` drops the mark (No plan). `size`: `'md'` 26 px with
14 px words, `'sm'` 22 px with 13 px. `on`: `'card'` (default: mist fill on a white card) or `'page'` (white fill on
the mist page); inside `[data-event-photo]` it turns to glass by itself. Flat, fully rounded, 1 px hairline.

Live on coach, player and parent screens (TRAK-988). The signed-out pages take it in TRAK-976.

## NumberBlock

A big figure with its caption on the baseline, and an optional thin progress bar.

```tsx
<NumberBlock value="14 / 15" caption="have 1–2 objectives" progress={14 / 15} tone="needs" />
```

`progress` runs from 0 to 1 and is announced as a progress bar named by the caption. `tone` colours the bar: good
green, needs yellow (`attention`), neutral ink.

## Jersey

The player's shirt from behind, with the surname above the number, for a report's story and its Full report
(TRAK-1075). My card shows the name and number without it (TRAK-1106).

```tsx
<Jersey name="Alex Costa" shirt={8} className="w-64" />
```

One blank illustration (`src/components/player/art/jersey.webp`) with kit lettering drawn over it from the name and
number passed in, printed as in the report mockup: cream with a pine outline and a hard pine shadow, in the report
tokens (TRAK-1108, [Colour and type](colour-and-type.md), "Reports"). Never bake a name or number into the art. The surname follows My card
(`surnameOf`: everything after the first name). A long name squeezes to fit the back, and with no number the back
stays bare. The shirt keeps its proportions at any width and stays upright. Its entry only fades and rises, and reduced
motion has none. Beside the player's name it is hidden from screen readers. Add `labelled` when it stands alone and
needs to name itself ("Shirt: Costa, number 8"). The number is the one on the roster now, decoration and never a
record of a past period.

## Cards

One card, four named kinds beside it (Imad, 23 Dec; the notice, 29 Dec). No hand-built shell. A new kind needs the owner's yes.
Picture: [cards, by job](pictures/cards-by-job.png).

| Kind | What it is | How many |
|---|---|---|
| Card (`SectionCard`) | The default and the only shell: white, a 1 px `line` edge, 16 px corners, 20 px inside (24 on a laptop). Rows, forms, lists and pop-ups sit in it | any |
| Photo card (`src/components/coach/PhotoCard.tsx`) | The next match and the next training, on a dark photo | one a page |
| Notice (`Notice`, `src/components/player/FromCoach.tsx`) | A message from the coach on a player's Home, whole, on `brand` (TRAK-1087) | one a message |
| Next-step card (`NextStepCard`) | The pine block on Home with the one orange button | one a page |
| Tile (`Tile`, inside a `<dl>`) | A kit-lettered figure with its label | any |

The player's card stays Trak's own. Nothing else looks like it.

```tsx
<SectionCard title="Positions" pill={<StatusPill tone="done">All placed</StatusPill>}
  action={<Button variant="ghost">View pitch</Button>} footer={<UnitPills />}>
  <NumberBlock value="15 / 15" caption="players placed" progress={1} tone="good" />
</SectionCard>
```

`title`, `pill`, `action` make the header row (`titleAs` is `'h3'` under a section heading, `'h2'` where nothing
labels the card from above); `footer` sits under a `line-soft` hairline; `as` is `'section'` (default), `'div'` or
`'article'`. A titled card is a region named by its title.

**Symmetry** (Imad, 23 Dec). Picture: [the tile and the player's card](pictures/tile-and-players-card.png).

- A tile's figure and its label sit on the tile's centre line, with the same space left and right.
- Every line of the player's card sits on the centre line, in this order: club and age group, name, number,
  position, rating band, then the three figures.
- The club and the age group share the top line with no comma: "Trak Test Academy U18".

A card that is itself a list, a link or an article can't be a `SectionCard`. It takes the same shell as a class
(TRAK-986):

- `CARD`: the edge, the corners and the standard room inside.
- `CARD_EDGE`: the same without the room, for a list whose rows run to the card's edges and bring their own.
- `LIST`, `LIST_ROW`, `ROW_BAR`, `MORE` and `PAST_ROW` (`standard/lists.ts`): a coach's list of matches or trainings,
  "Show all" beside its heading, and the row under it that opens the past.

Nothing else writes a card's classes: `npm run check:design` counts them, and the count is 0.

## Page header

One header on every role. The rule, with its two phone forms and its laptop form, is in
[Navigation and basics](navigation-and-basics.md).

`PageTop` (`src/components/coach/PageTop.tsx`) is every coach page's header: the title in the standard style, and
optionally `subtitle` and `pill` beside it. On a laptop that row stays under the top bar as the page scrolls, so draw
`PageTop` beside the page's content, not inside a box that ends before it.

`FamilyPage` (`src/components/trak/FamilyPage.tsx`) is the header of a page a parent or a player opened: `title`, `from`
(the page it returns to), and optionally `status`, `details` and `tabs`. `FamilyPageOutline` is its loading state. Put a `DetailsStrip` in its `below` for a page's facts:

```tsx
<PageTop title="Season plan" subtitle="U16 · 15 players" pill={<StatusPill tone="done">Shared 22 Nov</StatusPill>}
  below={<DetailsStrip items={[{ icon: CalendarDays, label: 'Season', value: '3 Aug 2026 to 30 May 2027' }]}
    callout="Next report: Sun 29 Nov 2026" action={<Button variant="ghost">Edit schedule</Button>} />} />
```

`DetailsStrip`: `items` (`icon`, `label`, `value`), `callout` (shown as a needs pill), `action`.

## Buttons

Arc's `Button` (`@/components/arc/button/button`), with no Trak-only variants. Every role's buttons are pills
(Imad, 22 Dec). Pictures: [buttons](pictures/buttons.png), [one orange button](pictures/one-orange-button.png).

| Standard | Arc variant | Look |
|---|---|---|
| Main | `primary` | an orange `you` pill with `on-you` words: the next step |
| Outlined | `secondary` | `line` edge, `ink` text; the edge darkens on hover |
| Plain | `ghost` | no edge, `ink-2` text, `raised` on hover |
| Delete | `danger` | `danger` text |

Every size is at least 44 px tall, with 14 px semibold text.

**One orange button.**

- The button Trak wants pressed next is orange, on every role.
- On an opened page it is the only orange button. Create is orange on Home and the list pages and turns white with
  a `line` edge on an opened page (`create-quiet`, set by `openedPage` in `src/lib/coach-places.ts`, TRAK-977).
- On Home's to-do list only the top row's step is orange (`data-todo-first`); the others are outlined.
- The next step on each row of a list (Events, Matches, Training) is never orange: Create is the list page's orange
  button. Those rows, Next between steps and a picked choice are pine (`pine-buttons`, TRAK-862).
- On a player's screen the shirt badge stays orange on purpose. It opens the player's card, stats, badges and
  awards.
- The menu is called Create on every screen size.

**No hand-styled `<button>`** (TRAK-985; `buttons-trak985.test.tsx` fails on one). Beside Arc's `Button` there are four
shared pieces in `src/components/trak/standard`. Each shows a press and keyboard focus and never submits a form:

| Piece | Job |
|---|---|
| `IconButton` | only an icon, round, 44 px; `label` names it. `outlined` has a line; `onBrand` sits on pine. Edit and Remove are `EditIcon` and `RemoveIcon` |
| `RowButton` | a whole row, tile, face or swatch that opens a page or is chosen; it draws nothing itself |
| `Chip` | a small pill that filters, switches on (`on`) or adds something |
| `TextButton` | words that act: "Show all", "Try again" in a sentence |

A label that may not fit one line on a phone, such as a child's full name in Greek, takes `Button`'s `wrap`.

The orange and the pill are set once, in `src/index.css` (`--button-main` and `--radius-button`), for every role. A
player's button is a pill too, in the colour of their look: orange in Trak, mint in Next-gen, gold in Hellenic Olympic
and in Gold.

## Tabs, segmented controls and chips

Each has one job (Imad, 23 Dec). Picture: [tabs](pictures/tabs.png).

| Piece | Job | Arc piece |
|---|---|---|
| Underline tabs | switch between a page's sections, on every role | `tabs`, through `SectionTabs`. An inner page has them in Arc's page header |
| Segmented control | switch the view of the same content (Pitch or List) | `segmented-control` |
| Chips | filter a list | `chip-group` |

Tabs too wide for a phone scroll sideways within their row. In a form, a segmented control or chips may also hold an
answer; they never switch a section. The parent's Settings pills change with Settings.

## Event row

A training, a match or another event in a list is one shared piece (Imad, 23 Dec): the colour bar, the day, the
kit-lettered time, the name, then the place or the squad. A role adds only its last part: the coach's status and
steps, the player's reply buttons. Picture: [event rows](pictures/event-rows.png).

- Parent and player Events look the same. "Can't make it" is Arc's `danger` button: red words in a thin line, no pale red
  fill. On a match photo it stays white.
- The coach's Events tab takes the same row.
- The coach's Training tab keeps its own layout.

`EventRow` in `src/components/trak/standard` (TRAK-989), in an `EVENT_LIST`. `open` draws the link or button that opens
the event and covers the whole row; `status` holds the role's pills and `action` its buttons; a coach's steps go under
the row as children. A parent's and a player's lists use `FamilyEventRow` (`src/components/player/EventRow.tsx`), which
fills in the rest from the event. The name comes from `eventName`, so a match is "vs" its opponent for everyone. Where
the row is narrower than 480 px the last part goes under the name. Home or away, and the meeting time, are in the
event's pop-up.

A win, a draw or a loss is `ResultMark`: a small square with its letter. A score in a list leads its row in
`font-kit kit-row`, with the result as a word in the line under the name.

A player's results (`MatchMonths` in `src/components/player/MatchList.tsx`, TRAK-1091) are a card to each month, so
that Matches can't be taken for Events. The score leads each row in a 12 px box in `font-kit kit-card`: filled with
`brand` when they played, a dashed `line-strong` edge with `ink-3` figures when they didn't. What they did is drawn (a
ball for a goal, a boot for an assist, a green arrow for coming on), so the row's link says it in words. `ResultMark`
ends the row.

A match, opened from there (`src/components/player/MatchOpened.tsx`, TRAK-1094), leads with what the player did, not with
the score they have just seen: the day and the score in one line (`kit-row`), then the orange `you` card, with their shirt
on a `pitch` where they started and "Started" or "Came on" in `font-kit kit-card`. The coach's note is on `brand`. What
was asked is a label, the words, then how it went: a `success` tick or arrow, an `attention` dash, or a dashed ring for
"Not yet", always beside its word. A match not played is a dashed box, then the next match. The welcome's preview draws
the same parts.

## Loading, empty and failed

Arc's `skeleton`, `empty-state` and `alert`. The rules are in [Feedback and loading](feedback-and-loading.md).

## Frame (laptop)

Arc's side rail (`src/components/arc/blocks/sidebar-rail/`), used by the coach frame (`CoachFrame`) and the player and
parent frame (`FamilyFrame`). Set by TRAK-769.

- **Rail:** 192 px open, 68 px folded (`RAIL_WIDTH`), on the `rail` colour with a `line` edge. Rows are 44 px with
  12 px corners, 18 px icons and 14 px text; the current row has an `ink/8` fill and semibold `ink` text, other rows
  `ink-2` with `ink/5` on hover. Brand and profile rows are 64 px.
- **Fold:** the panel button in the top bar, or `[`, folds the rail; folded rows show their name as a tooltip. With a
  `foldKey`, the rail remembers the person's fold on the device (`CoachFrame` uses `trak.coach.railFolded`; the family
  frame keeps none). A window under 760 px wide always starts folded.
- **Top bar:** 64 px, sticky, `ground` at 95% with a blur, a `line-soft` hairline under it. Left: the fold button and
  the trail (14 px, the current page semibold). Right: the bell (44 px, outlined, with its count) and Create (44 px, as wide as its word; orange or white by the rule above). Full-height pages fit under
  it (`calc(100vh - 64px)`).
- **Squad picker:** Arc's `TeamSwitcher` with `size="compact"`: one 44 px line, "U16 · 15" (`squadPill`), a dark
  28 px tile and a chevron. The open menu still lists each squad with its size in players.
- **Phone and tablet:** the glass tab bar with Create (a "+") stays; the avatar opens the same rail as a sheet, with
  the same row styles.
