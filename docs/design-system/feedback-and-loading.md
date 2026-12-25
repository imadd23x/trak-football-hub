# Feedback and loading

What a person sees between a tap and its result. Decided by Imad on 22 and 23 Dec 2026 (TRAK-978). With
[Colour and type](colour-and-type.md), [Spacing and corners](spacing-and-corners.md), [Components](components.md)
and [Navigation and basics](navigation-and-basics.md).

A coach at the pitch on a weak signal must not wait on a tick.

## A tap answers at once

Arc's `Button` shows the press and has a `loading` state. Every other link, button and choice fades a little while the
finger is down. That is one rule in `src/index.css` (TRAK-991), so a new row or tile needs no pressed style of its own.

A row or card whose name covers it (`after:inset-0`) fades whole: `data-press` goes on the row and `data-cover` on the
link, as in `EventRow`. `press-and-saves-trak991.spec.ts` presses everything on each role's main pages.

## Loading is a skeleton

Every page loads with a skeleton, and the skeleton has the shape of the content behind it: the title, the cards and
the rows sit where the real ones land (Arc `skeleton`). No "Loading…" sentence. No spinner for a page. Keep a spoken
label for screen readers. Picture: [loading](pictures/loading.png).

The coach's pages have had page outlines since TRAK-884, and every other page since TRAK-990. The pieces are in
`src/components/trak/Outline.tsx`:

- `Outline` holds the shape and its spoken label. `Bone` is a block; `BoneText` is a line of words in its own text size.
- `Arriving` keeps the outline up until everything on the page is in, then shows the page once.
- A read that changes nothing on the page's height says so: `meta: { movesNothing: true }`.

A sheet or a part inside a page uses `LoadingSkeleton`. `page-outlines-trak990.spec.ts` opens every page on a slow
connection and fails if anything moves more than a few pixels. `no-loading-words-trak990.test.ts` fails if a page
shows loading words.

## Saves

| Kind | Examples | What the screen does |
|---|---|---|
| Safe: shows first | ticking the register, "going" or "can't make it", marking a thing done or seen, reordering, bookmarking | Changes at once and saves behind it. If the save fails, the screen goes back and a toast says so |
| Reaches a family: waits | sharing a plan, publishing a report or an evaluation, sending a task or an announcement, consent, account changes | Waits for the server. Progress shows inside the button. The rest of the screen stays usable |

`useShowFirst` (`src/lib/show-first.ts`) makes a save show first: it takes back only that change when the save fails,
and two taps on the same thing save in order.

The coach's pitch-side screens, sorted (TRAK-991):

| Screen | Shows first | Waits |
|---|---|---|
| Register | a player's tick, All here | Save register |
| Availability | confirming a player, or taking it back | |
| Line-up | moving a player, changing the formation | Share plan |
| Evaluation | every answer and note; Save draft and "Next" save behind it | Publish, Player of the match |
| Home | done, urgent and remove on the coach's own to-dos; their order | |

What a coach types or ticks stays on the screen when a waiting save fails.

## Nothing jumps

Hold the space for anything that arrives late: pictures, counts, rows. A sheet keeps its height once it is open.

## One motion set

Arc's motion tokens (`src/components/arc/lib/motion-tokens.ts`), and nothing else. Motion shows where a thing came
from or went. It never delays the result. Reduced motion is respected.

## Empty and failed

| State | Piece |
|---|---|
| Nothing to show on a page | Arc `empty-state`: one line and one action at most |
| A page, or a part of one, failed to load | an inline Arc `alert` with Retry: `LoadAlert`, or `LoadError` when there's no sentence of its own (`src/components/trak/LoadError.tsx`) |
| An action failed | a toast |
| An action worked | a toast only where the screen doesn't already show the result |

A card whose own list is empty says so in one line inside the card, without the picture.

One exception (Imad, 23 Dec, TRAK-994): the coach's Matches and Training pages, when nothing is coming up, use Arc's
Empty states block (`src/components/arc/blocks/empty-states/`). It's one drawing, a pitch or a cone, that changes
from one to the other between the two pages. The same rule holds: one line and one action. Don't swap it for
`empty-state`.
