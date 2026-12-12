# Light for every player theme: Next-gen, Hellenic Olympic and Gold

Index issue: TRAK-799 (steps TRAK-800 to TRAK-803). Approved by Kostas, 12 Dec 2026.
Mockup with real screens, dark beside light: https://claude.ai/artifact/UG5mdRAxJYHyS6PuxHsQqL

## Why

A player who picks Next-gen, Hellenic Olympic or Gold and then switches to Light gets the plain light app, so all three
look the same. Each theme should get a day version of its own dark colours, as TRAK-762 did for Trak (Light Pine).

## Goals

- Light keeps the player look on for every theme, with each theme's own day colours.
- Every word keeps 4.5 to 1 or more on its background. A text box's edge keeps 3 to 1.
- Dark stays as it is. So do Trak's Dark and Light, and the coach and parent screens.

## Non-goals

- No change to layout, fonts, kit lettering, corners, the square before each section title, or the page's soft glow.
- No new theme, and no change to the theme names or hints.

## Approaches

1. **Token blocks per theme, as Light Pine does (chosen).** Each theme gets a `[data-theme="light"]` block of the same
   tokens its dark block sets. The frame sets `data-theme="light"` for every theme. This is small, matches TRAK-762, and
   needs no component changes.
2. Light variants worked out from the dark tokens (colour-mix). Less to write, but the shades can't be tuned for
   readability one by one, and they're harder to read in the stylesheet.
3. A separate class per light theme. This duplicates the next-gen finishes, and every `.trak-nextgen` rule would need a
   twin.

## Decided

- **Colours** (from the mockup):

  | | Background | Cards | Writing | Main colour | Lines | "You" |
  |---|---|---|---|---|---|---|
  | Next-gen | #F3F6FA | #FFFFFF | #0E1116 | #08705E | #DDE2EA | #F2C94C |
  | Hellenic Olympic | #ECF2F9 | #FFFFFF | #081224 | #7A5C00 | #E4D8B4 | #38BDF8 |
  | Gold | #FAF6ED | #FFFFFF | #141005 | #805E08 | #EADEC0 | #38BDF8 |

- The main colour is a deeper shade than in dark, because bright mint and gold can't be read as words on white. "You"
  stays bright, because it is almost always a filled badge with dark writing.
- Bands and event kinds take Light Pine's day shades. The match photo keeps the theme's dark colours. Can't make it
  is a pale red pill, as in Light Pine.
- Hellenic and Gold stay close to each other (both lean on gold). Kostas accepted this.
- Choosing a theme keeps the player's Dark or Light choice. Today it switches back to Dark. (Claude's call, approved.)
- With Light on, Profile's theme swatches show each theme's light colours. (Claude's call, approved.)

## Steps

1. TRAK-800: Light turns on for every theme, with Next-gen's day colours.
2. TRAK-801: Hellenic Olympic's day colours.
3. TRAK-802: Gold's day colours.
4. TRAK-803: Changing theme keeps Dark or Light, and Profile's swatches follow Light.

## Left to the builder

The exact ink-2, ink-3, raised and line-soft shades, within the contrast rules above. The spike's values are in TRAK-799.
