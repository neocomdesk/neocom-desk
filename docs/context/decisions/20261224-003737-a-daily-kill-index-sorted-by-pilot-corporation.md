# Scope decisions — A daily kill index sorted by pilot, corporation and alliance is built from EVE Ref

_Recorded 2026-12-24._

- **The kill store answers "what happened here"; this answers "what does this pilot or group do".** The store
  is sorted by region, so one corporation's 90 days there would be about 1,400 files.
- **Built from EVE Ref's daily archives, not by widening the store.** They hold every killmail with its items,
  so past months can be filled at once and the 15-minute job stays as it is. They have no ISK value; a
  screen that needs one asks zKillboard about that kill.
- **The app never opens an EVE Ref archive.** One holds every kill of the day (about 4 MB) and cannot be read
  in part, so a pilot active on 40 days would cost 40 of them.
- **Pilots keep 180 days, corporations and alliances 90** (Shawn's question, 2026-12-24). Pilot Lookup already
  draws six months. Measured on about 660 losses of five corporations: a pilot's own older fit still
  matched 63% of the time, a corporation mate's older than 90 days only 15 to 20%.
- **Fitted modules are in the row.** They add about 7 bytes to a loss that would otherwise need a killmail
  hash of its own, and a fit guess needs many losses at once. Charges loaded in a slot share its
  flag and stay in; a reader drops them by category. Quantities, cargo and drones are left out.
- **Once a day, 2,304 files.** R2 bills per file written, not per byte, and nearly every file changes daily:
  about 70,000 writes a month. Never one file per pilot. Today's kills come from the kill store.
- **Each run reads the last seven days again.** Many kills are uploaded late. One uploaded more than a week
  after it happened is missed. A day with no usable archive is tried again every day until it leaves the window.
- **Every file says `from`, `through` and `missing`.** A reader must not call a period quiet that the file
  does not cover.
- **A loss names the pilot's corporation and alliance at the time.** That is how a reader finds the fleet
  mates lost in the same fight after the pilot has moved on. Mates outside both are not linked.
- **Structures count as group losses**, with pilot 0, so two corporations' totals agree with each other.
- **Group kills hold ship counts, not pilot names.** Names would multiply the size of the biggest alliances'
  files. "Who flies what" for a group comes from its losses.
- Nothing reads the files yet. The Local list needs a smaller per-pilot summary, which waits for the screen
  that defines it.
