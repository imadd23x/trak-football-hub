# First pilot: journey index

Updated 9 October 2026 against main `386d255` and the dated evidence below.
**Scope changed on 18 December 2026:** the pilot is six weeks of one U16 squad
of up to 40 players with their families, ending with a report day. It tests
coach, player and family use cases and requires J1–J9 and G1–G7 (see MVP
Requirements). J9 (Play It Right homework) has no evidence yet. **The pilot is
not launch-ready:** admission still requires every launch gate in MVP
Requirements. The academy briefing and risk disclosures have not yet happened.

Tracks the P0 journeys and guarantees in [MVP Requirements](../../MVP%20Requirements) and what has been proven for each one. That file defines the scope. This file only records progress. Current assignments, dependencies and delivery status live in the [Linear pilot project](https://linear.app/trak-football/project/trak-first-real-child-pilot-38b7cba7d7ff). This index records deployed journey evidence; it is not a second task board.

A journey row passes only on the **deployed** build, under real roles. Record
evidence as `commit · deployment · device · synthetic role · date`. This launch
evidence is separate from issue completion: implementation complete moves the
Linear issue directly to **Done**. Live-test failures get new linked bug issues;
completed feature issues stay Done. Verifying is retired. See the
[delivery process](../release/merge-gate.md).

| Journey | Owner | Registry use cases | Deployed evidence |
|---|---|---|---|
| J1 Academy admission | Imad (identity, consent schema), Kostas (roster load, coach assignment) | UC-C02 v2, UC-X03, UC-X04 (pending). Code-linking cases parked (Q-2026-09-23-01, resolved) | **Pass on the rehearsal academy, TRAK-24 run 3.** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. 4 roster children loaded by exact ID under coach.u15/u17. The guardian invitations went by operator call at 14:53:09–14:53:19 UTC. Before sign-up the squads showed each child's correct state (TRAK-99). Not yet on the real academy: `pilot_config` pointed at the synthetic rehearsal academy in this evidence **Runs 4–5:** `c406896` · CI 37180822129 (bundle `index-DhOmvAa2.js`) · 4 Oct; `eb72a9a` (bundle `index-BpUutIw9.js`) and `cee5db1` · CI 37366011299 (bundle `index-LeBP9wzv.js`) · 5 Oct. `--reinvite` sent only to the never-invited guardian, then nothing on a repeat (TRAK-91). An audited roster-email correction gave the corrected guardian exactly 1 invitation (TRAK-16). A second academy (Rehearsal United) and two new families loaded. |
| J2 Parent consent | Imad | UC-P07 v2 (under 18), UC-P08, UC-P09 (pending) | **Pass, TRAK-24 run 3.** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. A guardian of two children got one invitation and the consent screen listed both (TRAK-97). Separate approvals at 15:15:21 and 15:15:41. A withheld family stayed withheld. A withdrawal before the child signs up holds (TRAK-98). A second open guardian session drops the child on return to the tab (TRAK-88). Timed delivery at Gmail and Outlook passed (TRAK-51: Gmail 30 Sep, Outlook ≤ 43 s in run 5) **Runs 4–5:** `c406896` · CI 37180822129 (bundle `index-DhOmvAa2.js`) · 4 Oct; `eb72a9a` (bundle `index-BpUutIw9.js`) and `cee5db1` · CI 37366011299 (bundle `index-LeBP9wzv.js`) · 5 Oct. Microsoft 365's scanner used up link invitations (run 4) and pressed the Continue button (run 5, first tries). With codes instead of links, the run-5 retry passed for the invitation, *Forgot password* and the sibling sign-in email: 0 GET `/verify` and 0 Microsoft requests to Auth (TRAK-107). Withdrawal with the coach's form open: save refused with 403, form kept (TRAK-9). **Run 6:** `d0ed55f` · CI 37465729639 (bundle `index-C3FGBk3U.js`) · Mac, Gmail · synthetic family · 6 Oct. The existing guardian's email for a second child named that child and the rehearsal academy, carried the code with only the `/auth/code` link, and arrived in the Gmail inbox approximately 1 s after sending. The guardian approved the child and created the child login (TRAK-118; [#243](https://github.com/kostasanastasioubusiness-lang/trak-football-hub/pull/243)). |
| J3 Child activation | Imad | UC-A11 v2 (pending) | **Activation and recovery evidence from runs 3–6. Run 3:** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. Child invitations went 6–8 s after consent and never before it. Player wording. A reopened used link says so and offers Sign in (TRAK-101). A no-email child signed in with the username the guardian created (TRAK-84). Run 3 left the open-device reset (TRAK-104), weak-password wording (TRAK-106) and roster-name setup (TRAK-103) checks outstanding; runs 4–5 below resolve them. **Runs 4–5:** `c406896` · CI 37180822129 (bundle `index-DhOmvAa2.js`) · 4 Oct; `eb72a9a` (bundle `index-BpUutIw9.js`) and `cee5db1` · CI 37366011299 (bundle `index-LeBP9wzv.js`) · 5 Oct. A reset signed the child's open browser out in 11.7 s (TRAK-104). A too-common password says so (TRAK-106). After *Forgot password*, setup goes straight to the name (TRAK-109). The roster name is shown at setup and equals the profile name for every signed-up child (TRAK-103). **Run 6:** `d0ed55f` · CI 37465729639 (bundle `index-C3FGBk3U.js`) · Mac, Gmail · synthetic child · 6 Oct. The child invitation went 5 s after consent. After *Send again*, the older code was refused (403), the newer one worked, and the child reached player home (TRAK-11; [#243](https://github.com/kostasanastasioubusiness-lang/trak-football-hub/pull/243)). |
| J4 Coach logs | Kostas | UC-C09, UC-C10 (pending). Player logging UC-A02/A03/C08 parked | **Pass, TRAK-24 run 3.** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. coach.u15 logged a training session with attendance (15:28:57 UTC) and a match (15:33, 3–2, minutes, goals, assists). Editing a saved session was still outstanding in run 3 (TRAK-102); subsequent evidence is below. **25-player squads (TRAK-24):** coach.u15 had 28 and coach.u17 27 on prod in the 6 Oct record, and both were used on real phones in runs 3–5. Run 4: 5,147 data requests, whose only refusal was the deliberate 403 above. Run 5: 1,344 requests, 0 errors. A full-squad check (27–28 per-player calls) finished in 12–745 ms. Editing a saved session shipped (TRAK-102, #220). **Known gap (9 Oct):** the database checks each player's goals against the team's score but not the match total, so two scorers in a 1–0 can be stored if the app is bypassed ([TRAK-149](https://linear.app/trak-football/issue/TRAK-149)); the app itself refuses it. |
| J5 Assessment and message | Kostas | UC-C03, UC-C04 (enforced) | **Pass, TRAK-24 run 3.** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. coach.u15 assessed on the attended session only (15:30:28), with a published message and a private note (TRAK-100). The database refuses an unattended session (G1 check, 23514) **Runs 4–5:** `c406896` · CI 37180822129 (bundle `index-DhOmvAa2.js`) · 4 Oct; `eb72a9a` (bundle `index-BpUutIw9.js`) and `cee5db1` · CI 37366011299 (bundle `index-LeBP9wzv.js`) · 5 Oct. A score of 0 shows Difficult on the child's home (TRAK-110, run 5 live). Rehearsal United's coach assessed their own child only. |
| J6 Player and parent see it | Tarek (player), Imad (parent) | UC-A04, UC-X02 (enforced); UC-A09, UC-P02, UC-P03, UC-P06 (pending) | **Pass for one child, TRAK-24 run 3.** `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. The player saw the band, six bars, the message and match and training history, never the private note. The guardian saw bands and history, and the bell (2 alerts) opened the match. Run 3 did not cover a sibling switch with both children assessed (TRAK-74): the second sibling had no data. Run 4 below covers it. **Run 4 (both siblings assessed):** `c406896` · CI 37180822129 (bundle `index-DhOmvAa2.js`) · 4 Oct. Switching child showed only that child's data, and the bell followed (TRAK-6, TRAK-74, TRAK-77). No coach message for the guardian, no private note for the child. The player tab is now Sessions, with a Training chip (TRAK-112, live 5 Oct). |
| J7 Measure | Kostas | UC-T01 (pending) | Not verified on the real academy. Kostas read the J7 counts for run 3 with `count_synthetic` on, then set it back to false (2 Oct). `pilot_config` pointed at the synthetic rehearsal academy in this evidence **Run 4:** the 3 username children of `.test` families are now synthetic (TRAK-108, 38 → 41 ids). Still not verified on the real academy. |
| J8 Events and family calendars | Individual owners on TRAK-124–141 | UC-E01–UC-E10 (pending) | **Required before the first real-child pilot; not rehearsed.** [TRAK-25](https://linear.app/trak-football/issue/TRAK-25) has 18 slices (TRAK-124–141); their status lives in Linear. **Proven so far: J8.1, the per-academy off switch** ([TRAK-124](https://linear.app/trak-football/issue/TRAK-124), #249 · `e29c651` · CI 37837805463 · 8 Oct 2026). Live as the real roles: with Rehearsal FC switched on (20:26:54 UTC), its coach could create an event and Rehearsal United's coach was refused (42501); coaches can't read the switch table; Rehearsal FC coaches see the schedule without the Coming soon pill. The switch gates coach writes only, not family reads, feeds or emails. The nine checks below all remain pending. |
| G1–G7 Guarantees | Owner of each write/read path | UC-X01 (pending) | **Pass as a set, TRAK-24 run 3** (Tarek). `c080135` · CI 37012802094 (bundle `index-CzAoreWH.js`) · Apple devices (iPhone, iPad, Mac) · run-3 synthetic roles · 2 Oct 2026. 15:53–15:57 UTC: 37/37 database checks as the real run-3 roles, rolled back, each with a CONTROL that the data exists; 5/5 over HTTP (AI functions 403, photos private). Table on TRAK-24 **5 Oct, G3 across two academies (TRAK-12):** 29/29 rolled-back checks as real roles. No reads either way, no writes either way, siblings 0, and 7 controls see their own. **Known G6 gaps (9 Oct, independent audit, confirmed on prod):** a child whose consent was withdrawn can still read their own attendance rows ([TRAK-147](https://linear.app/trak-football/issue/TRAK-147)) and their coach's published events ([TRAK-125](https://linear.app/trak-football/issue/TRAK-125)). Assessment reads correctly return nothing. |

The run-6 J2/J3 evidence above reconciles the same records as [PR #243](https://github.com/kostasanastasioubusiness-lang/trak-football-hub/pull/243), reviewed by Kostas on 6 Oct and merged on 8 Oct (`fa53d1f`). It is evidence from the deployed `d0ed55f` build.

**J7 measurement limit (TRAK-1043, 28 Dec, waiting for the founders):** Trak keeps no usage records. J7 is the assessments per coach each week, counted from the assessments, and one total on day 49 of the families given their child's report. Being given a report is not proof of reading. The evidence in the J7 row above is of the earlier counts of opens, which are gone. Numeric value targets ([TRAK-885](https://linear.app/trak-football/issue/TRAK-885)) and a better reading measure (TRAK-71) remain open.

## J8 acceptance evidence still required

| Registry case | Decided acceptance check (TRAK-25, 8 Oct) | Evidence |
|---|---|---|
| UC-E01 | Coach creates eight weeks of weekly training in one operation, in under two minutes. | Pending |
| UC-E02 | Every affected player and parent sees a change/cancellation on next app load and the parent sees it in the bell; same-day changes/cancellations reach guardians by email within 60 seconds. | Pending |
| UC-E03 | Apple, Google and Outlook subscriptions show new, changed and cancelled events after refresh without duplicates, on real phones. | Pending |
| UC-E04 | Withdrawal removes the child's events from the app and calendar link on next request. | Pending |
| UC-E05 | SQL tests as real authenticated roles prove no cross-academy event visibility. | Pending |
| UC-E06 | No calendar entry contains a child's name. | Pending |
| UC-E07 | A past event becomes the completed session with attendance in one step; J4/J5 suites remain green. | Pending |
| UC-E08 | A two-phone production rehearsal using synthetic families and all three calendar apps passes before any real family receives events. | Pending |
| UC-E09 | A parent or player adds Trak to their phone calendar in one tap from signup on iPhone, Android with Google, and Outlook. | Pending |

Outside the nine checks, UC-E10 is a planned live phone check: the coach shares a training, a match and a cancellation to WhatsApp on iPhone and Android, and the pre-written text carries no child names ([TRAK-139](https://linear.app/trak-football/issue/TRAK-139); built and merged in #266, phone check pending).

The 8 October slices also require a per-academy off switch without a deploy
([TRAK-124](https://linear.app/trak-football/issue/TRAK-124), done), match kit and meet
time ([TRAK-127](https://linear.app/trak-football/issue/TRAK-127)), CSV fixture
import with preview ([TRAK-129](https://linear.app/trak-football/issue/TRAK-129)),
and private calendar links per person
([TRAK-132](https://linear.app/trak-football/issue/TRAK-132)). Attendance follows
the school-register model: everyone is assumed coming, a parent can report
“Can't make it”, and the coach confirms absences after the event
([TRAK-137](https://linear.app/trak-football/issue/TRAK-137),
[TRAK-138](https://linear.app/trak-football/issue/TRAK-138)). Manual WhatsApp
sharing is in scope ([TRAK-139](https://linear.app/trak-football/issue/TRAK-139)).
A saved event stays a coach-only draft until the coach taps Publish; families see
only published events (9 Oct).

Implementation choices still open in the slices are recorded in
[OPEN-QUESTIONS](./OPEN-QUESTIONS.md).
Existing J1–J7/G1–G7 rehearsal results do not prove these event paths or authorize
real-child admission. Lineups and broader matchday planning remain parked under
[TRAK-123](https://linear.app/trak-football/issue/TRAK-123); kit and the parent
absence response are now J8. AI schedule import, the academy view, automatic
WhatsApp posting and direct Google/Microsoft calendar connections remain out.

Out of pilot scope and `parked` in the registry: UC-A02, UC-A03, UC-A06, UC-A07, UC-A08, UC-A10, UC-C07, UC-C08, UC-P01. See Q-2026-09-23-01.

The registry's generated [README](./README.md) lists use cases by harness status (`enforced`/`pending`/`parked`). That status tells you whether a test blocks commits. It does not tell you a journey above has passed.
