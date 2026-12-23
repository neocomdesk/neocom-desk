# Fleet ops: plan

Research: [docs/research/fleet-ops.md](../research/fleet-ops.md). Built; the pages are described in [docs/features/fleets.md](../features/fleets.md).

## Decided by the owner

- Fleet ops is its own section, shown in other places. It is not part of Communities.
- Audiences: Private, Community, corp, alliance, public link.
- Start tracking with nothing planned makes a Private op. Widening it to a corp or Community hands the record to them.
- Waitlist, op sign-ups and tracked ops are all wanted.
- Attendance records every pilot in the fleet, app user or not. No opt-in: CCP serves the list to the boss through ESI.
- Tracking runs in the boss's tab by default. The boss can pick server tracking for an op to cover the whole fleet.
- Attendance: 1 year on the device, at most 30 days on our server, there to be downloaded.
- A public link shows the op and the visitor's own sign-up. No names or counts of other pilots.
- Background checks: the three tiers below.
- Fleet members see the live roster of their own fleet.
- Corp and Community ops belong to the corp and the Community. Officers and admins see all of them.
- Fleet read is a default Permission.
- The waitlist sits under Sign-ups, not in its own tab. It is hidden when empty.
- Every table sorts. Search and role filters appear from 20 rows.
- Past, Live, Fleet stats and Payouts appear only once there is something in them.

## Words

| Word | Meaning |
|---|---|
| Fleet Op | One planned or run fleet. State: planned, live, or done. |
| Creator | The Character who made the op and manages it. |
| Boss | The Character who is fleet boss in game. Only the boss can read membership. |
| Audience | Who can see the op: Private (only you), a Community, a corp, an alliance, or anyone with the link. |
| Sign-up | "I plan to come", before the op, Coming or Maybe, with a ship. |
| Waitlist | Who wants an invite and is not in fleet: x-ups while live, and sign-ups past the pilot limit. |
| Attendance | Time each pilot was seen in fleet while tracking ran. |

## Sign-up or waitlist

Time decides, not Coming or Maybe.

