# Scope decisions — The pilot profile shows ships used and a likely fit from the kill index

_Recorded 2026-12-24._

- **Ships used replaces "Flies on kills".** The old column is all-time and counts kills only, so a hull flown in
  2019 could lead. The new one covers the last six months and counts losses too. The all-time list
  stays, under its own title, while the index loads, when it cannot be read or is over a week old, and for a
  pilot with no killmail in it.
- **The fit is a real killmail, never a composed one.** The link opens the newest loss of the group of losses
  that share at least 70% of their modules, and the line beside it says how many of how many were
  alike. No "doctrine", no confidence score.
- **Where no two losses match, the link says Last fit**, not Likely fit.
- **A hull they fly but never lost borrows from corpmates** lost in the same hull, system and half hour, and only
  when two of those losses match. In a test on real losses (2026-12-24) such a guess was right 71% of the
  time; a corpmate's loss from any other fight only 8 to 37%, so those are never used.
- **At most the newest 300 losses of a hull are compared**, so a very active pilot does not freeze the page.
- **NPC corporations lend no fits**: their members are strangers.
- **Corporation, not alliance.** The biggest alliance files are several megabytes. The corporation is today's,
  so a pilot who changed corporation gets no borrowed fit for older fights.
- **Loaded charges are left out of the comparison**; pods are left out everywhere.
- **Active hours reuse the solar system's weekday-and-hour chart**, with the reader's own hours marked.
- The Local list is next: one pilot file is about 400 KB, too much for a hundred names, so it needs a small summary file.
