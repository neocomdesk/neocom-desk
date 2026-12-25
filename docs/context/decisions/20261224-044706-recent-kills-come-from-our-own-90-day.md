# Scope decisions — Recent kills come from our own 90-day kill store first

_Recorded 2026-12-24._

- **Shawn chose a shared store updated every 15 minutes** (2026-12-24), with zKillboard as the fallback.
  Every 4 hours was considered and dropped: travel safety looks at the last hour.
- **The source is zKillboard's R2Z2 feed**, one small file per kill, numbered in order. Its page asks for
  about 10 requests a second at most (15 is a ban) and a wait after a missing file; the job sends 8 a
  second and stops at the first missing file past the head. EVE Ref's daily archives have no ISK value or
  nearest celestial, so they are not used.
- **Few, larger files.** R2 bills per write. Of 150 feed files sampled 2026-12-24, 38 were of kills over a
  day old, spread over months, so writing each to its own day at once would cost most of the writes.
  Late kills wait in the run record and are written once a day. Estimate: under 90,000 writes a month.
- **A kill stays in the latest file until its day file has held it for an hour**, so a reader with a
  five-minute-old day file still sees it.
- **The app trusts the store only for a period it covers without a gap** (`since`) and only when it is under
  30 minutes old (`completeAt`), which allows one run every 15 minutes plus its few minutes of work. A
  missing day file inside that period means no kills. A feed file that is missing or unreadable restarts
  the covered period: too few kills shown as complete is worse than asking zKillboard.
- **NPC kills are stored but not shown**, because a pilot's losses need them later.
- **It fills forward.** The first runs go back 20,000 feed files (about a day and a half); 90 days are
  there 90 days later.
- Not moved yet: pilot and corporation history, and the Kills nearby tab.
- This is not the kill feed rejected earlier: nothing new is shown, only where recent kills are read from.
