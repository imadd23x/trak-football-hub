# Components

The shared pieces that apply [Colour and type](colour-and-type.md) and [Spacing and corners](spacing-and-corners.md).
New and changed screens build with these instead of their own classes. Set by TRAK-768.

All import from `@/components/trak/standard` (also re-exported from `@/components/trak`). Every piece uses role tokens
only; `standard-pieces.test.tsx` checks.

## SectionLabel

The small uppercase label above each section of a page.

```tsx
<SectionLabel action={<Button variant="secondary">Edit objectives</Button>}>Season objectives</SectionLabel>
```

`as` (`'h2'` default, or `'h3'`), `id`, `action`. Its class is exported as `SECTION_LABEL` for a label that isn't a
heading.

## StatusPill

Mist (TRAK-965, Pen page `wuASz`): one look for every status. The words are always pine; colour is only the mark.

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

## NumberBlock

A big figure with its caption on the baseline, and an optional thin progress bar.

```tsx
<NumberBlock value="14 / 15" caption="have 1–2 objectives" progress={14 / 15} tone="needs" />
```

`progress` runs from 0 to 1 and is announced as a progress bar named by the caption. `tone` colours the bar: good
green, needs yellow (`attention`), neutral ink.

## SectionCard

A card: white, `line` edge, 16 px corners, 20/24 px padding. A titled card is a region named by its title.

```tsx
<SectionCard title="Positions" pill={<StatusPill tone="done">All placed</StatusPill>}
  action={<Button variant="ghost">View pitch</Button>} footer={<UnitPills />}>
  <NumberBlock value="15 / 15" caption="players placed" progress={1} tone="good" />
</SectionCard>
```

`title`, `pill`, `action` make the header row (`titleAs` is `'h3'` under a section label, `'h2'` where nothing labels the card from above); `footer` sits under a `line-soft` hairline; `as` is `'section'` (default),
`'div'` or `'article'`.

## Page header

`PageTop` (`src/components/coach/PageTop.tsx`) is every coach page's header: the title in the standard style, and
optionally `subtitle` and `pill` beside it. Put a `DetailsStrip` in its `below` for a page's facts:

```tsx
<PageTop title="Season plan" subtitle="U16 · 15 players" pill={<StatusPill tone="done">Shared 22 Nov</StatusPill>}
  below={<DetailsStrip items={[{ icon: CalendarDays, label: 'Season', value: '3 Aug 2026 — 30 May 2027' }]}
    callout="Next report: Sun 29 Nov 2026" action={<Button variant="ghost">Edit schedule</Button>} />} />
```

`DetailsStrip`: `items` (`icon`, `label`, `value`), `callout` (shown as a needs pill), `action`.

## Buttons

Arc's `Button` (`@/components/arc/button/button`), with no Trak-only variants:

| Standard | Arc variant | Look |
|---|---|---|
| Main | `primary` | pine fill, mist text; on a coach's screens an orange pill with pine text (see colour-and-type.md) |
| Outlined | `secondary` | `line` edge, `ink` text; the edge darkens on hover |
| Plain | `ghost` | no edge, `ink-2` text, `raised` on hover |
| Delete | `danger` | `danger` text |

Every size is at least 44 px tall, with 12 px corners and 14 px semibold text.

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
  the trail (14 px, the current page semibold). Right: the bell (44 px outlined square with its count) and "+ Create"
  (the main button, 44 px, as wide as its word). Full-height pages fit under it (`calc(100vh - 64px)`).
- **Squad picker:** Arc's `TeamSwitcher` with `size="compact"`: one 44 px line, "U16 · 15" (`squadPill`), a dark
  28 px tile and a chevron. The open menu still lists each squad with its size in players.
- **Phone and tablet:** the glass tab bar with "+" stays; the avatar opens the same rail as a sheet, with the same row
  styles.
