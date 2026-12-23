# Feedback and loading

What a person sees between a tap and its result. Decided by Imad on 22 and 23 Dec 2026 (TRAK-978). With
[Colour and type](colour-and-type.md), [Spacing and corners](spacing-and-corners.md), [Components](components.md)
and [Navigation and basics](navigation-and-basics.md).

A coach at the pitch on a weak signal must not wait on a tick.

## A tap answers at once

Arc's `Button` shows the press and has a `loading` state. Rows, tiles and icon buttons take one shared pressed style
(TRAK-991). On 21 Dec, 9 of 275 hand-styled buttons showed a press.

## Loading is a skeleton

Every page loads with a skeleton, and the skeleton has the shape of the content behind it: the title, the cards and
the rows sit where the real ones land (Arc `skeleton`). No "Loading…" sentence. No spinner for a page. Keep a spoken
label for screen readers. Picture: [loading](pictures/loading.png).

The coach's pages have page outlines since TRAK-884. On 21 Dec, 9 pages had a skeleton and 26 showed loading words;
TRAK-990 gives each of those its own.

## Saves

| Kind | Examples | What the screen does |
|---|---|---|
| Safe: shows first | ticking the register, "going" or "can't make it", marking a thing done or seen, reordering, bookmarking | Changes at once and saves behind it. If the save fails, the screen goes back and a toast says so |
| Reaches a family: waits | sharing a plan, publishing a report or an evaluation, sending a task or an announcement, consent, account changes | Waits for the server. Progress shows inside the button. The rest of the screen stays usable |

TRAK-991 lists each save on the coach's pitch-side screens and sorts it into one of the two.

## Nothing jumps

Hold the space for anything that arrives late: pictures, counts, rows. A sheet keeps its height once it is open.

## One motion set

Arc's motion tokens (`src/components/arc/lib/motion-tokens.ts`), and nothing else. Motion shows where a thing came
from or went. It never delays the result. Reduced motion is respected.

## Empty and failed

| State | Piece |
|---|---|
| Nothing to show | Arc `empty-state`: one line and one action at most |
| A page failed to load | an inline Arc `alert` with Retry |
| An action failed | a toast |
| An action worked | a toast only where the screen doesn't already show the result |

One exception (Imad, 23 Dec, TRAK-994): the coach's Matches and Training pages, when nothing is coming up, use Arc's
Empty states block (`src/components/arc/blocks/empty-states/`). It's one drawing, a pitch or a cone, that changes
from one to the other between the two pages. The same rule holds: one line and one action. Don't swap it for
`empty-state`.
