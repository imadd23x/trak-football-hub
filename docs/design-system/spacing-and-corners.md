# Spacing and corners

One standard for every Trak screen: coach, parent, player, academy admin and the signed-out pages.
Set by TRAK-464 (PR #642, 15 Nov 2026), part of the design system (TRAK-241). Confirmed on 23 Dec 2026 with one
change: buttons are pills on every role. New and changed screens follow it. Colours and text sizes are in
[Colour and type](colour-and-type.md); the shared pieces that apply all three are in [Components](components.md).

## Corners

Four sizes. Round things (buttons, pills, avatars, dots) are round.

| Size | Used for | Tailwind | CSS token |
|---|---|---|---|
| 16 px | Cards, sheets, panels, menus | `rounded-2xl` (`rounded-3xl` is also 16 px) | `--radius-panel`, `--radius-surface` |
| 12 px | Boxes and inputs inside a card (unless they sit 8 px or less from the card's edge: see below); list rows | `rounded-xl`, `rounded-lg`, `rounded-md` | `--radius-control`, `--radius` |
| 8 px | Small labels and chips | `rounded-sm` | |
| 4 px | Tiny things: checkboxes, small marks | `rounded` | |
| Round | Buttons, pills, avatars, dots | `rounded-full` | `--radius-button` |

- Thin bars and chart keys (2 px tall or wide) may use 2 px.
- No one-off sizes such as `rounded-[14px]`. Use the nearest size above (except a corner worked out by the rule below).
  Main had 23 one-off corners outside that rule on 21 Dec; TRAK-986 removes them.
- A button joined to another (split button) keeps its outer ends round and squares the inner ones.
- Buttons are pills on the coach's screens (`--radius-button` in `src/index.css`). Parent, academy and signed-out
  buttons follow in TRAK-985 and the player's in TRAK-984; until then they have 12 px corners.

### A shape close inside a card follows the card's corner

Set by Imad on 5 Dec 2026 (TRAK-758, TRAK-759). When a rounded shape sits 8 px or less from the edge of the
card, menu or panel around it, the same corner on both would leave an even gap on the sides but a wider one in
the corner. So the inner corner follows the outer one:

- **Inner corner = outer corner − border − padding.** E.g. a card of 16 px with a 1 px border and 5 px of
  padding: 16 − 1 − 5 = 10 px.
- **Never below half the outer corner.**
- **Only within 8 px of the edge.** A box further in keeps 12 px.
- **Pills stay pills.**

| Where | Outer / border / padding | Inner | CSS token |
|---|---|---|---|
| The items in a menu, and their highlight: Dropdown menu, ButtonGroup's overflow menu, SplitButton's menu, PageHeader's menu, TimePicker, Combobox | 16 / 1 / 5 | 10 px | `--radius-menu-item` |
| Select's items | 16 / 1 / 6 | 9 px | `--radius-select-item` |
| Segmented control: buttons and the moving highlight (TRAK-760) | 12 / 1 / 3 | 8 px | from `--radius-control` |
| Tabs: tabs and their highlight; the scroll arrows sit on the border | 12 / 1 / 4; 12 / 1 / 0 | 7 px; 11 px | from `--radius-control` |
| Team switcher: rows, highlight and footer buttons | 16 / 1 / 4 | 11 px | `--row-radius`, from `--radius-panel` |
| Squad list person rows | 16 / 1 / 8 | 8 px (7, floored) | from `--radius-panel` |
| Alerts list at 380 px and below | 16 / 1 / 5 | 10 px | from `--radius-panel` |
| Create menu (the + that opens into a menu) items | 24 / 1 / 6 | 17 px | `--morph-item-radius` |
| Number field steppers, ButtonGroup's highlight | already outer − inset − 1 | floor added | from `--radius-control` |

- The week picker's day buttons, time slots and empty box take the theme's control corner (`--radius-control`), so they are
  never rounder than their card.

One-off places (TRAK-761):

| Where | Outer / border / gap | Inner |
|---|---|---|
| Season plan › formation › View (Pitch / List) | 12 / 2 / 2 | 8 px (`rounded-sm`) |
| Drill card bookmark (Drill Library, club drills) | 16 / 1 / 5; on a tablet 16 / 1 / 7 | 10 px (`rounded-[10px]`); 8 px (`tablet:rounded-sm`) |
| Row links in a list (player Matches, family Events, previous matches): the focus ring | 16 / 1 / 0 | 15 px (`rounded-2xl-inset`) |
| Player Home › Your season: the four count tiles | 16 / 1 / 5 | 10 px (`rounded-[var(--radius-menu-item)]`) |

- A corner worked out by this rule may be written as `rounded-[Npx]`, with the sum in a comment beside it. It is
  the one exception to "no one-off sizes".
- Round buttons near a box's corner sit 8 px or more from its edges, so the rule doesn't apply to them: the clear (×)
  button in the Squad search, the open select list's close circle (24 px, drawn inside its 36 px hit area) and the
  close button in the open Create menu.

The tokens are worked out from `--radius-panel` on each `.arc` element. Use a token, never a number in a
component's file.

A player's look changes colours only (Imad, 23 Dec), so every look has these corners. Until TRAK-984 lands,
Next-gen still has 8 px panels and Hellenic Olympic and Gold 10 px, and the tokens work out smaller inner corners
for them. Don't build on that.

## Spacing

| Where | Space |
|---|---|
| Inside a card | 20 px; 24 px on a laptop (`p-5 laptop:p-6`) |
| Inside a box within a card | at least 12 px (`p-3`) |
| Between two lines of text in a row | at least 4 px (`gap-1`) |
| A title and the line under it | 8 px (`gap-2` or `mt-2`) |
| Cards in a list | 16 px (`gap-4` or `space-y-4`) |
| A page's sections | 40 px; 48 px on a laptop (`gap-10 laptop:gap-12`), the design standard (TRAK-768) |
| Page sides | `WIDE_COLUMN` in `src/components/trak/MobileShell.tsx` (20 px phone, 32 px tablet and up) |

Arc components use the `--space-*` tokens in `src/components/arc/arc-theme.css` (`--space-1` is 4 px, `--space-2` 8 px, and so on).

## Not covered

- The team-kit designer (`src/components/trak/kits/*.css`) keeps its own dark design.

## Where the sizes live

- `src/components/arc/arc-theme.css`: `--radius-*` (including `--radius-menu-item` and `--radius-select-item`) and `--space-*`.
- `src/index.css`: `--radius` (12 px).
- `tailwind.config.ts`: `rounded-md` and `rounded-3xl` overrides.
