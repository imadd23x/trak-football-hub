# Player report mockup

The look TRAK-1107 builds into the app's player reports (Tarek, 1 Jan 2027): a six-chapter story (Overview, Progress,
Matchdays, Training, Coach's note, Up next), its Full report and the player card inside a report. Kept here so every
slice can read exact values. It is a reference, not app code: nothing imports it, the app's build, type check and lint
leave it out, and nothing links to it from the app.

Open it through the project's Vite server: `npm run dev`, then `/docs/design-system/mockups/player-report/`. The
window's width gives the phone or the laptop layout; the toolbar switches to a phone preview.

## Files

| File | What it holds |
|---|---|
| `main.tsx` | the reader: chapters, tracks, the Full report and the player card pop-ups |
| `chapters.tsx` | each chapter's words and layout |
| `art.tsx` | the drawings: the jersey with its lettering, the poster, the crest, the tactics board, the scribble |
| `story.css` | every colour, size and spacing |
| `season.ts` | the synthetic season: two reports for one made-up player, Alex Costa, number 8, against made-up teams |

## Values in the design standard

The mockup's colours are report tokens, the same in every player look (`--t-report-*`, Tailwind's `report-*`). Its
`h1` is `font-kit kit-headline`, the cover's is `font-kit kit-cover`. Both are listed in
[Colour and type](../../colour-and-type.md), "Reports". Use the names, never the hex codes in `story.css`: that file
keeps them only as the record of the mockup.

The mockup is English only and writes its capitals in code. The app writes them with the browser's uppercase, so Greek
capitals lose their accents.

## What the app has and hasn't

The records in `season.ts` are richer than a sent report. A sent report has ratings, not a word per skill, and no
coach's lead line, comment per match or coach's title. TRAK-1107 fills those with set phrases chosen from the ratings,
in English and Greek, and adds no coach fields. The illustrated match moves and the first-focus control are prototype
features.

## Artwork

The jersey and the tactics board are the repository's own art, `src/components/player/art/jersey.webp` and
`clipboard.webp`. The mockup's larger PNG copies and its reference drawing of a player are not kept. The lettering is
never in the art: `Jersey` draws the surname and number over the blank shirt.