- Before the op, a pilot signs up, Coming or Maybe.
- The op has an optional pilot limit (the game's cap is 256). Coming sign-ups past it go on the waitlist in order.
- While the op is live, x-up puts a pilot on the waitlist. An entry leaves when the pilot is seen in fleet.

## Ships

- An op lists the fits it allows, each with a role and a wanted number. Corp ops pick from the SRP doctrine fits; anyone can add their own or a pasted fit.
- A pilot brings a doctrine fit, one of their saved fittings or a pasted fit. They need not own it yet.
- Each ship carries one mark: full, partial (with the difference) or not doctrine. The difference is the SRP doctrine comparison that already exists.
- The skill check says what is missing and which allowed ships the pilot can fly. It reuses the fitting skill check.
- The op type (combat, mining, hauling, other) sets the roles when no fit does.

## What exists already

| Need | Reused |
|---|---|
| Public link header | `ShareShell` |
| Doctrine comparison | `engine/srpDoctrine` |
| Can I fly it | `engine/fittings/fitSkillVerdict` |
| Standing marks | `StandingIcon`, `effectiveStanding` |
| EVE or local time | the `timeFormat` setting |
| Watchlist | the corp Vetting watchlist; Settings edits the same list |
| Fleets shared with a pilot | one more kind in the Interactions tab |

Not used, because the glossary or app already owns them: Fleet board (D-Scan), Member (Community), Request, Claim, Payout, Roster Baseline.

## The Fleet Op record (proposed, becomes an ADR when approved)

- Firestore `fleetOps/{id}`, written only through callables (ADR 0021 pattern). Subcollections `signups`, `waitlist`, `attendance`.
- Server checks audience from the caller's short-lived access token: corp and alliance by public affiliation (ADR 0026 pattern), Community by membership.
- Additive only; dev and production share one Firebase project.
- Attendance is stored as per-pilot intervals (joined, left, hull, system), not one row per reading.
- The server's attendance is a relay, not the record: it is deleted 30 days after the op ends. The app copies it into Dexie, which keeps it for 1 year.
- A linked in-game calendar event is stored by event id; its time and title are read from ESI.

## Flow

1. Create (or make one from an in-game event). Pick audience, doctrine, sign-ups on/off, waitlist on/off.
2. Sign-ups until start. Calendar and alerts show the op.
3. Start tracking, in this tab or on our server. Waitlist opens; boss invites from it; attendance accrues.
4. End. Summary; split a payout, review SRP claims.

## Background checks

| Tier | Who | What | Consent |
|---|---|---|---|
| Public checks | Creator or FC, on any sign-up or waitlist row | Corp history, kill history, standings against a watchlist | None; public data |
| Fit and skill check | Every waitlist entry that asks for it | Skills and implants against the Doctrine Fit, read once | Pilot grants at x-up; no sign-in stored (ADR 0033 pattern) |
| Full Vetting | Corp reviewers only | Existing Vetting review | Existing flow; the op only links to it |

Full Vetting is not repeated per fleet: it asks for wallet, mail and contracts.

## Phone cards

On a phone every table becomes a compact card, using `DataTable`'s existing `stackLayout="dense"`. On Sign-ups and Waitlist the portrait spans two lines, with name, then role, ship and doctrine mark. Columns a phone does not need are filtered out before the table gets them (`usePhoneColumns`), because `phoneHidden` applies only to the table layout.

| Cards | Pattern taken from |
|---|---|
| Waitlist | [Apple Invites guest list](https://mobbin.com/screens/93e6c76c-c79b-4494-8cff-b61c72736251): actions on the person's row |
| Sign-ups | [WhatsApp event](https://mobbin.com/screens/059ecbd9-1c1e-440d-8120-370b691f6e69): grouped by answer |
| Attendance | [Luma guest list](https://mobbin.com/screens/dcc1e158-4cd0-40f4-ac72-ffe9eb3b1ee2): one status per person |
| Stats | [Beli leaderboard](https://mobbin.com/screens/6c8c2ab7-5171-4041-b586-e717aed36b6c) |
| Ops list | [Meetup events](https://mobbin.com/screens/b99188cb-7a5a-4d08-8bb5-fe86cd4cba50) |

## Screens mocked

Fleets section (`/fleets`)
- [x] Ops list, first-run empty state
- [x] Op detail: Overview with doctrine ships, Sign-ups with waitlist, Attendance, Summary
- [x] Payouts; split a payout from the Summary
- [x] Stats: regulars, gone quiet with Archive, FCs
- [x] Create and edit op; x-up and sign-up with the fit picker
- [x] Public checks; standing and note
- [x] Permission prompts; tracking states; server tracking switch
- [x] Public link page on the shared public header

Rest of the app
- [x] Rail and More sheet, with a three-ship icon
- [x] Ctrl+K: pages, live and upcoming ops, commands
- [x] Calendar, Overview widget at every size and view, Corp Board
- [x] Community ops tab; SRP op picker and flag
- [x] Show Info: fleets in the Interactions tab
- [x] Contacts note column; corp watchlist in Settings
- [x] Permissions, FAQ, delete all data, alerts, right-click menus

## Assumed, check these

- Delete all data also removes alliance and public-link ops the user created, since no corp or Community owns them.
- Attendance can be downloaded by the creator and the boss as well as corp officers and Community admins.
- Payouts for corp, alliance and public-link ops need new server storage; today's payout store is per Community.
- Role coverage against a "usual fleet" is dropped from Stats: roles now depend on the op type.
- Corp and alliance Show Info no longer list fleet ops.
- The payout split no longer offers "read the current fleet"; an op supplies the pilots.

## Also decided

- Community Payouts moves to Fleets: Split payout on a finished op, and one Payouts list, with the Community tab as a filtered view of it. New payout stays for loot with no op.
- Payouts and SRP claims for an op are on its Summary.
- Gone quiet: seen in the last 90 days, not in the last 30. So a name drops off by itself after 90 days; Archive removes it sooner.
- A pilot chooses whether to share a skill check, when signing up or at x-up.
- Payouts and Stats, in the rail and Ctrl+K too, appear only once there is something in them.

## Not mocked

Design these when their slice is built.

- The op as an ordinary member sees it (not the creator): no End op, Edit, Delete or Public checks.
- A planned op.
- Widening a Private op to a corp or Community, with its warning.
- Attendance showing a tracking gap apart from a pilot leaving.
- Deleting a corp book or a Community that has ops.
- A visitor's existing sign-up on the public link, Coming or Maybe, and the waitlist there.
- The "attendance is tracked" notice in the sign-up and x-up dialogs.
- Where pilot notes are stored, and their line in What we store.

## Server tracking

The settings mockup's standing Grant button is wrong for this: the sign-in is asked for per op.

The option for a fleet where gaps matter. A server job reads the boss's fleet once a minute until the op ends.

- Needs a new narrow grant (`esi-fleets.read_fleet.v1` only) whose refresh token is sent to the server. That breaks the refresh-token rule in CLAUDE.md as written, so it needs its own ADR before build.
- The token is deleted when the op ends or the boss turns it off.
- If fleet boss passes to someone else, the server cannot read any more. The new boss has to start tracking.

## Open questions

Build and data
1. Does the app download finished ops by itself when opened, or only when asked? Mocked: by itself, plus a file export.
2. Corp and alliance stats only cover ops a device downloaded in time. A leader away for 30 days has a hole. Is that acceptable?
3. A "waitlist invite sent" alert is only useful at once, so it needs a server push while the app is closed.
4. The 30 days covers attendance. How long do the op itself and its sign-ups stay on the server?

Screens
5. Should the boss land on Sign-ups when opening a live op?
6. Should someone who has lost fleet boss be able to x-up?
7. SRP's "Not on a tracked op" should only show for losses after the corp started tracking, or every old claim gets it.
