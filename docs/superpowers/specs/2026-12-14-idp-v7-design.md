# Player development flow (IDP v7)

Status: approved · 14 Dec 2026 · Owner: Product · Linear: TRAK-810 (index), TRAK-811 to TRAK-837

## Intent

A season becomes a loop the player takes part in. The coach rates four rating bands, sets two objectives and picks the
report days. Before each report day the player looks back on their own objectives (the self-reflection). The report
opens once they have, shows their word beside the coach's and names next period's objectives. A low rating band can
come with homework. Matches record where each player played. A player joining a squad answers three questions, and
badges mark what they've done.

## Rules

- Four rating bands: Technical, Tactical, Physical, Attitude, on the five bands (Exceptional to Difficult). A squad
  whose age group is U12 or younger rates in three stages instead: Exploring, Emerging, Consistent. Older six-area
  assessments and sent reports keep their six areas.
- Two open objectives per player, always. The player's own choice can be one of the two.
- Report days come every 4, 6, 8 or 12 weeks, counted back from the season's last day, so the last report goes out on
  it. A day less than half a gap after the season's first day is dropped. This applies to every season plan.
- The report period runs from the day after the previous report day (or the season's first day) to the report day.
- What a player writes (why, their own words, joining answers) reaches the player and their coach only. It is in the
  player's data export and is deleted with the account. Parents see the player's word on each objective in the
  report, nothing else from the self-reflection.
- Counts and Remind exist for self-reflections, joining questions and homework only. Ordinary tasks keep the rule of
  TRAK-670: no count, never who hasn't answered.
- Remind works in the app (a task and the bell). No email.
- Badges are private to the player, built only from counts the player can already see, and never compare players.

## Switches

- `idp`: the whole flow. On for Trak Test Academy only until TRAK-837 turns it on for every academy.
- `badges`: badges on My card and Home, on the same terms.
- Player screens are built in the player look (`player_frame` + `player_look`) only.
- Report days (TRAK-816) and report period labels (TRAK-817) apply without the switch.

## Build order

1. Foundation: switches and this spec (TRAK-811).
2. Four rating bands: database (812), coach rates four (813), coach screens (814), player and parent screens (815).
3. Report days: counted back (816), period labels (817).
4. Self-reflection: database (818), the player's flow (819), report opens after it (820), the coach reads them (821).
5. The report: frozen report keeps the new parts (822), report screens (823).
6. Homework: database (824), drill list (825), the coach gives it (826), the player does it (827).
7. Where they played: database (828), Who played with lines (829), the player page (830).
8. New squad and joining: positions on a pitch (831), joining questions (832), the coach sees answers (833).
9. Badges: counts and list (834), My card and Home (835).
10. Fresh data in Trak Test Academy (836), live check and roll-out (837).

## Non-goals

- A squad average or squad-wide homework.
- Email reminders.
- Changing older sent reports.
